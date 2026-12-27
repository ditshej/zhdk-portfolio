import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { followRoute, type RouteProgress } from './follow';
import {
  readableAngle,
  canStand,
  doorNear,
  inHouse,
  layoutPark,
  moveWalker,
  polylineDist,
  routeFromTo,
  MAIN_PATH_WIDTH,
  POST_CLEAR,
} from './garden';
import { hidingSignposts } from './occlusion';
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

describe('signposts', () => {
  it('has a start post with an arm for every house, and one post per branch', () => {
    const [first, ...rest] = layout.signposts;
    expect(first?.arms.map((a) => a.house).sort()).toEqual(
      layout.houses.map((h) => h.index),
    );
    expect(rest.flatMap((p) => p.arms.map((a) => a.house)).sort()).toEqual(
      layout.houses.map((h) => h.index),
    );
  });

  it('orders the arms so that no arm hides one below it', () => {
    for (const post of layout.signposts) {
      const c = post.arms.map((a) => Math.cos(a.angle - Math.PI / 4));
      expect(c).toEqual([...c].sort((a, b) => a - b));
    }
  });

  it('points every arm at its house', () => {
    for (const post of layout.signposts)
      for (const arm of post.arms) {
        const h = layout.houses[arm.house];
        if (!h) throw new Error('no house');
        // Same side of the screen as the house; the screen x axis is x - z.
        const side = Math.sign(h.x - post.at.x - (h.z - post.at.z));
        const armSide = Math.sign(Math.cos(arm.angle) - Math.sin(arm.angle));
        if (Math.abs(h.x - post.at.x - (h.z - post.at.z)) > 0.01)
          expect(armSide).toBe(side);
      }
  });

  it('keeps every arm readable: within 45 degrees of facing the camera', () => {
    for (const post of layout.signposts)
      for (const arm of post.arms) {
        const facing = Math.abs(Math.cos(arm.angle) - Math.sin(arm.angle));
        expect(facing).toBeGreaterThanOrEqual(1 - 1e-9);
      }
  });

  it('limits the angle of readableAngle', () => {
    for (let a = -3.1; a <= 3.1; a += 0.1) {
      const r = readableAngle(Math.cos(a), Math.sin(a));
      expect(Math.abs(Math.cos(r) - Math.sin(r))).toBeGreaterThanOrEqual(
        1 - 1e-9,
      );
    }
    expect(readableAngle(1, -1)).toBeCloseTo(-Math.PI / 4);
    expect(readableAngle(-1, 1)).toBeCloseTo((3 * Math.PI) / 4);
  });

  it('stands beside the path: free of path, houses, trees and flowers', () => {
    for (const post of layout.signposts) {
      expect(polylineDist(post.at, layout.mainPath)).toBeGreaterThan(
        MAIN_PATH_WIDTH / 2 + 0.3,
      );
      expect(layout.houses.some((h) => inHouse(h, post.at, 1))).toBe(false);
      for (const t of layout.trees)
        expect(Math.hypot(t.x - post.at.x, t.z - post.at.z)).toBeGreaterThan(
          POST_CLEAR,
        );
      for (const f of layout.flowers)
        expect(Math.hypot(f.x - post.at.x, f.z - post.at.z)).toBeGreaterThan(
          0.5,
        );
    }
  });

  it('hides a visitor standing behind it, seen from the camera', () => {
    const post = layout.signposts[0];
    if (!post) throw new Error('no post');
    const centers = layout.signposts.map((s) => s.at);
    const behind = { x: post.at.x - 1, z: post.at.z - 1 };
    expect(hidingSignposts(centers, behind)).toContain(0);
    expect(
      hidingSignposts(centers, { x: post.at.x + 6, z: post.at.z + 6 }),
    ).not.toContain(0);
  });
});
