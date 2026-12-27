import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import {
  BRANCH_PATH_WIDTH,
  FLOWER_RADIUS,
  MAIN_PATH_WIDTH,
  canStand,
  groundHeight,
  groundHeightAround,
  HILL_HEIGHT_RATIO,
  createRng,
  doorNear,
  housesOverlap,
  inHouse,
  layoutPark,
  moveWalker,
  polylineDist,
  routeToHouse,
  segDist,
  smooth,
  type HouseInput,
  type ParkLayout,
} from './garden';

function at<T>(list: readonly T[], i: number): T {
  const item = list[i];
  if (item === undefined) throw new Error(`No item at ${i}`);
  return item;
}

const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** A 6th house (test data), placed on the free side of the main path. */
const SIXTH: HouseInput = {
  titleKey: 'house.test6',
  spot: { anchor: 10, angle: 20, distance: 6 },
};

describe('flowers', () => {
  it('are the same for the same seed', () => {
    expect(layoutPark(PARK, HOUSES, FLOWER_SEED).flowers).toEqual(
      layout.flowers,
    );
    expect(createRng(1)()).toBe(createRng(1)());
  });

  it('exist in good numbers and use every species', () => {
    expect(layout.flowers.length).toBeGreaterThan(150);
    for (let s = 0; s < 4; s++) {
      expect(layout.flowers.some((f) => f.species === s)).toBe(true);
    }
  });

  it('never overlap: distance is at least the sum of both radii', () => {
    const fs = layout.flowers;
    for (let i = 0; i < fs.length; i++) {
      for (let j = i + 1; j < fs.length; j++) {
        const a = at(fs, i);
        const b = at(fs, j);
        expect(dist(a, b)).toBeGreaterThanOrEqual(
          FLOWER_RADIUS * (a.scale + b.scale),
        );
      }
    }
  });

  it('never lie on a path, the pond, a hill, a house or a tree', () => {
    for (const f of layout.flowers) {
      const r = FLOWER_RADIUS * f.scale;
      expect(polylineDist(f, layout.mainPath)).toBeGreaterThanOrEqual(
        MAIN_PATH_WIDTH / 2 + r,
      );
      for (const b of layout.branches) {
        expect(polylineDist(f, b)).toBeGreaterThanOrEqual(
          BRANCH_PATH_WIDTH / 2 + r,
        );
      }
      expect(dist(f, PARK.pond)).toBeGreaterThanOrEqual(PARK.pond.r + r);
      for (const h of PARK.hills) {
        expect(dist(f, h)).toBeGreaterThanOrEqual(h.r + r);
      }
      for (const h of layout.houses) expect(inHouse(h, f, r)).toBe(false);
      for (const t of layout.trees) {
        expect(dist(f, t)).toBeGreaterThanOrEqual(t.r + r);
      }
      expect(Math.hypot(f.x, f.z)).toBeLessThan(PARK.radius);
    }
  });
});

