import type { Point } from './actions';

/** How fast the view catches up with the walker (per second). */
const CATCH_UP = 5;
/** The view never moves faster than this (world units per second). */
export const MAX_CAMERA_SPEED = 14;

export interface ViewSize {
  width: number;
  height: number;
}

/**
 * Where the middle of the view may be so that the edge of a round room (of this
 * `radius`, around the origin) comes into view no further than needed: per axis the
 * view stays inside the room's bounding square; if the view is larger than the room
 * on that axis, it is centred.
 */
export function clampFocus(goal: Point, radius: number, view: ViewSize): Point {
  const lim = (half: number) => Math.max(0, radius - half);
  const lx = lim(view.width / 2);
  const lz = lim(view.height / 2);
  return {
    x: Math.max(-lx, Math.min(lx, goal.x)),
    z: Math.max(-lz, Math.min(lz, goal.z)),
  };
}

/** One smooth step of the view towards `goal` (exponential, capped speed). */
export function followFocus(focus: Point, goal: Point, dt: number): Point {
  const k = 1 - Math.exp(-CATCH_UP * dt);
  let dx = (goal.x - focus.x) * k;
  let dz = (goal.z - focus.z) * k;
  const cap = MAX_CAMERA_SPEED * dt;
  const len = Math.hypot(dx, dz);
  if (len > cap) {
    dx *= cap / len;
    dz *= cap / len;
  }
  return { x: focus.x + dx, z: focus.z + dz };
}
