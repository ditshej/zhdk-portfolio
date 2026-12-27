import { describe, expect, it } from 'vitest';
import {
  benchInReach,
  SIT_DELAY,
  SIT_REACH,
  STANDING,
  stepSit,
  type BenchSpot,
} from './sit';

const benches: BenchSpot[] = [
  { at: { x: 0, z: 0 }, rotationY: 0 },
  { at: { x: 10, z: 0 }, rotationY: 1 },
];

describe('benchInReach', () => {
  it('finds the nearest bench within reach', () => {
    expect(benchInReach(benches, { x: 0.5, z: 0.5 })).toBe(0);
    expect(benchInReach(benches, { x: 9, z: 0 })).toBe(1);
  });
  it('is null out of reach', () => {
    expect(benchInReach(benches, { x: SIT_REACH + 0.1, z: 0 })).toBeNull();
    expect(benchInReach(benches, { x: 5, z: 0 })).toBeNull();
  });
});

describe('stepSit', () => {
  const near = { x: 0.4, z: 0.4 };
  it('sits down only after standing still for the delay', () => {
    let s = stepSit(STANDING, false, near, benches, SIT_DELAY / 2);
    expect(s.seated).toBe(false);
    s = stepSit(s, false, near, benches, SIT_DELAY / 2);
    expect(s.seated).toBe(true);
    expect(s.bench).toBe(0);
  });
  it('does not sit out of reach', () => {
    const s = stepSit(STANDING, false, { x: 5, z: 5 }, benches, 5);
    expect(s.seated).toBe(false);
  });
  it('does not sit while there is input', () => {
    const s = stepSit(STANDING, true, near, benches, 5);
    expect(s.seated).toBe(false);
  });
  it('input resets the waiting time', () => {
    let s = stepSit(STANDING, false, near, benches, SIT_DELAY * 0.9);
    s = stepSit(s, true, near, benches, 0.01);
    s = stepSit(s, false, near, benches, SIT_DELAY * 0.9);
    expect(s.seated).toBe(false);
  });
  it('stays seated while idle and stands up on the next input', () => {
    let s = stepSit(STANDING, false, near, benches, SIT_DELAY);
    expect(s.seated).toBe(true);
    s = stepSit(s, false, near, benches, 10);
    expect(s.seated).toBe(true);
    s = stepSit(s, true, near, benches, 0.016);
    expect(s).toEqual(STANDING);
  });
});
