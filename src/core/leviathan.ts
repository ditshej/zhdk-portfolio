import type { ActionState, Point } from './actions';

/** Pure logic of the room `leviathan`: movement, land and sea, the chase camera. No DOM, no WebGL. */

/** The room is round; the walker never leaves it. */
export const ROOM_RADIUS = 36;
/** Half width of the beach strip around the diagonal. */
export const BEACH_HALF = 2;
/** Radius of the walker for collisions. */
export const FIGURE_RADIUS = 0.45;

const SQ = Math.SQRT1_2;
/** Unit vector pointing from the island to the open sea. */
export const SHORE_NORMAL: Readonly<Point> = { x: SQ, z: SQ };
/** Unit vector along the beach. */
export const SHORE_TANGENT: Readonly<Point> = { x: SQ, z: -SQ };

/** A point from the shore frame: `u` towards the sea (negative = island), `v` along the beach. */
export function fromShore(u: number, v: number): Point {
  return {
    x: u * SHORE_NORMAL.x + v * SHORE_TANGENT.x,
    z: u * SHORE_NORMAL.z + v * SHORE_TANGENT.z,
  };
}

/** Signed distance to the middle of the beach: negative on the island, positive on the sea. */
export function shoreDistance(p: Point): number {
  return (p.x + p.z) * SQ;
}

export type Terrain = 'land' | 'beach' | 'sea';

/** The diagonal splits the room: land on one side, a beach strip, then the sea. */
export function terrainAt(p: Point): Terrain {
  const d = shoreDistance(p);
  if (d < -BEACH_HALF) return 'land';
  if (d < BEACH_HALF) return 'beach';
  return 'sea';
}

