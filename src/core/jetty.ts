import type { Point } from './actions';
import { canStand, walkPath, WALKER_RADIUS, type ParkLayout } from './garden';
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
  const dx = want.x - from.x;
  const dz = want.z - from.z;
  // Besides the straight and axis-parallel slides, try a few turned steps so that
  // the walker glides around the round obstacles (a gap between two of them is
  // passable even where the axis slides are blocked).
  const turned = [0.4, -0.4, 0.8, -0.8, 1.2, -1.2].map((a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: from.x + dx * c - dz * s, z: from.z + dx * s + dz * c };
  });
  return (
    [want, { x: want.x, z: from.z }, { x: from.x, z: want.z }, ...turned].find(
      (q) => canStandOrJetty(layout, q, mirrored, radius),
    ) ?? from
  );
}

/** The ghost jumps after it has stood at the water end for this long (seconds). */
export const JUMP_DWELL = 1;
/** Duration of the jump arc (seconds). */
export const JUMP_DURATION = 1.1;
/** The ghost counts as standing at the end within this distance of `jettyEnd`. */
export const END_REACH = 0.3;
/** Name of the pick id of the sign (a tap on it walks to the end and jumps). */
export const JUMP_SIGN_PICK = 'jump-sign';

/** Where the "Jump" sign stands: on the water end of the deck, behind the ghost. */
export const jettySign = (mirrored = false): Point =>
  side({ x: JETTY.endX + 0.08, z: JETTY.z }, mirrored);

/** True when the walker stands at the water end of the deck. */
export const atJettyEnd = (p: Point, mirrored = false): boolean => {
  const end = jettyEnd(mirrored);
  return Math.hypot(p.x - end.x, p.z - end.z) <= END_REACH;
};

export interface Dwell {
  /** Seconds the walker has stood at the end. */
  time: number;
  /**
   * False until the walker has been away from the end once: arriving by a jump or
   * opening the room directly puts the ghost on the end without a new jump.
   */
  armed: boolean;
}

export const FRESH_DWELL: Dwell = { time: 0, armed: false };

/** One step of the dwell timer; `ready` is true when the walker has stood long enough. */
export function stepDwell(
  dwell: Dwell,
  atEnd: boolean,
  dt: number,
  needed = JUMP_DWELL,
): { dwell: Dwell; ready: boolean } {
  if (!atEnd) return { dwell: { time: 0, armed: true }, ready: false };
  if (!dwell.armed) return { dwell, ready: false };
  const time = dwell.time + dt;
  return { dwell: { time, armed: true }, ready: time >= needed };
}

/** How far past the end of the deck the ghost lands in the water. */
const JUMP_REACH = 1.5;
const JUMP_PEAK = 1;
/** Height of the water surface below which the ghost is under water. */
export const WATER_LEVEL = 0.02;

/**
 * Position of the ghost on the jump arc, `t` from 0 (at the end of the deck) to 1
 * (under water, over the pond). `y` is the height of the ghost's centre.
 */
export function jumpPoint(
  t: number,
  mirrored = false,
): { x: number; z: number; y: number } {
  const k = Math.min(1, Math.max(0, t));
  const start = { x: JETTY.endX + 0.45, z: JETTY.z };
  const p = side({ x: start.x - JUMP_REACH * k, z: start.z }, mirrored);
  const y =
    JETTY.deck + 0.2 + JUMP_PEAK * 4 * k * (1 - k) - (JETTY.deck + 0.9) * k * k;
  return { ...p, y };
}

/** Where the ghost enters the water (the point of the splash). */
export const splashPoint = (mirrored = false): Point => {
  const { x, z } = jumpPoint(1, mirrored);
  return { x, z };
};

/**
 * Walking route that knows the jetty: a target on the deck is reached over the land
 * end, a walker on the deck leaves over the land end first. Pure.
 */
export function jettyWalkPath(
  layout: ParkLayout,
  from: Point,
  to: Point,
  mirrored = false,
): Point[] {
  const landing = jettyLanding(mirrored);
  const fromDeck = onJetty(from, mirrored);
  const toDeck = onJetty(to, mirrored);
  if (fromDeck && toDeck) return [to];
  if (toDeck) return [...walkPath(layout, from, landing), landing, to];
  if (fromDeck) return [landing, ...walkPath(layout, landing, to)];
  return walkPath(layout, from, to);
}
