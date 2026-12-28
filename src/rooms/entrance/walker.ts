import type { Group } from 'three';
import type { ActionState, Point } from '../../core/actions';
import { houseCorners } from '../../core/camera';
import { followRoute, type RouteProgress } from '../../core/follow';
import { doorNear, type ParkLayout } from '../../core/garden';
import { moveToWorld } from '../../core/iso';
import { jettyWalkPath, moveWithJetty } from '../../core/jetty';
import { hidingHouses, hidingTrees } from '../../core/occlusion';
import type { RoomContext } from '../../core/room';
import { setHouseOpacity, setTreeOpacity } from './scene';

/** World units per second, in both gardens. */
export const SPEED = 4;
const TURN = 14; // how fast the ghost turns to its walking direction
/** The camera keeps a house in view when the ghost is this close to its door. */
export const KEEP_REACH = 4;
const FADE_OPACITY = 0.3; // a house or tree that hides the ghost
const FADE_SPEED = 5; // opacity change per second

/** What a tap on an object of the scene means for the walker. */
export interface PickRoute {
  route: Point[];
  /** Index of the house the route leads to (for tests), if any. */
  house?: number;
}

/**
 * Walking of the ghost in a park (entrance garden and mirror garden share it):
 * keys, taps on the ground and on objects, following a route, turning, and giving up when
 * blocked. The jetty can be walked. Pure but for the room context it is handed.
 */
export interface GardenWalker {
  pos: Point;
  heading: number;
  /** The tapped ground point that is still being walked to, or null. */
  target: Point | null;
  route: Point[] | null;
  routeHouse: number | null;
  reset(pos: Point, heading: number): void;
  /** Stops walking (keeps the position). */
  stop(): void;
  /** Moves the walker; true when it asked to move this frame (keys or route). */
  advance(
    ctx: RoomContext,
    dt: number,
    actions: ActionState,
    onPick?: (pick: string) => PickRoute | null,
  ): boolean;
}

export function createWalker(
  layout: ParkLayout,
  mirrored: boolean,
): GardenWalker {
  let progress: RouteProgress = { index: 0 };
  const w: GardenWalker = {
    pos: layout.start,
    heading: 0,
    target: null,
    route: null,
    routeHouse: null,
    reset(pos, heading) {
      w.pos = pos;
      w.heading = heading;
      w.stop();
    },
    stop() {
      w.target = null;
      w.route = null;
      w.routeHouse = null;
      progress = { index: 0 };
    },
    advance(ctx, dt, actions, onPick) {
      const step = SPEED * dt;
      const dir = moveToWorld(actions.move);
      let want: Point | null = null;
      w.target = actions.target;
      const picked = actions.pick !== null ? onPick?.(actions.pick) : null;
      if (dir.x !== 0 || dir.z !== 0 || actions.cancel) {
        // Keyboard input cancels a route.
        w.route = null;
        w.routeHouse = null;
      } else if (picked) {
        // A tap on a house or a sign: follow the route it gives.
        ctx.clearTarget();
        w.target = null;
        w.route = picked.route.length > 0 ? picked.route : null;
        w.routeHouse = w.route ? (picked.house ?? null) : null;
        progress = { index: 0 };
      } else if (actions.target) {
        // A tap on the ground: walk around trees, bushes and houses (over the
        // jetty where it leads) to it, or to the nearest point that can be reached.
        const found = jettyWalkPath(layout, w.pos, actions.target, mirrored);
        ctx.clearTarget();
        w.target = null;
        w.route = found.length > 0 ? found : null;
        w.routeHouse = null;
        progress = { index: 0 };
      }
      if (dir.x !== 0 || dir.z !== 0) {
        // Keyboard movement wins over a pending target.
        ctx.clearTarget();
        w.target = null;
        want = { x: w.pos.x + dir.x * step, z: w.pos.z + dir.z * step };
      } else if (w.route) {
        const next = followRoute(w.route, progress, w.pos, step);
        progress = next.progress;
        want = next.want;
        if (!want) {
          w.route = null;
          w.routeHouse = null;
        }
      }
      if (want) {
        const next = moveWithJetty(layout, w.pos, want, mirrored);
        const moved = Math.hypot(next.x - w.pos.x, next.z - w.pos.z);
        if (moved > 1e-4) {
          const goal = Math.atan2(next.x - w.pos.x, next.z - w.pos.z);
          const diff = Math.atan2(
            Math.sin(goal - w.heading),
            Math.cos(goal - w.heading),
          );
          w.heading += diff * Math.min(1, TURN * dt);
        } else if (dir.x !== 0 || dir.z !== 0) {
          // A key pressed against something still turns the ghost to face it.
          w.heading = Math.atan2(want.x - w.pos.x, want.z - w.pos.z);
        }
        // Blocked by a wall or a tree: give up on the target instead of pushing on.
        if ((w.target || w.route) && moved < step * 0.1) {
          ctx.clearTarget();
          w.stop();
        }
        w.pos = next;
      }
      return want !== null;
    },
  };
  return w;
}

/** The camera keep and the fading of houses and trees that hide the ghost. */
export interface GardenView {
  readonly opacity: number[];
  readonly treeOpacity: number[];
  reset(): void;
  update(ctx: RoomContext, root: Group | null, dt: number, pos: Point): void;
}

export function createView(layout: ParkLayout): GardenView {
  const opacity = layout.houses.map(() => 1);
  const treeOpacity = layout.trees.map(() => 1);
  let kept: number | null = null;
  const fade = (
    root: Group | null,
    levels: number[],
    hiding: readonly number[],
    dt: number,
    apply: (root: Group, i: number, o: number) => void,
  ) =>
    levels.forEach((o, i) => {
      const goal = hiding.includes(i) ? FADE_OPACITY : 1;
      const next =
        o + Math.sign(goal - o) * Math.min(Math.abs(goal - o), FADE_SPEED * dt);
      if (next === o || !root) return;
      levels[i] = next;
      apply(root, i, next);
    });
  return {
    opacity,
    treeOpacity,
    reset() {
      opacity.fill(1);
      treeOpacity.fill(1);
      kept = null;
    },
    update(ctx, root, dt, pos) {
      // A house close to the ghost stays fully in view, even past the park edge.
      const close = doorNear(layout, pos, KEEP_REACH);
      if ((close?.index ?? null) !== kept) {
        kept = close?.index ?? null;
        ctx.setCameraKeep(close ? houseCorners(close) : null);
      }
      // Houses and trees between the camera and the ghost fade out, then fade back in.
      fade(
        root,
        opacity,
        hidingHouses(layout.houses, pos),
        dt,
        setHouseOpacity,
      );
      fade(
        root,
        treeOpacity,
        hidingTrees(layout.trees, pos),
        dt,
        setTreeOpacity,
      );
    },
  };
}