describe('park layout', () => {
  it('has one house per entry with a branch path and a door', () => {
    expect(layout.houses).toHaveLength(HOUSES.length);
    expect(layout.branches).toHaveLength(HOUSES.length);
    layout.houses.forEach((h, i) => {
      expect(h.index).toBe(i);
      expect(h.titleKey).toBe(at(HOUSES, i).titleKey);
      const branch = at(layout.branches, i);
      expect(dist(at(branch, 0), h.anchor)).toBeCloseTo(0);
      expect(dist(at(branch, branch.length - 1), h.door)).toBeCloseTo(0);
    });
  });

  it('keeps houses apart and out of pond and hills', () => {
    for (const l of [layout, layoutPark(PARK, [...HOUSES, SIXTH], 1)]) {
      for (const a of l.houses) {
        for (const b of l.houses) {
          if (a.index < b.index) expect(housesOverlap(a, b)).toBe(false);
        }
        const mid = { x: a.x, z: a.z };
        expect(dist(mid, PARK.pond)).toBeGreaterThan(PARK.pond.r + 2);
        for (const h of PARK.hills) expect(dist(mid, h)).toBeGreaterThan(h.r);
        expect(Math.hypot(a.x, a.z)).toBeLessThan(PARK.radius - 2);
      }
    }
  });

  it('turns every door towards its branch path', () => {
    for (const h of layout.houses) {
      expect(dist(h.door, h.anchor)).toBeLessThan(dist(h, h.anchor));
      expect(dist(h.approach, h.anchor)).toBeLessThan(dist(h.door, h.anchor));
    }
  });

  it('puts the glass door at the front and the start just behind it', () => {
    const { gate } = layout;
    expect(gate.at.x).toBeGreaterThan(0);
    expect(gate.at.x).toBeCloseTo(gate.at.z);
    expect(dist(layout.start, gate.at)).toBeCloseTo(1.6);
    expect(canStand(layout, layout.start)).toBe(true);
  });

  it('leaves a gap in the ring of bushes at the glass door only', () => {
    expect(layout.bushes.length).toBeGreaterThan(50);
    for (const b of layout.bushes) {
      expect(dist(b, layout.gate.at)).toBeGreaterThan(1.5);
    }
  });

  it('keeps trees off paths and houses', () => {
    expect(layout.trees.length).toBeGreaterThan(10);
    for (const t of layout.trees) {
      expect(polylineDist(t, layout.mainPath)).toBeGreaterThan(
        MAIN_PATH_WIDTH / 2,
      );
      for (const h of layout.houses) expect(inHouse(h, t)).toBe(false);
    }
  });
});

describe('configuration', () => {
  it('a 6th entry gives a 6th house with path and door, no other change', () => {
    const l = layoutPark(PARK, [...HOUSES, SIXTH], FLOWER_SEED);
    expect(l.houses).toHaveLength(6);
    expect(l.branches).toHaveLength(6);
    const h = at(l.houses, 5);
    expect(h.titleKey).toBe('house.test6');
    expect(doorNear(l, h.approach)?.index).toBe(5);
    expect(canStand(l, h.approach)).toBe(true);
    for (const other of l.houses.slice(0, 5)) {
      expect(housesOverlap(h, other)).toBe(false);
    }
  });
  it('keeps the optional target room', () => {
    const l = layoutPark(
      PARK,
      [{ titleKey: 'a', targetRoom: 'room-a', spot: SIXTH.spot }],
      1,
    );
    expect(at(l.houses, 0).targetRoom).toBe('room-a');
  });
  it('works without any house', () => {
    const l = layoutPark(PARK, [], 1);
    expect(l.houses).toHaveLength(0);
    expect(l.mainPath.length).toBeGreaterThan(10);
  });
  it('limits an anchor outside the path to the path', () => {
    const l = layoutPark(
      PARK,
      [{ titleKey: 'a', spot: { anchor: 99, angle: 0, distance: 5 } }],
      1,
    );
    expect(at(l.houses, 0).anchorStep).toBe(
      PARK.path.length * 6, // last control point
    );
    const first = layoutPark(
      PARK,
      [{ titleKey: 'a', spot: { anchor: -3, angle: 0, distance: 5 } }],
      1,
    );
    expect(at(first.houses, 0).anchorStep).toBe(6);
  });
});

