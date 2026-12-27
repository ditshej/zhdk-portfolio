import type { Point } from './actions';

/** A bench: its centre and the direction its front faces (`rotationY`, like in three.js). */
export interface BenchSpot {
  at: Point;
  rotationY: number;
}

/** The ghost sits down when it stands still within this distance of a bench centre. */
export const SIT_REACH = 1.2;
/** Seconds of standing still before the ghost sits down. */
export const SIT_DELAY = 0.4;

export interface SitState {
  seated: boolean;
  /** Seconds the ghost stood still within reach of a bench. */
  still: number;
  /** Index of the bench the ghost sits on, else null. */
  bench: number | null;
}

export const STANDING: SitState = { seated: false, still: 0, bench: null };

/** Index of the nearest bench within `reach` of `pos`, or null. */
export function benchInReach(
  benches: readonly BenchSpot[],
  pos: Point,
  reach = SIT_REACH,
): number | null {
  let best: number | null = null;
  let bestDist = reach;
  benches.forEach((b, i) => {
    const d = Math.hypot(b.at.x - pos.x, b.at.z - pos.z);
    if (d <= bestDist) {
      best = i;
      bestDist = d;
    }
  });
  return best;
}

/**
 * One step of the sit logic. `input` is true while the visitor gives any
 * input or the ghost is on its way (key, tap, route). Input stands the ghost
 * up at once; standing still within reach of a bench for `SIT_DELAY` sits it down.
 */
export function stepSit(
  state: SitState,
  input: boolean,
  pos: Point,
  benches: readonly BenchSpot[],
  dt: number,
): SitState {
  if (input) return STANDING;
  if (state.seated) return state;
  const bench = benchInReach(benches, pos);
  if (bench === null) return STANDING;
  const still = state.still + dt;
  return still >= SIT_DELAY
    ? { seated: true, still, bench }
    : { seated: false, still, bench: null };
}

/** Where the ghost sits on a bench: the middle of the seat. */
export function seatPoint(bench: BenchSpot): Point {
  return { ...bench.at };
}
