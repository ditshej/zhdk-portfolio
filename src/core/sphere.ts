/**
 * Logic of the sphere room: the ghost stays in place, the sphere turns under it.
 * The walker has one number, `s` (the path parameter). On a loop (a ring around
 * the sphere) `s` is an angle that wraps; on an open path (a spiral) it is
 * clamped to `0..length`. No DOM, no WebGL.
 */

export interface PathShape {
  /** A closed ring: `s` wraps around at a full turn. */
  loop: boolean;
  /** Open path: the largest `s`. Ring: a full turn (2 pi). */
  length: number;
}

export const TAU = Math.PI * 2;

/** The ring around the sphere (a full turn). */
export const RING: PathShape = { loop: true, length: TAU };

/** Brings `s` into the range of the path (wraps a ring, clamps an open path). */
export function normalizePath(s: number, shape: PathShape): number {
  if (shape.loop) {
    const m = ((s % shape.length) + shape.length) % shape.length;
    return m;
  }
  return Math.max(0, Math.min(shape.length, s));
}

/** Signed way from `from` to `to`: the shorter way on a ring, the direct way on an open path. */
export function pathDelta(from: number, to: number, shape: PathShape): number {
  const d = to - from;
  if (!shape.loop) return d;
  const wrapped =
    ((((d + shape.length / 2) % shape.length) + shape.length) % shape.length) -
    shape.length / 2;
  // Exactly half a turn: always go forward, so the result does not flip.
  return wrapped === -shape.length / 2 ? shape.length / 2 : wrapped;
}

/** -1, 0 or +1: the shorter direction from `from` to `to`. */
export function shorterDirection(
  from: number,
  to: number,
  shape: PathShape,
  epsilon = 1e-6,
): -1 | 0 | 1 {
  const d = pathDelta(from, to, shape);
  if (Math.abs(d) <= epsilon) return 0;
  return d > 0 ? 1 : -1;
}

/** One step of walking with a held direction (-1 / 0 / +1 from the move axis). */
export function stepPath(
  s: number,
  direction: number,
  speed: number,
  dt: number,
  shape: PathShape,
): number {
  return normalizePath(s + Math.sign(direction) * speed * dt, shape);
}

/** One step toward `target` on the shorter way. `arrived` once it is reached; never overshoots. */
export function stepToward(
  s: number,
  target: number,
  speed: number,
  dt: number,
  shape: PathShape,
): { s: number; arrived: boolean } {
  const d = pathDelta(s, target, shape);
  const step = speed * dt;
  if (Math.abs(d) <= step)
    return { s: normalizePath(target, shape), arrived: true };
  return { s: normalizePath(s + Math.sign(d) * step, shape), arrived: false };
}

/** The element closest to `s`, with its distance along the path; null if there are none. */
export function nearestElement(
  s: number,
  positions: readonly number[],
  shape: PathShape,
): { index: number; distance: number } | null {
  let best: { index: number; distance: number } | null = null;
  positions.forEach((p, index) => {
    const distance = Math.abs(pathDelta(s, p, shape));
    if (!best || distance < best.distance) best = { index, distance };
  });
  return best;
}

/** The element the walker stands at (within `reach`), or null. */
export function elementAt(
  s: number,
  positions: readonly number[],
  shape: PathShape,
  reach: number,
): number | null {
  const near = nearestElement(s, positions, shape);
  return near && near.distance <= reach ? near.index : null;
}

/** Even positions of `count` elements along the path. A ring spreads them over a full turn; an open path from the first to the last end. */
export function spreadPositions(
  count: number,
  shape: PathShape,
  margin = 0,
): number[] {
  if (count <= 0) return [];
  if (shape.loop)
    return Array.from({ length: count }, (_, i) => (i / count) * shape.length);
  const usable = shape.length - margin * 2;
  if (count === 1) return [margin];
  return Array.from(
    { length: count },
    (_, i) => margin + (i / (count - 1)) * usable,
  );
}

/** What the tap on an element means: stand there (open it) or walk there first. */
export function tapOutcome(
  s: number,
  tappedPosition: number,
  shape: PathShape,
  reach: number,
): 'open' | 'walk' {
  return Math.abs(pathDelta(s, tappedPosition, shape)) <= reach
    ? 'open'
    : 'walk';
}

export interface SphereItem {
  /** Stable id: `door` (start), `item1`..`item4`, `exit` (second door at the end). */
  id: string;
  kind: 'door' | 'panel';
  /** Position on the path. */
  s: number;
}

export const ITEM_IDS = [
  'door',
  'item1',
  'item2',
  'item3',
  'item4',
  'exit',
] as const;

/** The placeholder elements: a door first (the walker starts at it), four panels, a second door last. */
export function layoutItems(shape: PathShape, margin = 0): SphereItem[] {
  const positions = spreadPositions(ITEM_IDS.length, shape, margin);
  return ITEM_IDS.map((id, i) => ({
    id,
    kind: id === 'door' || id === 'exit' ? 'door' : 'panel',
    s: positions[i] ?? 0,
  }));
}

/** The room the doors of the sphere room lead to (the entrance garden, at house 5). */
export const DOOR_TARGET = 'entrance';

/** What an element does when the walker uses it: a door leaves the room, a panel opens. */
export function itemAction(
  item: SphereItem,
): { kind: 'room'; room: string } | { kind: 'panel'; id: string } {
  return item.kind === 'door'
    ? { kind: 'room', room: DOOR_TARGET }
    : { kind: 'panel', id: item.id };
}
