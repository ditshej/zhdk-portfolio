import type { Point } from './actions';
import type { Tree } from './garden';

/**
 * An info point in a free-standing room: a piece of furniture or a sign.
 * It occupies an axis-aligned box (centre and half sizes) on the ground.
 */
export interface InfoPoint {
  id: string;
  /** `furniture` opens a large card, `sign` shows one sentence in the text box. */
  kind: 'furniture' | 'sign';
  x: number;
  z: number;
  hx: number;
  hz: number;
  /** Unit direction of its front side (where visitors stand); without it every side counts. */
  front?: Point;
}

/** The info point is "in front" when its edge is at most this far from the walker's centre. */
export const INFO_REACH = 0.95;
/** ... and lies within this angle (radians) around the walker's heading. */
export const INFO_CONE = (70 * Math.PI) / 180;
/** The distance from the edge at which a walker stands when it walks to an info point. */
export const APPROACH_GAP = 0.6;

/** The point of the info point's box nearest to `p`. */
export function nearestOnBox(ip: InfoPoint, p: Point): Point {
  return {
    x: Math.min(ip.x + ip.hx, Math.max(ip.x - ip.hx, p.x)),
    z: Math.min(ip.z + ip.hz, Math.max(ip.z - ip.hz, p.z)),
  };
}

/** Heading (radians, from +z towards +x, as the walker's) that looks from `from` to `to`. */
export const headingTo = (from: Point, to: Point): number =>
  Math.atan2(to.x - from.x, to.z - from.z);

const angleBetween = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * The info point in front of a walker at `pos` that looks along `heading`, or null:
 * none is near enough, or the walker looks away. Of several, the nearest wins.
 */
export function infoInFront<T extends InfoPoint>(
  points: readonly T[],
  pos: Point,
  heading: number,
  reach = INFO_REACH,
  cone = INFO_CONE,
): T | null {
  let best: T | null = null;
  let bestDist = Infinity;
  for (const ip of points) {
    const q = nearestOnBox(ip, pos);
    const d = Math.hypot(q.x - pos.x, q.z - pos.z);
    if (d > reach || d >= bestDist) continue;
    // Inside the box (cannot happen for a walker that respects obstacles): in front.
    if (d > 1e-6 && angleBetween(headingTo(pos, q), heading) > cone) continue;
    best = ip;
    bestDist = d;
  }
  return best;
}

export interface ApproachSpot {
  pos: Point;
  heading: number;
}

/**
 * Where a walker can stand to use an info point, and which way it looks there: free
 * spots `APPROACH_GAP` from the box, nearest to `from` first. Spots in front of the piece
 * (its `front` side) come before the others.
 */
export function approachSpots(
  ip: InfoPoint,
  isFree: (p: Point) => boolean,
  from: Point,
): ApproachSpot[] {
  const spots: Point[] = [];
  for (const k of [-0.6, 0, 0.6]) {
    const ax = ip.x + k * ip.hx;
    const az = ip.z + k * ip.hz;
    spots.push(
      { x: ax, z: ip.z - ip.hz - APPROACH_GAP },
      { x: ax, z: ip.z + ip.hz + APPROACH_GAP },
      { x: ip.x - ip.hx - APPROACH_GAP, z: az },
      { x: ip.x + ip.hx + APPROACH_GAP, z: az },
    );
  }
  const near = (a: Point, b: Point) =>
    Math.hypot(a.x - from.x, a.z - from.z) -
    Math.hypot(b.x - from.x, b.z - from.z);
  const front = ip.front;
  const inFront = (p: Point) =>
    front !== undefined &&
    (p.x - ip.x) * front.x + (p.z - ip.z) * front.z >
      Math.abs(front.x) * ip.hx + Math.abs(front.z) * ip.hz + 0.3;
  const free = spots.filter(isFree);
  return [
    ...free.filter(inFront).sort(near),
    ...free.filter((p) => !inFront(p)).sort(near),
  ].map((pos) => ({ pos, heading: headingTo(pos, nearestOnBox(ip, pos)) }));
}

/** The first of `approachSpots`, or null when none is free. */
export const approachSpot = (
  ip: InfoPoint,
  isFree: (p: Point) => boolean,
  from: Point,
): ApproachSpot | null => approachSpots(ip, isFree, from)[0] ?? null;

/**
 * Circles that cover the box (for walking around it): the walking code of the parks
 * knows only circular obstacles, so a long piece is a row of circles.
 */
export function boxBlockers(ip: InfoPoint): Tree[] {
  const r = Math.max(0.2, Math.min(ip.hx, ip.hz));
  const alongX = ip.hx >= ip.hz;
  const half = alongX ? ip.hx : ip.hz;
  const n = Math.max(1, Math.ceil((2 * half) / (2 * r)));
  const step = n > 1 ? (2 * (half - r)) / (n - 1) : 0;
  return Array.from({ length: n }, (_, i) => {
    const off = n > 1 ? -(half - r) + i * step : 0;
    return {
      x: ip.x + (alongX ? off : 0),
      z: ip.z + (alongX ? 0 : off),
      r,
      round: true,
    };
  });
}
