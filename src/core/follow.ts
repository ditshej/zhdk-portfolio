import type { Point } from './actions';

/** Progress of a walker along a list of waypoints. */
export interface RouteProgress {
  /** Index of the waypoint the walker heads for; `route.length` when done. */
  index: number;
}

/** A waypoint counts as reached within this distance. */
export const ROUTE_REACH = 0.3;

/**
 * One step of following a route. Returns where the walker wants to go this
 * frame (at most `step` away, never beyond the waypoint) and the new progress.
 * Waypoints that lie closer than `reach` are skipped; the last one is
 * approached exactly. Pure: the caller moves the walker and may be blocked.
 */
export function followRoute(
  route: readonly Point[],
  progress: RouteProgress,
  pos: Point,
  step: number,
  reach = ROUTE_REACH,
): { want: Point | null; progress: RouteProgress } {
  let index = progress.index;
  while (index < route.length) {
    const wp = route[index] as Point;
    const d = Math.hypot(wp.x - pos.x, wp.z - pos.z);
    const last = index === route.length - 1;
    if (d <= (last ? Math.max(step, 0.05) : reach)) {
      if (last) return { want: wp, progress: { index: route.length } };
      index++;
      continue;
    }
    const f = Math.min(1, step / d);
    return {
      want: { x: pos.x + (wp.x - pos.x) * f, z: pos.z + (wp.z - pos.z) * f },
      progress: { index },
    };
  }
  return { want: null, progress: { index: route.length } };
}
