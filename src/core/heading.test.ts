import { describe, expect, it } from 'vitest';
import { stepHeading } from './heading';

describe('stepHeading', () => {
  const none = { x: 0, z: 0 };
  it('faces the key when held back and sliding sideways', () => {
    // key towards -x, but only a slide along +z happened
    const h = stepHeading(
      0,
      { x: -1, z: 0 },
      { x: 0, z: 0 },
      { x: -0.01, z: 0.05 },
      0.1,
      0.1,
    );
    expect(h).toBeCloseTo(-Math.PI / 2);
  });
  it('faces the key when not moving at all', () => {
    const h = stepHeading(
      0,
      { x: 1, z: 0 },
      { x: 0, z: 0 },
      { x: 0, z: 0 },
      0.1,
      0.1,
    );
    expect(h).toBeCloseTo(Math.PI / 2);
  });
  it('turns smoothly towards free movement', () => {
    const h = stepHeading(
      0,
      { x: 1, z: 0 },
      { x: 0, z: 0 },
      { x: 0.1, z: 0 },
      0.1,
      0.5,
    );
    expect(h).toBeCloseTo(Math.PI / 4);
  });
  it('turns towards a route move without keys', () => {
    const h = stepHeading(0, none, { x: 0, z: 0 }, { x: 0, z: -0.01 }, 0.1, 1);
    expect(Math.abs(h)).toBeCloseTo(Math.PI);
  });
  it('keeps the heading when nothing moves and no key is pressed', () => {
    expect(stepHeading(1, none, none, none, 0.1, 1)).toBe(1);
  });
});
