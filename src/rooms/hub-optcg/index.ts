import { Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';
import type { ActionState, Point } from '../../core/actions';
import { approachTile, talkerInFront } from '../../core/interact';
import { followRoute, type RouteProgress } from '../../core/follow';
import type { CardView, Room, RoomContext, RoomModule } from '../../core/room';
import {
  TILE_PX,
  cameraFocusFor,
  canStandAt,
  isFree,
  tileCenter,
  kindAt,
  moveInGrid,
  tileOf,
  type Tile,
  walkTiles,
} from '../../core/tilegrid';
import { ghostTextures, roomTexture, type Facing } from './art';
import {
  HUB_EXIT_ROOM,
  HUB_GRID,
  HUB_PEOPLE,
  HUB_SPOTS,
  HUB_START,
  type Person,
  type Spot,
} from './config';
import type { TranslationKey } from '../../i18n/types';

type Talkable = Person | Spot;
const TALKABLES: readonly Talkable[] = [...HUB_PEOPLE, ...HUB_SPOTS];
const isSpot = (t: Talkable): t is Spot => 'say' in t;

const SPEED = 4.5; // tiles per second
/** Waypoints are tile centres: cut no corner, pass them closely. */
const WAYPOINT_REACH = 0.1;
/** The sprite is a tile high; its feet sit a little below the walker's centre. */
const SPRITE_LIFT = 0.2;
const STEP_PERIOD = 0.18; // seconds per walking frame (1 px bob)

const snapPx = (v: number) => Math.round(v * TILE_PX) / TILE_PX;

function createHubOptcg(): Room {
  const grid = HUB_GRID;
  let ctx: RoomContext | null = null;
  let floor: Mesh | null = null;
  let sprite: Mesh | null = null;
  let textures: Texture[] = [];
  let faces: Record<Facing, Texture> | null = null;
  let pos: Point = HUB_START;
  let facing: Facing = 'up';
  let route: Point[] | null = null;
  let progress: RouteProgress = { index: 0 };
  let walked = 0; // distance walked, drives the walking bob
  let leaving = false;
  /** Text key of the open text box (null: closed). */
  let dialog: TranslationKey | null = null;
  /** The spot whose sentence is open: the large card follows it. */
  let dialogSpot: Spot | null = null;
  /** The spot whose large card is open (null: closed). */
  let cardSpot: Spot | null = null;
  /** A tap on a person or spot: walk to `tile`, look `facing`, then talk. */
  let pending: { who: Talkable; tile: Tile; facing: Facing } | null = null;
  let stopLocale: (() => void) | null = null;
  let hitAreas: Mesh[] = [];

  const talk = (who: Talkable) => {
    const spot = isSpot(who) ? who : null;
    dialog = spot ? spot.say : (who as Person).textKey;
    dialogSpot = spot;
    route = null;
    pending = null;
    ctx?.setDialog(ctx.text(dialog));
  };
  const closeDialog = () => {
    dialog = null;
    dialogSpot = null;
    ctx?.setDialog(null);
  };
  const cardView = (spot: Spot, c: RoomContext): CardView => ({
    color: spot.color,
    title: c.text(spot.title),
    text: c.text(spot.text),
    closeLabel: c.text('hub.card.close'),
    ...(spot.link
      ? { link: { href: spot.link, label: c.text('hub.card.link') } }
      : {}),
  });
  const openCard = (spot: Spot) => {
    closeDialog();
    cardSpot = spot;
    if (ctx) ctx.setCard(cardView(spot, ctx));
  };
  const closeCard = () => {
    cardSpot = null;
    ctx?.setCard(null);
  };

  const place = () => {
    if (!sprite || !ctx) return;
    const bob = Math.floor(walked / (SPEED * STEP_PERIOD)) % 2 === 1 ? 1 : 0;
    sprite.position.set(
      snapPx(pos.x),
      0.1,
      snapPx(pos.z - SPRITE_LIFT) - bob / TILE_PX,
    );
    ctx.setCameraFocus(cameraFocusFor(grid, pos), true);
  };

  return {
    mount(context) {
      ctx = context;
      pos = HUB_START;
      facing = 'up';
      route = null;
      leaving = false;
      dialog = null;
      dialogSpot = null;
      cardSpot = null;
      pending = null;
      walked = 0;
      const planeMaterial = (map: Texture) =>
        new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.5 });
      const floorTex = roomTexture(grid);
      faces = ghostTextures();
      textures = [floorTex, ...Object.values(faces)];
      floor = new Mesh(
        new PlaneGeometry(grid.cols, grid.rows).rotateX(-Math.PI / 2),
        planeMaterial(floorTex),
      );
      floor.position.set(grid.cols / 2, 0, grid.rows / 2);
      sprite = new Mesh(
        new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        planeMaterial(faces.up),
      );
      context.scene.add(floor, sprite);
      // Invisible tap areas over every person (and the counter in front of the barkeeper).
      hitAreas = TALKABLES.flatMap((who) =>
        who.tiles.map((t) => {
          const area = new Mesh(
            new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
            new MeshBasicMaterial({ visible: false }),
          );
          area.position.set(t.c + 0.5, 0.3, t.r + 0.5);
          area.userData['pick'] =
            `${isSpot(who) ? 'spot' : 'person'}:${who.id}`;
          context.scene.add(area);
          return area;
        }),
      );
      stopLocale = context.onLocale(() => {
        if (dialog) context.setDialog(context.text(dialog));
        if (cardSpot) context.setCard(cardView(cardSpot, context));
      });
      place();
    },

    update(dt, actions: ActionState) {
      if (!ctx || !sprite || !faces || leaving) return;
      const step = SPEED * dt;
      // While the card is open the figure stands still; C/Escape closes it.
      if (cardSpot) {
        if (actions.cancel) closeCard();
        route = null;
        pending = null;
        if (actions.target || actions.pick) ctx.clearTarget();
        return;
      }
      // While the text box is open the figure stands still; C/Escape closes it,
      // E/Enter/Space or a tap on it goes on (a spot opens its card).
      if (dialog) {
        if (actions.cancel) closeDialog();
        else if (actions.interact) {
          if (dialogSpot) openCard(dialogSpot);
          else closeDialog();
        }
        route = null;
        pending = null;
        if (actions.target || actions.pick) ctx.clearTarget();
        return;
      }
      // Four directions only: a horizontal key wins over a vertical one.
      const { x: mx, y: my } = actions.move;
      let dir: Point | null = null;
      if (mx !== 0) dir = { x: Math.sign(mx), z: 0 };
      else if (my !== 0) dir = { x: 0, z: -Math.sign(my) };

      // A key turns the figure even when something blocks the way (to face a person).
      if (dir)
        facing =
          dir.x !== 0
            ? dir.x > 0
              ? 'right'
              : 'left'
            : dir.z > 0
              ? 'down'
              : 'up';
      if (dir || actions.cancel) {
        route = null;
        pending = null;
      }
      const tapped = /^(person|spot):(\w+)$/.exec(actions.pick ?? '');
      const person = tapped
        ? TALKABLES.find(
            (p) => p.id === tapped[2] && isSpot(p) === (tapped[1] === 'spot'),
          )
        : null;
      if (!dir && person) {
        // A tap on a person: walk to a free tile next to them, then talk.
        const spot = approachTile(
          person,
          (t) => isFree(grid, t.c, t.r),
          tileOf(pos),
        );
        if (spot) {
          const found = walkTiles(grid, pos, tileCenter(spot.tile));
          route = found.length > 0 ? found : null;
          progress = { index: 0 };
          pending = { who: person, ...spot };
        }
      } else if (!dir && actions.target) {
        // A tap on the floor: walk over free tiles (or to the nearest reachable one).
        const found = walkTiles(grid, pos, actions.target);
        route = found.length > 0 ? found : null;
        progress = { index: 0 };
      }
      if (actions.target || actions.pick) ctx.clearTarget();

      let want: Point | null = null;
      if (dir) want = { x: pos.x + dir.x * step, z: pos.z + dir.z * step };
      else if (route) {
        const next = followRoute(route, progress, pos, step, WAYPOINT_REACH);
        progress = next.progress;
        want = next.want;
        if (!want) route = null;
      }
      if (want) {
        const next = moveInGrid(grid, pos, want);
        const moved = Math.hypot(next.x - pos.x, next.z - pos.z);
        if (moved > 1e-6) {
          const dx = next.x - pos.x;
          const dz = next.z - pos.z;
          facing =
            Math.abs(dx) >= Math.abs(dz)
              ? dx > 0
                ? 'right'
                : 'left'
              : dz > 0
                ? 'down'
                : 'up';
          walked += moved;
        }
        // Blocked by a wall or an obstacle: give up on the route.
        if (route && moved < step * 0.1) route = null;
        pos = next;
      }
      if (!dir && actions.interact) {
        const front = talkerInFront(TALKABLES, pos, facing);
        if (front) talk(front);
      }
      if (pending && !route) {
        // The walk ended: talk if we stand where we wanted to, else forget it.
        const here = tileOf(pos);
        if (here.c === pending.tile.c && here.r === pending.tile.r) {
          facing = pending.facing;
          talk(pending.who);
        }
        pending = null;
      }
      (sprite.material as MeshBasicMaterial).map = faces[facing];

      // Walking into the exit door leads back to the entrance garden.
      const t = tileOf(pos);
      if (kindAt(grid, t.c, t.r) === 'door') {
        leaving = true;
        ctx.goTo(HUB_EXIT_ROOM);
        return;
      }
      place();
    },

    ...(import.meta.env.DEV || import.meta.env.MODE === 'e2e'
      ? {
          teleport(point) {
            if (!canStandAt(grid, point))
              throw new Error('teleport: cannot stand there');
            pos = point;
            route = null;
            place();
          },
        }
      : {}),

    unmount() {
      stopLocale?.();
      stopLocale = null;
      ctx?.setDialog(null);
      ctx?.setCard(null);
      for (const a of hitAreas) {
        a.removeFromParent();
        a.geometry.dispose();
        (a.material as MeshBasicMaterial).dispose();
      }
      hitAreas = [];
      dialog = null;
      dialogSpot = null;
      cardSpot = null;
      pending = null;
      for (const o of [floor, sprite]) {
        if (!o) continue;
        o.removeFromParent();
        o.geometry.dispose();
        (o.material as MeshBasicMaterial).dispose();
      }
      for (const t of textures) t.dispose();
      textures = [];
      floor = sprite = null;
      faces = null;
      ctx = null;
      route = null;
    },

    debugState() {
      const blocked: { c: number; r: number }[] = [];
      for (let r = 0; r < grid.rows; r++)
        for (let c = 0; c < grid.cols; c++)
          if (kindAt(grid, c, r) === 'obstacle') blocked.push({ c, r });
      return {
        ghost: { x: pos.x, z: pos.z },
        facing,
        grid: { cols: grid.cols, rows: grid.rows },
        obstacles: blocked,
        target: route?.at(-1) ?? null,
        exit: { room: HUB_EXIT_ROOM, leaving },
        people: HUB_PEOPLE.map((p) => ({
          id: p.id,
          tile: p.tile,
          tiles: p.tiles,
          textKey: p.textKey,
        })),
        spots: HUB_SPOTS.map((p) => ({
          id: p.id,
          tile: p.tile,
          color: p.color,
        })),
        dialog: dialog && { key: dialog, text: ctx?.text(dialog) },
        card: cardSpot && {
          id: cardSpot.id,
          title: ctx?.text(cardSpot.title),
          link: cardSpot.link ?? null,
        },
      };
    },
  };
}

export const hubOptcg: RoomModule = {
  id: 'hub-optcg',
  titleKey: 'room.hub-optcg.title',
  create: createHubOptcg,
  pixelView: true,
  shadows: false,
  exitTo: { room: HUB_EXIT_ROOM, labelKey: 'room.hub-optcg.back' },
};
