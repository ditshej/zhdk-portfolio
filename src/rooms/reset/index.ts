import {
  AdditiveBlending,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  type Texture,
} from 'three';
import type { ActionState, Point } from '../../core/actions';
import { canStand, discPath, moveInDisc, type Disc } from '../../core/disc';
import { followRoute, type RouteProgress } from '../../core/follow';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import { clampFocus, followFocus } from '../../core/topdown';
import {
  COMPANION_ART,
  COLORS,
  FIGURE_SIDE,
  FLOOR_SIDE,
  floorTexture,
  ghostTexture,
  lightTexture,
} from './art';
import {
  COMPANIONS,
  GHOST_RADIUS,
  RESET_EXIT_ROOM,
  RESET_SPOTS,
  RESET_START,
  ROOM_RADIUS,
  TORCHES,
  inPassage,
} from './config';

const SPEED = 5; // world units per second
const WAYPOINT_REACH = 0.15;
/** Visible world size along the shorter screen side. */
const SPAN = 14;
const DISC: Disc = {
  radius: ROOM_RADIUS,
  walker: GHOST_RADIUS,
  obstacles: COMPANIONS,
};
/** Heights of the flat layers (no two share one, to avoid z-fighting). */
const Y = { floor: 0, marker: 0.05, figure: 0.1, ghost: 0.2, light: 0.4 };

const flat = (side: number) =>
  new PlaneGeometry(side, side).rotateX(-Math.PI / 2);

function createReset(): Room {
  let ctx: RoomContext | null = null;
  let meshes: Mesh[] = [];
  let textures: Texture[] = [];
  let ghost: Mesh | null = null;
  let marker: Mesh | null = null;
  let lights: MeshBasicMaterial | null = null;
  let pos: Point = RESET_START;
  let focus: Point = { x: 0, z: 0 };
  let heading = 0;
  let route: Point[] | null = null;
  let progress: RouteProgress = { index: 0 };
  let leaving = false;
  let time = 0;

  const goalFocus = (): Point =>
    clampFocus(pos, ROOM_RADIUS, ctx?.cameraView() ?? { width: 0, height: 0 });

  const place = () => {
    if (!ghost) return;
    ghost.position.set(pos.x, Y.ghost, pos.z);
    ghost.rotation.y = heading;
    if (marker) {
      const end = route?.at(-1);
      marker.visible = !!end;
      if (end) marker.position.set(end.x, Y.marker, end.z);
    }
  };

  const add = (mesh: Mesh) => {
    meshes.push(mesh);
    ctx?.scene.add(mesh);
    return mesh;
  };
  const sheet = (tex: Texture | null, side: number, y: number): Mesh => {
    if (tex) textures.push(tex);
    const mesh = new Mesh(
      flat(side),
      new MeshBasicMaterial({ map: tex, transparent: true }),
    );
    mesh.position.y = y;
    return add(mesh);
  };

  return {
    mount(context) {
      ctx = context;
      pos = RESET_START;
      heading = 0; // looking down the picture, into the room
      route = null;
      leaving = false;
      time = 0;
      meshes = [];
      textures = [];
      context.setBackground(COLORS.background);
      // Straight down, up on the picture is -z; the view follows the ghost.
      context.setCameraPose({
        position: [0, 40, 0],
        target: [0, 0, 0],
        up: [0, 0, -1],
        span: SPAN,
        follow: true,
      });
      sheet(floorTexture(), FLOOR_SIDE, Y.floor);
      for (const c of COMPANION_ART) {
        const m = sheet(c.texture(), FIGURE_SIDE, Y.figure);
        m.position.x = c.spot.x;
        m.position.z = c.spot.z;
      }
      ghost = sheet(ghostTexture(), FIGURE_SIDE, Y.ghost);
      marker = add(
        new Mesh(
          new RingGeometry(0.2, 0.32, 24).rotateX(-Math.PI / 2),
          new MeshBasicMaterial({ color: 0xff9f8f }),
        ),
      );
      marker.visible = false;
      // The torch light is painted over everything, additively; it flickers a little.
      const light = sheet(lightTexture(), FLOOR_SIDE, Y.light);
      lights = light.material as MeshBasicMaterial;
      lights.blending = AdditiveBlending;
      lights.depthWrite = false;
      light.renderOrder = 5;
      focus = goalFocus();
      context.setCameraFocus(focus, true);
      place();
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost || leaving) return;
      time += dt;
      if (lights)
        lights.opacity =
          0.9 + 0.06 * Math.sin(time * 7.3) + 0.04 * Math.sin(time * 12.9);
      const step = SPEED * dt;
      const { x: mx, y: my } = actions.move;
      const keys = mx !== 0 || my !== 0;
      if (keys || actions.cancel) route = null;
      if (!keys && actions.target) {
        const found = discPath(DISC, pos, actions.target);
        route = found.length > 0 ? found : null;
        progress = { index: 0 };
      }
      if (actions.target || actions.pick) ctx.clearTarget();

      let want: Point | null = null;
      if (keys) {
        const len = Math.hypot(mx, my);
        want = {
          x: pos.x + (mx / len) * step,
          z: pos.z - (my / len) * step,
        };
      } else if (route) {
        const next = followRoute(route, progress, pos, step, WAYPOINT_REACH);
        progress = next.progress;
        want = next.want;
        if (!want) route = null;
      }
      if (want) {
        const next = moveInDisc(DISC, pos, want);
        const dx = next.x - pos.x;
        const dz = next.z - pos.z;
        const moved = Math.hypot(dx, dz);
        if (moved > 1e-6) heading = Math.atan2(dx, dz);
        // Blocked by the wall or a companion: give up on the route.
        if (route && moved < step * 0.1) route = null;
        pos = next;
      }
      // Walking into the big passage leads back to the entrance garden.
      if (inPassage(pos)) {
        leaving = true;
        ctx.goTo(RESET_EXIT_ROOM);
        return;
      }
      focus = followFocus(focus, goalFocus(), dt);
      ctx.setCameraFocus(focus);
      place();
    },

    ...(import.meta.env.DEV || import.meta.env.MODE === 'e2e'
      ? {
          teleport(point) {
            if (!canStand(DISC, point, 1e-6))
              throw new Error('teleport: cannot stand there');
            pos = point;
            route = null;
            focus = goalFocus();
            ctx?.setCameraFocus(focus, true);
            place();
          },
        }
      : {}),

    unmount() {
      for (const m of meshes) {
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      }
      for (const t of textures) t.dispose();
      meshes = [];
      textures = [];
      ghost = marker = null;
      lights = null;
      ctx = null;
      route = null;
    },

    debugState() {
      return {
        ghost: { x: pos.x, z: pos.z },
        heading,
        target: route?.at(-1) ?? null,
        room: 'reset',
        disc: { radius: ROOM_RADIUS, ghostRadius: GHOST_RADIUS },
        companions: Object.entries(RESET_SPOTS)
          .filter(([id]) => ['aldir', 'dwarf', 'halfling'].includes(id))
          .map(([id, s]) => ({ id, ...s })),
        spots: RESET_SPOTS,
        torches: TORCHES.map((t) => ({ x: t.x, z: t.z, present: t.present })),
        exit: { room: RESET_EXIT_ROOM, leaving },
      };
    },
  };
}

export const reset: RoomModule = {
  id: 'reset',
  titleKey: 'room.reset.title',
  create: createReset,
  shadows: false,
  hintKey: 'reset.hint',
  hintTouchKey: 'reset.hintTouch',
  exitTo: { room: RESET_EXIT_ROOM, labelKey: 'room.reset.back' },
};