describe('walking', () => {
  it('keeps the walker out of houses, the pond, trees and the bush ring', () => {
    const h = at(layout.houses, 0);
    expect(canStand(layout, { x: h.x, z: h.z })).toBe(false);
    expect(canStand(layout, PARK.pond)).toBe(false);
    expect(canStand(layout, at(layout.trees, 0))).toBe(false);
    expect(canStand(layout, { x: 100, z: 100 })).toBe(false);
  });
  it('lets the walker stand in front of every door', () => {
    for (const h of layout.houses)
      expect(canStand(layout, h.approach)).toBe(true);
  });
  it('moves freely, slides along an obstacle and stays when boxed in', () => {
    const from = layout.start;
    const free = { x: from.x - 0.1, z: from.z - 0.1 };
    expect(moveWalker(layout, from, free)).toEqual(free);
    const out = { x: 100, z: from.z };
    expect(moveWalker(layout, from, out)).toEqual(from);
    const blocked = at(layout.houses, 0);
    const near = {
      x: blocked.approach.x,
      z: blocked.approach.z,
    };
    const into = { x: blocked.x, z: blocked.z };
    const slid = moveWalker(layout, near, into);
    expect(canStand(layout, slid)).toBe(true);
  });
  it('finds the door in reach and nothing elsewhere', () => {
    const h = at(layout.houses, 3);
    expect(doorNear(layout, h.approach)?.index).toBe(3);
    expect(doorNear(layout, layout.start)).toBeNull();
  });
});

describe('routes', () => {
  const walkable = (l: ParkLayout) =>
    l.houses.every((h) =>
      routeToHouse(l, h.index).every((p) => canStand(l, p)),
    );
  it('lead from the start to every door over free ground', () => {
    expect(walkable(layout)).toBe(true);
    for (const h of layout.houses) {
      const route = routeToHouse(layout, h.index);
      expect(dist(at(route, 0), layout.start)).toBeCloseTo(0);
      expect(dist(at(route, route.length - 1), h.approach)).toBeCloseTo(0);
    }
  });
  it('are empty for an unknown house', () => {
    expect(routeToHouse(layout, 99)).toEqual([]);
  });
});

describe('geometry helpers', () => {
  it('smooths through the control points', () => {
    const pts = [
      { x: 0, z: 0 },
      { x: 5, z: 0 },
      { x: 5, z: 5 },
    ];
    const s = smooth(pts, 4);
    expect(s).toHaveLength(9);
    expect(at(s, 4)).toEqual(pts[1]);
    expect(at(s, 8)).toEqual(pts[2]);
  });
  it('measures distances to segments and lines', () => {
    const a = { x: 0, z: 0 };
    const b = { x: 4, z: 0 };
    expect(segDist({ x: 2, z: 3 }, a, b)).toBeCloseTo(3);
    expect(segDist({ x: 7, z: 0 }, a, b)).toBeCloseTo(3);
    expect(segDist({ x: 1, z: 1 }, a, a)).toBeCloseTo(Math.SQRT2);
    expect(polylineDist({ x: 2, z: 3 }, [a, b])).toBeCloseTo(3);
    expect(polylineDist({ x: 2, z: 3 }, [])).toBe(Infinity);
  });
});

describe('ground height', () => {
  const hill = at(PARK.hills, 0);
  it('is the dome height in the middle, 0 at the rim and outside', () => {
    expect(groundHeight(layout, hill)).toBeCloseTo(hill.r * HILL_HEIGHT_RATIO);
    expect(groundHeight(layout, { x: hill.x + hill.r, z: hill.z })).toBe(0);
    expect(groundHeight(layout, { x: hill.x + hill.r + 1, z: hill.z })).toBe(0);
    expect(groundHeight(layout, layout.start)).toBe(0);
  });
  it('rises without a jump from the rim to the middle', () => {
    let last = 0;
    for (let d = hill.r; d >= 0; d -= 0.05) {
      const y = groundHeight(layout, { x: hill.x + d, z: hill.z });
      expect(y).toBeGreaterThanOrEqual(last);
      last = y;
    }
  });
  it('lets the walker stand on a hill; the disc height covers the rim', () => {
    expect(canStand(layout, hill)).toBe(true);
    const p = { x: hill.x + hill.r + 0.2, z: hill.z };
    expect(groundHeightAround(layout, p, 0.35)).toBeGreaterThan(0);
    expect(groundHeightAround(layout, p, 0.35)).toBeGreaterThanOrEqual(
      groundHeight(layout, p),
    );
  });
});
