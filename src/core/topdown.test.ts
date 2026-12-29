import { describe, expect, it } from 'vitest';
import { MAX_CAMERA_SPEED, clampFocus, followFocus } from './topdown';

describe('followFocus', () => {
  it('moves smoothly: no jump above the threshold per frame', () => {
    let f = { x: 0, z: 0 };
    const goal = { x: 11, z: -11 };
    const dt = 1 / 60;
    for (let i = 0; i < 600; i++) {
      const n = followFocus(f, goal, dt);
      expect(Math.hypot(n.x - f.x, n.z - f.z)).toBeLessThanOrEqual(
        MAX_CAMERA_SPEED * dt + 1e-9,
      );
      f = n;
    }
    expect(f.x).toBeCloseTo(11, 2);
    expect(f.z).toBeCloseTo(-11, 2);
  });

  it('stays put at the goal', () => {
    expect(followFocus({ x: 1, z: 2 }, { x: 1, z: 2 }, 0.1)).toEqual({
      x: 1,
      z: 2,
    });
  });
});

describe('clampFocus', () => {
  it('keeps the room edge no further in view than needed', () => {
    const view = { width: 8, height: 6 };
    const f = clampFocus({ x: 50, z: -50 }, 12, view);
    expect(f.x + 4).toBeCloseTo(12, 9);
    expect(f.z - 3).toBeCloseTo(-12, 9);
  });

  it('leaves a goal inside the limits alone', () => {
    expect(clampFocus({ x: 1, z: 2 }, 12, { width: 8, height: 6 })).toEqual({
      x: 1,
      z: 2,
    });
  });

  it('centres the view where it is larger than the room', () => {
    expect(clampFocus({ x: 5, z: 5 }, 12, { width: 40, height: 6 })).toEqual({
      x: 0,
      z: 5,
    });
  });
});
