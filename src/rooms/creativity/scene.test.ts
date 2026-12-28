import { Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { sphereHides, sphereRotation } from './scene';
import { SPIRAL_VARIANT } from './variants';

describe('sphereRotation', () => {
  test('input (a different path position) turns the sphere', () => {
    const a = sphereRotation(SPIRAL_VARIANT, 1);
    const b = sphereRotation(SPIRAL_VARIANT, 2);
    expect(a.angleTo(b)).toBeGreaterThan(0.1);
  });
  test('the path point lies under the ghost (up) after the turn', () => {
    for (const s of [0, 3, 9]) {
      const q = sphereRotation(SPIRAL_VARIANT, s);
      const p = SPIRAL_VARIANT.local(s).applyQuaternion(q);
      expect(p.y).toBeCloseTo(1, 5);
    }
  });
});

describe('sphereHides', () => {
  test('the sphere hides points behind it', () => {
    expect(sphereHides(new Vector3(0, 0, 10), new Vector3(0, 0, -3), 3)).toBe(
      true,
    );
    expect(sphereHides(new Vector3(0, 0, 10), new Vector3(0, 0, 3), 3)).toBe(
      false,
    );
  });
});
