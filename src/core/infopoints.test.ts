import { describe, expect, it } from 'vitest';
import {
  approachSpot,
  boxBlockers,
  headingTo,
  infoInFront,
  INFO_REACH,
  type InfoPoint,
} from './infopoints';

const tv: InfoPoint = {
  id: 'tv',
  kind: 'furniture',
  x: 0,
  z: 0,
  hx: 0.9,
  hz: 0.3,
};
const lamp: InfoPoint = {
  id: 'lamp',
  kind: 'furniture',
  x: 3,
  z: 0,
  hx: 0.2,
  hz: 0.2,
};
const points = [tv, lamp];

describe('infoInFront', () => {
  it('finds the info point the walker looks at', () => {
    // South of the TV, looking north (towards -z).
    expect(infoInFront(points, { x: 0, z: 1 }, Math.PI)?.id).toBe('tv');
    // West of the lamp, looking east (+x).
    expect(infoInFront(points, { x: 2.1, z: 0 }, Math.PI / 2)?.id).toBe('lamp');
  });

  it('measures from the edge of a wide piece, not its centre', () => {
    expect(infoInFront(points, { x: 0.8, z: 1 }, Math.PI)?.id).toBe('tv');
  });

  it('finds none when the walker is away', () => {
    expect(
      infoInFront(points, { x: 0, z: 0.3 + INFO_REACH + 0.2 }, Math.PI),
    ).toBeNull();
    expect(infoInFront(points, { x: 10, z: 10 }, Math.PI)).toBeNull();
  });

  it('finds none when the walker looks the wrong way', () => {
    // Next to the TV, but looking south (away) or sideways.
    expect(infoInFront(points, { x: 0, z: 1 }, 0)).toBeNull();
    expect(infoInFront(points, { x: 0, z: 1 }, Math.PI / 2 + 0.2)).toBeNull();
  });

  it('takes the nearest of two', () => {
    const near: InfoPoint = { ...lamp, x: 0, z: 1.6 };
    // Standing between them, looking north-ish: the nearer one at the south is behind; TV is ahead.
    expect(infoInFront([tv, near], { x: 0, z: 1 }, Math.PI)?.id).toBe('tv');
    expect(infoInFront([tv, near], { x: 0, z: 1 }, 0)?.id).toBe(near.id);
  });

  it('handles headings beyond one turn', () => {
    expect(infoInFront(points, { x: 0, z: 1 }, Math.PI + 4 * Math.PI)?.id).toBe(
      'tv',
    );
  });
});

describe('approachSpot', () => {
  it('stands in front of the info point, looking at it', () => {
    const spot = approachSpot(tv, () => true, { x: 0, z: 5 });
    expect(spot).not.toBeNull();
    if (!spot) return;
    expect(spot.pos.z).toBeGreaterThan(0.3);
    // From there the info point is in front.
    expect(infoInFront(points, spot.pos, spot.heading)?.id).toBe('tv');
  });

  it('skips blocked sides and gives null when none is free', () => {
    const north = approachSpot(tv, (p) => p.z < 0, { x: 0, z: 5 });
    expect(north?.pos.z).toBeLessThan(0);
    expect(approachSpot(tv, () => false, { x: 0, z: 0 })).toBeNull();
  });
});

describe('boxBlockers', () => {
  it('covers a long piece with a row of circles inside its box', () => {
    const circles = boxBlockers(tv);
    expect(circles.length).toBeGreaterThan(1);
    for (const c of circles) {
      expect(Math.abs(c.x)).toBeLessThanOrEqual(tv.hx);
      expect(c.z).toBe(0);
    }
    expect(Math.min(...circles.map((c) => c.x - c.r))).toBeCloseTo(-tv.hx, 5);
    expect(Math.max(...circles.map((c) => c.x + c.r))).toBeCloseTo(tv.hx, 5);
  });

  it('is one circle for a small piece', () => {
    expect(boxBlockers(lamp)).toHaveLength(1);
  });
});

it('headingTo looks from +z towards +x', () => {
  expect(headingTo({ x: 0, z: 0 }, { x: 1, z: 0 })).toBeCloseTo(Math.PI / 2);
  expect(headingTo({ x: 0, z: 0 }, { x: 0, z: -1 })).toBeCloseTo(Math.PI);
});
