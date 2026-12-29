import { describe, expect, it } from 'vitest';
import {
  canStand,
  clampToCircle,
  discPath,
  moveInDisc,
  nearestStandable,
  type Disc,
} from './disc';

const disc: Disc = {
  radius: 10,
  walker: 0.5,
  obstacles: [
    { x: 0, z: 0, r: 1 },
    { x: 3, z: 0, r: 0.7 },
  ],
};
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

describe('moveInDisc', () => {
  it('puts a position outside the wall back on the edge (minus walker radius)', () => {
    const p = moveInDisc(disc, { x: 9, z: 0 }, { x: 14, z: 0 });
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(9.5, 9);
  });

  it('slides along the wall instead of stopping', () => {
    const from = { x: 9.5, z: 0 };
    const p = moveInDisc(disc, from, { x: 9.8, z: 1 });
    expect(p.z).toBeGreaterThan(0.5);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(9.5, 9);
  });

  it('keeps the walker out of obstacles (distance at least the sum of radii)', () => {
    for (const o of disc.obstacles) {
      const p = moveInDisc(
        disc,
        { x: o.x, z: o.z + 3 },
        { x: o.x + 0.1, z: o.z },
      );
      for (const q of disc.obstacles)
        expect(dist(p, q)).toBeGreaterThanOrEqual(q.r + disc.walker - 1e-6);
    }
  });

  it('handles the exact centre of an obstacle', () => {
    const p = moveInDisc(disc, { x: 0, z: 4 }, { x: 0, z: 0 });
    expect(dist(p, { x: 0, z: 0 })).toBeGreaterThanOrEqual(1.5 - 1e-6);
  });

  it('stays put when wall and obstacle leave no room', () => {
    const tight: Disc = {
      radius: 2,
      walker: 0.5,
      obstacles: [{ x: 0, z: 0, r: 1 }],
    };
    const from = { x: 1.5, z: 0 };
    expect(moveInDisc(tight, from, { x: 0, z: 0 })).toEqual(from);
  });
});

describe('canStand and clampToCircle', () => {
  it('knows free and blocked places', () => {
    expect(canStand(disc, { x: 6, z: 6 })).toBe(true);
    expect(canStand(disc, { x: 9.9, z: 0 })).toBe(false);
    expect(canStand(disc, { x: 0.5, z: 0.5 })).toBe(false);
  });

  it('leaves inner points alone', () => {
    const p = { x: 1, z: 2 };
    expect(clampToCircle(p, 5)).toBe(p);
  });
});

describe('discPath', () => {
  /** Smallest distance of the polyline to the centre of a circle. */
  const gap = (
    pts: { x: number; z: number }[],
    c: { x: number; z: number },
  ) => {
    let min = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as { x: number; z: number };
      const b = pts[i] as { x: number; z: number };
      const n = Math.max(1, Math.ceil(dist(a, b) / 0.02));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        min = Math.min(
          min,
          dist({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, c),
        );
      }
    }
    return min;
  };

  it('walks around a companion to a tap behind it', () => {
    const from = { x: -4, z: 0 };
    const to = { x: 5.5, z: 0 };
    const path = discPath(disc, from, to);
    expect(path.length).toBeGreaterThan(0);
    expect(path.at(-1)).toEqual(to);
    const all = [from, ...path];
    for (const o of disc.obstacles)
      expect(gap(all, o)).toBeGreaterThanOrEqual(o.r + disc.walker - 0.01);
    for (const p of path)
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(9.5 + 1e-6);
  });

  it('keeps exactly the walker radius to obstacles (no extra margin)', () => {
    const o = disc.obstacles[0] as { x: number; z: number; r: number };
    const path = discPath(disc, { x: o.x - 4, z: o.z }, { x: o.x + 4, z: o.z });
    const all = [{ x: o.x - 4, z: o.z }, ...path];
    expect(gap(all, o)).toBeGreaterThanOrEqual(o.r + disc.walker - 1e-6);
    expect(canStand(disc, { x: o.x + o.r + disc.walker, z: o.z })).toBe(true);
    expect(canStand(disc, { x: o.x + o.r + disc.walker - 0.01, z: o.z })).toBe(
      false,
    );
  });

  it('goes straight when nothing is in the way', () => {
    expect(discPath(disc, { x: -4, z: 5 }, { x: 4, z: 5 })).toEqual([
      { x: 4, z: 5 },
    ]);
  });

  it('aims at the nearest point inside the circle for a tap outside', () => {
    const path = discPath(disc, { x: 0, z: 5 }, { x: 0, z: 30 });
    const end = path.at(-1) as { x: number; z: number };
    expect(end.x).toBeCloseTo(0, 6);
    expect(end.z).toBeCloseTo(9.5, 6);
    expect(nearestStandable(disc, { x: 30, z: 0 }).x).toBeCloseTo(9.5, 6);
  });

  it('aims beside an obstacle for a tap on it', () => {
    const path = discPath(disc, { x: 0, z: 5 }, { x: 0.1, z: 0.1 });
    const end = path.at(-1) as { x: number; z: number };
    expect(canStand(disc, end, 1e-6)).toBe(true);
  });
});
