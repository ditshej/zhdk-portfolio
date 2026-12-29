import type { Point } from './actions';
import { findPath } from './pathfind';

/** A round obstacle on the floor. */
export interface Circle {
  x: number;
  z: number;
  r: number;
}

/** A round room around the origin with a walker of radius `walker` and round obstacles. */
export interface Disc {
  radius: number;
  walker: number;
  obstacles: readonly Circle[];
}

/** Extra distance kept from obstacles and the wall when planning a path. */
const MARGIN = 0.03;
const EPS = 1e-9;

/** Largest distance of the walker's centre from the middle. */
const reach = (d: Disc) => d.radius - d.walker;

/** Moves `p` to the edge of the circle of this `radius` if it lies outside. */
export function clampToCircle(p: Point, radius: number): Point {
  const len = Math.hypot(p.x, p.z);
  if (len <= radius) return p;
  const k = radius / len;
  return { x: p.x * k, z: p.z * k };
}

/** Pushes `p` out of the circle `c` (the walker keeps `walker` distance from its rim). */
function pushOut(p: Point, c: Circle, walker: number): Point {
  const min = c.r + walker;
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  const len = Math.hypot(dx, dz);
  if (len >= min) return p;
  // Exactly in the centre: any direction will do.
  if (len < EPS) return { x: c.x + min, z: c.z };
  return { x: c.x + (dx / len) * min, z: c.z + (dz / len) * min };
}

/**
 * Where the walker ends up when it wants to go from `from` to `want`: held inside
 * the wall and out of every obstacle, sliding along both instead of stopping.
 * Pure; `from` is only used for the way out of a deadlock between two shapes.
 */
export function moveInDisc(disc: Disc, from: Point, want: Point): Point {
  let p = want;
  for (let i = 0; i < 4; i++) {
    for (const o of disc.obstacles) p = pushOut(p, o, disc.walker);
    p = clampToCircle(p, reach(disc));
  }
  // Squeezed between wall and obstacle with no room: stay where we were.
  return canStand(disc, p, 1e-6) ? p : from;
}

/** True when the walker may stand at `p` (inside the wall, clear of obstacles), within `slack`. */
export function canStand(disc: Disc, p: Point, slack = 0): boolean {
  if (Math.hypot(p.x, p.z) > reach(disc) + slack + EPS) return false;
  return disc.obstacles.every(
    (o) => Math.hypot(p.x - o.x, p.z - o.z) >= o.r + disc.walker - slack - EPS,
  );
}

/** The closest standable point to `p`: held inside the wall and out of the obstacles. */
export function nearestStandable(disc: Disc, p: Point): Point {
  return moveInDisc(disc, clampToCircle(p, reach(disc)), p);
}

/**
 * Way from `from` to a tapped floor point around the obstacles. A tap outside the
 * wall (or on an obstacle) aims at the nearest point the walker can stand on.
 * Waypoints without `from`; the last one is the aim.
 */
export function discPath(disc: Disc, from: Point, to: Point): Point[] {
  const aim = nearestStandable(disc, to);
  const padded: Disc = {
    ...disc,
    walker: disc.walker + MARGIN,
    radius: disc.radius,
  };
  const standable = (p: Point) =>
    Math.hypot(p.x, p.z) <= reach(disc) + EPS && canStand(padded, p, MARGIN);
  return findPath(standable, from, aim, { radius: disc.radius, cell: 0.4 });
}
