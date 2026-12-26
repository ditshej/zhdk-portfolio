import { describe, expect, it } from 'vitest';
import { moveToWorld } from './iso';

describe('moveToWorld', () => {
  it('is zero without input', () => {
    expect(moveToWorld({ x: 0, y: 0 })).toEqual({ x: 0, z: 0 });
  });
  it('moves right along the screen axis', () => {
    const w = moveToWorld({ x: 1, y: 0 });
    expect(w.x).toBeCloseTo(Math.SQRT1_2);
    expect(w.z).toBeCloseTo(-Math.SQRT1_2);
  });
  it('moves up (away) towards -x/-z', () => {
    const w = moveToWorld({ x: 0, y: 1 });
    expect(w.x).toBeCloseTo(-Math.SQRT1_2);
    expect(w.z).toBeCloseTo(-Math.SQRT1_2);
  });
  it('has unit length on diagonals', () => {
    const w = moveToWorld({ x: 1, y: 1 });
    expect(Math.hypot(w.x, w.z)).toBeCloseTo(1);
  });
});
