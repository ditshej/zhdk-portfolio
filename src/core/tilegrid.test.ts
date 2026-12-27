import { describe, expect, it } from 'vitest';
import {
  VIEW_COLS,
  VIEW_ROWS,
  cameraFocusFor,
  canStandAt,
  findTilePath,
  isFree,
  moveInGrid,
  parseGrid,
  pixelScale,
  tileCenter,
  walkTiles,
} from './tilegrid';

const grid = parseGrid([
  '#######',
  '#..X..#',
  '#..X..#',
  '#.....#',
  '#..X..#',
  '###D###',
]);

describe('tile grid', () => {
  it('parses kinds and treats the outside as wall', () => {
    expect(isFree(grid, 1, 1)).toBe(true);
    expect(isFree(grid, 3, 1)).toBe(false);
    expect(isFree(grid, 3, 5)).toBe(true);
    expect(isFree(grid, -1, 0)).toBe(false);
    expect(isFree(grid, 99, 99)).toBe(false);
    expect(() => parseGrid(['..', '.'])).toThrow();
    expect(() => parseGrid(['?'])).toThrow();
  });

  it('path goes around obstacles and never through walls', () => {
    const path = findTilePath(grid, { c: 1, r: 1 }, { c: 5, r: 1 });
    expect(path.at(-1)).toEqual({ c: 5, r: 1 });
    expect(path.every((t) => isFree(grid, t.c, t.r))).toBe(true);
    // Straight would be 4 steps; the obstacle forces a detour through row 3.
    expect(path.length).toBeGreaterThan(4);
    // Consecutive tiles are neighbours.
    let prev = { c: 1, r: 1 };
    for (const t of path) {
      expect(Math.abs(t.c - prev.c) + Math.abs(t.r - prev.r)).toBe(1);
      prev = t;
    }
  });

  it('a blocked target gives the nearest free tile', () => {
    const path = findTilePath(grid, { c: 1, r: 1 }, { c: 3, r: 1 });
    const end = path.at(-1);
    expect(end).toBeDefined();
    expect(isFree(grid, end?.c ?? 0, end?.r ?? 0)).toBe(true);
    expect(Math.hypot((end?.c ?? 0) - 3, (end?.r ?? 0) - 1)).toBeCloseTo(1);
  });

  it('a target inside a wall gives the nearest free tile', () => {
    const path = findTilePath(grid, { c: 1, r: 1 }, { c: 0, r: 0 });
    expect(path.at(-1) ?? { c: 1, r: 1 }).toEqual({ c: 1, r: 1 });
  });

  it('an enclosed target gives the nearest reachable tile', () => {
    const closed = parseGrid(['.....', '.###.', '.#.#.', '.###.', '.....']);
    const path = findTilePath(closed, { c: 0, r: 0 }, { c: 2, r: 2 });
    const end = path.at(-1);
    expect(end).toBeDefined();
    expect(Math.hypot((end?.c ?? 0) - 2, (end?.r ?? 0) - 2)).toBeLessThan(2.3);
  });

  it('is empty when already at the target', () => {
    expect(findTilePath(grid, { c: 1, r: 1 }, { c: 1, r: 1 })).toEqual([]);
  });

  it('walkTiles starts at the middle of the own tile', () => {
    const pts = walkTiles(grid, { x: 1.2, z: 1.3 }, { x: 5.5, z: 1.5 });
    expect(pts[0]).toEqual(tileCenter({ c: 1, r: 1 }));
    expect(pts.at(-1)).toEqual(tileCenter({ c: 5, r: 1 }));
  });

  it('the walker stands only clear of walls and obstacles', () => {
    expect(canStandAt(grid, { x: 1.5, z: 1.5 })).toBe(true);
    expect(canStandAt(grid, { x: 1.2, z: 1.5 })).toBe(false);
    expect(canStandAt(grid, { x: 2.9, z: 1.5 })).toBe(false);
  });

  it('moves and slides along an obstacle', () => {
    const from = { x: 2.69, z: 1.5 };
    const next = moveInGrid(grid, from, { x: 2.75, z: 1.7 });
    expect(next.x).toBe(from.x);
    expect(next.z).toBeCloseTo(1.7);
    expect(moveInGrid(grid, from, { x: 2.75, z: 1.5 })).toEqual(from);
  });
});

describe('camera', () => {
  const big = { cols: 16, rows: 14 };

  it('the 10×9 view stays inside the room for every walker position', () => {
    for (let x = -1; x <= 17; x += 0.37) {
      for (let z = -1; z <= 15; z += 0.41) {
        const f = cameraFocusFor(big, { x, z });
        expect(f.x - VIEW_COLS / 2).toBeGreaterThanOrEqual(0);
        expect(f.x + VIEW_COLS / 2).toBeLessThanOrEqual(big.cols);
        expect(f.z - VIEW_ROWS / 2).toBeGreaterThanOrEqual(0);
        expect(f.z + VIEW_ROWS / 2).toBeLessThanOrEqual(big.rows);
      }
    }
  });

  it('follows the walker in the middle of the room', () => {
    expect(cameraFocusFor(big, { x: 8, z: 7 })).toEqual({ x: 8, z: 7 });
  });

  it('is rounded to whole game pixels', () => {
    const f = cameraFocusFor(big, { x: 8.0301, z: 7.0201 });
    expect(f.x * 16).toBeCloseTo(Math.round(f.x * 16));
    expect(f.z * 16).toBeCloseTo(Math.round(f.z * 16));
  });

  it('centres a room smaller than the view', () => {
    expect(cameraFocusFor({ cols: 8, rows: 6 }, { x: 1, z: 1 })).toEqual({
      x: 4,
      z: 3,
    });
  });
});

describe('pixelScale', () => {
  it('is a whole number and at least 1', () => {
    expect(pixelScale(1280, 720)).toBe(5);
    expect(pixelScale(360, 560)).toBe(2);
    expect(pixelScale(100, 100)).toBe(1);
  });
});
