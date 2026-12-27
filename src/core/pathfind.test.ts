import { describe, expect, it } from 'vitest';
import type { Point } from './actions';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { canStand, layoutPark, walkPath } from './garden';
import { findPath, lineClear } from './pathfind';

// A wall at x = 0 from z = -6 to z = 6, thickness 1.
const wall = (p: Point) => !(Math.abs(p.x) < 0.5 && Math.abs(p.z) < 6);
const opts = { radius: 12 };

describe('findPath', () => {
  it('goes straight when the way is free', () => {
    expect(findPath(wall, { x: -5, z: 8 }, { x: 5, z: 8 }, opts)).toEqual([
      { x: 5, z: 8 },
    ]);
  });

  it('walks around an obstacle and ends at the target', () => {
    const from = { x: -5, z: 0 };
    const to = { x: 5, z: 0 };
    const path = findPath(wall, from, to, opts);
    expect(path.length).toBeGreaterThan(1);
    expect(path[path.length - 1]).toEqual(to);
    let prev = from;
    for (const p of path) {
      expect(lineClear(wall, prev, p)).toBe(true);
      prev = p;
    }
  });

  it('walks to the nearest reachable point when the target is inside an obstacle', () => {
    const path = findPath(wall, { x: -5, z: 0 }, { x: 0, z: 0 }, opts);
    const end = path[path.length - 1] as Point;
    expect(wall(end)).toBe(true);
    // The wall is 1 thick: the nearest standable points are 0.5 away.
    expect(Math.hypot(end.x, end.z)).toBeLessThan(1.1);
  });

  it('walks to the nearest reachable point when the target is walled in', () => {
    const box = (p: Point) => {
      const inner = Math.abs(p.x - 8) < 2 && Math.abs(p.z) < 2;
      const rim = Math.abs(p.x - 8) < 3 && Math.abs(p.z) < 3;
      return !(rim && !inner);
    };
    const path = findPath(box, { x: -5, z: 0 }, { x: 8, z: 0 }, opts);
    const end = path[path.length - 1] as Point;
    expect(box(end)).toBe(true);
    expect(end.x).toBeLessThan(5.5);
    expect(end.x).toBeGreaterThan(4);
  });
});

describe('findPath in the park', () => {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  const standable = (p: Point) => canStand(layout, p);
  const radius = layout.plan.radius;

  it('reaches a point behind every tree', () => {
    for (const t of layout.trees) {
      const to = { x: t.x - 1.3, z: t.z - 1.3 };
      if (!standable(to)) continue;
      const path = findPath(standable, layout.start, to, { radius });
      const end = path[path.length - 1] as Point;
      expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(0.45);
      let prev = layout.start;
      for (const p of path) {
        expect(lineClear(standable, prev, p)).toBe(true);
        prev = p;
      }
    }
  });
});

describe('walkPath', () => {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  it('walks around a tree to the spot behind it, never through it', () => {
    const t = layout.trees[0];
    if (!t) throw new Error('no tree');
    const dir = Math.hypot(t.x - layout.start.x, t.z - layout.start.z);
    const ux = (t.x - layout.start.x) / dir;
    const uz = (t.z - layout.start.z) / dir;
    const to = { x: t.x + ux * 2, z: t.z + uz * 2 };
    if (!canStand(layout, to)) return;
    const path = walkPath(layout, layout.start, to);
    expect(path[path.length - 1]).toEqual(to);
    let prev = layout.start;
    for (const p of path) {
      expect(lineClear((q) => canStand(layout, q), prev, p)).toBe(true);
      prev = p;
    }
  });
  it('ends at the nearest reachable point for a target inside a house', () => {
    const h = layout.houses[0];
    if (!h) throw new Error('no house');
    const path = walkPath(layout, layout.start, { x: h.x, z: h.z });
    const end = path[path.length - 1] as Point;
    expect(canStand(layout, end)).toBe(true);
    expect(Math.hypot(end.x - h.x, end.z - h.z)).toBeLessThan(4);
  });
});

describe('walkPath worst case (unreachable targets)', () => {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  const r = layout.plan.radius;
  const from = { x: 1, z: 1 };
  // Expected points recorded with the former linear open-list search.
  it('target outside the park: same path as before', () => {
    const path = walkPath(layout, from, { x: r + 5, z: 0 });
    expect(path).toEqual([
      { x: 7.2, z: 1.6 },
      { x: 9.200000000000001, z: 0.4 },
      { x: 16.400000000000002, z: -1.2000000000000002 },
      { x: 19.6, z: 0 },
    ]);
  });
  it('target outside on the other side: same path as before', () => {
    const path = walkPath(layout, from, { x: -r - 3, z: 4 });
    expect(path).toEqual([
      { x: -16.8, z: 0.8 },
      { x: -19.6, z: 2.8000000000000003 },
    ]);
  });
});
