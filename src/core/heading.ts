import type { Point } from './actions';

const TURN_SNAP = 0.95;

/**
 * New heading of a ghost that tried to move `step` and got `moved`.
 * With keys pressed and the move held back (sliding along an obstacle), the
 * ghost faces the key direction, not the sliding direction; this does not
 * depend on the frame rate. Otherwise it turns smoothly towards the movement.
 */
export function stepHeading(
  heading: number,
  keyDir: Point,
  from: Point,
  to: Point,
  step: number,
  turn: number,
): number {
  const moved = Math.hypot(to.x - from.x, to.z - from.z);
  const keys = keyDir.x !== 0 || keyDir.z !== 0;
  if (keys && moved < step * TURN_SNAP) {
    return Math.atan2(keyDir.x, keyDir.z);
  }
  if (moved <= 1e-4) return heading;
  const goal = Math.atan2(to.x - from.x, to.z - from.z);
  const diff = Math.atan2(Math.sin(goal - heading), Math.cos(goal - heading));
  return heading + diff * Math.min(1, turn);
}