/** True where the walker rides a boat. */
export function isSea(p: Point): boolean {
  return terrainAt(p) === 'sea';
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0 = sunny island, 1 = stormy high sea; the mood changes across the beach. */
export function moodAt(p: Point): number {
  return smooth(-3, 18, shoreDistance(p));
}

/** A round obstacle (tree, rock) on the floor. */
export interface Obstacle extends Point {
  r: number;
}

/** Position on the floor and looking direction (angle around the y axis; forward is (sin, cos)). */
export interface Figure extends Point {
  heading: number;
}

export const WALK_SPEED = 4;
export const BOAT_SPEED = 6;
export const BACK_FACTOR = 0.6;
export const TURN_SPEED = 1.9;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Unit vector in the looking direction. */
export function forward(heading: number): Point {
  return { x: Math.sin(heading), z: Math.cos(heading) };
}

/** Pushes a point out of all obstacles and back into the room. */
export function keepInside(
  p: Point,
  obstacles: readonly Obstacle[],
  radius = FIGURE_RADIUS,
): Point {
  let { x, z } = p;
  for (const o of obstacles) {
    const dx = x - o.x;
    const dz = z - o.z;
    const min = o.r + radius;
    const d = Math.hypot(dx, dz);
    if (d < min) {
      const nx = d > 1e-6 ? dx / d : 1;
      const nz = d > 1e-6 ? dz / d : 0;
      x = o.x + nx * min;
      z = o.z + nz * min;
    }
  }
  const limit = ROOM_RADIUS - 1;
  const len = Math.hypot(x, z);
  if (len > limit) {
    x = (x / len) * limit;
    z = (z / len) * limit;
  }
  return { x, z };
}

/**
 * One step of the walker. Up/down move along the looking direction, left/right only turn
 * (right turns clockwise seen from above). The boat is faster than walking.
 */
export function stepFigure(
  f: Figure,
  move: ActionState['move'],
  dt: number,
  obstacles: readonly Obstacle[] = [],
): Figure {
  const heading = wrap(f.heading - move.x * TURN_SPEED * dt);
  const speed = isSea(f) ? BOAT_SPEED : WALK_SPEED;
  const along = move.y * (move.y < 0 ? BACK_FACTOR : 1) * speed * dt;
  const dir = forward(heading);
  const next = keepInside(
    { x: f.x + dir.x * along, z: f.z + dir.z * along },
    obstacles,
  );
  return { ...next, heading };
}

/** Where the chase camera sits and looks, relative to the walker. */
export const CHASE = {
  distance: 6.5,
  /** Above the tree crowns (top at 3.4), so a camera close to the walker is never inside one. */
  height: 3.5,
  lookAhead: 2.5,
  lookHeight: 1,
  margin: 0.3,
  /** Turn rate of the camera towards the walker's heading (per second). */
  headingRate: 5,
  /** How fast the camera moves in when something is in the way (units per second). */
  inSpeed: 30,
  /** How fast it moves out again. */
  outSpeed: 4,
} as const;

/** The smoothed part of the camera: its own heading and its distance behind the walker. */
export interface ChaseState {
  heading: number;
  distance: number;
}

export interface ChasePose {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
}

/** Free distance behind the walker (looking along `heading`) up to `wanted`; obstacles shorten it, down to 0 (camera straight above the walker). */
export function clearDistance(
  from: Point,
  heading: number,
  obstacles: readonly Obstacle[],
  wanted: number = CHASE.distance,
): number {
  const dir = forward(heading);
  const bx = -dir.x;
  const bz = -dir.z;
  let free = wanted;
  for (const o of obstacles) {
    const ox = o.x - from.x;
    const oz = o.z - from.z;
    const r = o.r + CHASE.margin;
    // The walker stands under this obstacle (e.g. a crown): the camera is above it, so it cannot block.
    if (Math.hypot(ox, oz) < o.r) continue;
    const along = ox * bx + oz * bz;
    if (along <= 0) continue;
    const off = Math.abs(ox * bz - oz * bx);
    if (off >= r) continue;
    const hit = along - Math.sqrt(r * r - off * off);
    free = Math.min(free, Math.max(0, hit));
  }
  return free;
}

/** Camera exactly behind the walker (no lag), at the given distance. */
export function chaseState(f: Figure): ChaseState {
  return { heading: f.heading, distance: CHASE.distance };
}

/** One smoothing step: the heading follows softly, the distance shrinks fast and grows slowly. */
export function stepChase(
  state: ChaseState,
  f: Figure,
  obstacles: readonly Obstacle[],
  dt: number,
): ChaseState {
  const k = 1 - Math.exp(-CHASE.headingRate * dt);
  const heading = wrap(state.heading + wrap(f.heading - state.heading) * k);
  const goal = clearDistance(f, heading, obstacles);
  const distance =
    goal < state.distance
      ? Math.max(goal, state.distance - CHASE.inSpeed * dt)
      : Math.min(goal, state.distance + CHASE.outSpeed * dt);
  return { heading, distance };
}

/** Camera position and look-at point from the walker and the smoothed state. */
export function chasePose(f: Figure, state: ChaseState): ChasePose {
  const back = forward(state.heading);
  const ahead = forward(f.heading);
  return {
    position: [
      f.x - back.x * state.distance,
      CHASE.height,
      f.z - back.z * state.distance,
    ],
    target: [
      f.x + ahead.x * CHASE.lookAhead,
      CHASE.lookHeight,
      f.z + ahead.z * CHASE.lookAhead,
    ],
  };
}

/** A place where E opens a card: a point on the floor and how close the walker has to be. */
export interface Spot extends Point {
  id: string;
  reach: number;
}

/** The nearest spot the walker stands close enough to, or null. */
export function spotNear<T extends Spot>(
  spots: readonly T[],
  p: Point,
): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const s of spots) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d <= s.reach && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** Where the walker stands to talk to `target`: `distance` away on the side of `from`, looking at it. */
export function standBefore(
  target: Point,
  from: Point,
  distance: number,
): Figure {
  const dx = from.x - target.x;
  const dz = from.z - target.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: target.x + (dx / len) * distance,
    z: target.z + (dz / len) * distance,
    heading: Math.atan2(-dx, -dz),
  };
}

/** The entry `name` of `places`, or null; only own entries count (no `constructor`, `__proto__`, ...). */
export function placeNamed<T>(
  places: Readonly<Record<string, T>>,
  name: string | null | undefined,
): T | null {
  return name != null && Object.hasOwn(places, name)
    ? (places[name] ?? null)
    : null;
}
