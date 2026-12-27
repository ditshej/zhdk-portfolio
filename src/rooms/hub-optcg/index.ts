import { Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';
import type { ActionState, Point } from '../../core/actions';
import { followRoute, type RouteProgress } from '../../core/follow';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import {
  TILE_PX,
  cameraFocusFor,
  canStandAt,
  kindAt,
  moveInGrid,
  tileOf,
  walkTiles,
} from '../../core/tilegrid';
import { ghostTextures, roomTexture, type Facing } from './art';
import { HUB_EXIT_ROOM, HUB_GRID, HUB_START } from './config';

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
      place();
    },

    update(dt, actions: ActionState) {
      if (!ctx || !sprite || !faces || leaving) return;
      const step = SPEED * dt;
      // Four directions only: a horizontal key wins over a vertical one.
      const { x: mx, y: my } = actions.move;
      let dir: Point | null = null;
      if (mx !== 0) dir = { x: Math.sign(mx), z: 0 };
      else if (my !== 0) dir = { x: 0, z: -Math.sign(my) };

      if (dir || actions.cancel) route = null;
      if (!dir && actions.target) {
        // A tap on the floor: walk over free tiles (or to the nearest reachable one).
        const found = walkTiles(grid, pos, actions.target);
        route = found.length > 0 ? found : null;
        progress = { index: 0 };
      }
      if (actions.target) ctx.clearTarget();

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
      };
    },
  };
}

export const hubOptcg: RoomModule = {
  id: 'hub-optcg',
  titleKey: 'room.hub-optcg.title',
  create: createHubOptcg,
  pixelView: true,
  exitTo: { room: HUB_EXIT_ROOM, labelKey: 'room.hub-optcg.back' },
};
