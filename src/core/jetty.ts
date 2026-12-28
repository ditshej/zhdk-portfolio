import type { Point } from './actions';
import { canStand, WALKER_RADIUS, type ParkLayout } from './garden';
import { mirrorPoint } from './mirror';

/**
 * The wooden jetty into the pond, in the coordinates of the entrance garden
 * (the mirror garden has it mirrored). The pond lies at x -3.5, z -5 with radius 4.2,
 * so the east shore is at x = 0.7 and the deck runs along x.
 */
export const JETTY = {
  z: -5,
  /** Land end of the deck. */
  shoreX: 1.9,
  /** Water end of the deck. */
  endX: -3.0,
  /** Half width of the deck. */
  half: 0.7,
  /** Height of the top of the deck. */
  deck: 0.16,
} as const;

const side = (p: Point, mirrored: boolean): Point =>
  mirrored ? mirrorPoint(p) : p;

/** Where the ghost stands at the water end of the jetty. */
export const jettyEnd = (mirrored = false): Point =>
  side({ x: JETTY.endX + 0.45, z: JETTY.z }, mirrored);

/** The spot on land in front of the jetty. */
export const jettyLanding = (mirrored = false): Point =>
  side({ x: JETTY.shoreX + 0.3, z: JETTY.z }, mirrored);

/** True when the walker (centre) is on the deck. */
export function onJetty(p: Point, mirrored = false): boolean {
  const q = side(p, mirrored);
  return (
    q.x >= JETTY.endX + 0.35 &&
    q.x <= JETTY.shoreX + 0.3 &&
    Math.abs(q.z - JETTY.z) <= JETTY.half - 0.25
  );
}

/** True when the walker may stand at `p`: on land, or on the deck over the water. */
export const canStandOrJetty = (
  layout: ParkLayout,
  p: Point,
  mirrored = false,
  radius = WALKER_RADIUS,
): boolean => canStand(layout, p, radius) || onJetty(p, mirrored);

/** Like `moveWalker`, but the jetty can be walked even though it lies over the water. */
export function moveWithJetty(
  layout: ParkLayout,
  from: Point,
  want: Point,
  mirrored = false,
  radius = WALKER_RADIUS,
): Point {
  return (
    [want, { x: want.x, z: from.z }, { x: from.x, z: want.z }].find((q) =>
      canStandOrJetty(layout, q, mirrored, radius),
    ) ?? from
  );
}
