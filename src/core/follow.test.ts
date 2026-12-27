import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { followRoute, type RouteProgress } from './follow';
import {
  canStand,
  doorNear,
  layoutPark,
  moveWalker,
  polylineDist,
  routeFromTo,
} from './garden';
import type { Point } from './actions';

const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
const STEP = 4 / 60;

function walk(from: Point, route: Point[]): Point {
  let pos = from;
  let progress: RouteProgress = { index: 0 };
  for (let i = 0; i < 6000; i++) {
    const r = followRoute(route, progress, pos, STEP);
    progress = r.progress;
    if (!r.want) return pos;
    pos = moveWalker(layout, pos, r.want);
  }
  throw new Error('route not finished');
}

describe('followRoute', () => {
  it('never moves further than one step and ends exactly on the last waypoint', () => {
    const route = [
      { x: 0, z: 0 },
      { x: 3, z: 0 },
    ];
    let pos = { x: -1, z: 0 };
    let progress: RouteProgress = { index: 0 };
    for (let i = 0; i < 1000; i++) {
      const r = followRoute(route, progress, pos, 0.1);
      progress = r.progress;
      if (!r.want) break;
      expect(Math.hypot(r.want.x - pos.x, r.want.z - pos.z)).toBeLessThan(
        0.1 + 1e-9,
      );
      pos = r.want;
    }
    expect(pos).toEqual({ x: 3, z: 0 });
    expect(progress.index).toBe(2);
  });

  it('does nothing for an empty route', () => {
    expect(followRoute([], { index: 0 }, { x: 0, z: 0 }, 1).want).toBeNull();
  });

  it('walks every house from the start and ends at its door, without getting stuck', () => {
    for (const h of layout.houses) {
      const end = walk(
        layout.start,
        routeFromTo(layout, layout.start, h.index),
      );
      expect(doorNear(layout, end)?.index).toBe(h.index);
    }
  });

  it('walks from any house to any other house', () => {
    for (const a of layout.houses)
      for (const b of layout.houses) {
        const end = walk(a.approach, routeFromTo(layout, a.approach, b.index));
        expect(doorNear(layout, end)?.index).toBe(b.index);
      }
  });

  it('walks from a spot off the path', () => {
    const off = layout.mainPath
      .map((p) => ({ x: p.x + 2, z: p.z - 2 }))
      .find(
        (p) =>
          canStand(layout, p) &&
          polylineDist(p, layout.mainPath) > 1.5 &&
          layout.trees.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > 3),
      );
    if (!off) throw new Error('no spot');
    const end = walk(off, routeFromTo(layout, off, 2));
    expect(doorNear(layout, end)?.index).toBe(2);
  });

  it('has no route for an unknown house', () => {
    expect(routeFromTo(layout, layout.start, 99)).toEqual([]);
  });
});
