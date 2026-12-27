import { describe, expect, it } from 'vitest';
import type { Point } from './actions';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { layoutPark } from './garden';
import {
  EDGE_SLACK,
  HOUSE_HEIGHT,
  clampFocus,
  houseCorners,
  keepInView,
  parkOverhang,
  viewSize,
  type View,
} from './camera';

const RADIUS = 21.9;
const views: [string, View][] = [
  ['desktop 1280x800', viewSize(1280 / 800)],
  ['phone 390x844', viewSize(390 / 844)],
];

describe('viewSize', () => {
  it('keeps landscape at 14 units high and caps portrait', () => {
    expect(viewSize(1.6).height).toBe(14);
    expect(viewSize(1.6).width).toBeCloseTo(22.4);
    const p = viewSize(390 / 844);
    expect(p.height).toBe(20);
    expect(p.width / p.height).toBeCloseTo(390 / 844);
  });
});

describe.each(views)('clampFocus on %s', (_name, view) => {
  const ring = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const r = 19.8; // the ghost can walk up to just inside the bush ring
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  });
  it('shows at most a narrow edge outside the park and keeps the ghost in view', () => {
    for (const ghost of ring) {
      const f = clampFocus(ghost, ghost, view, RADIUS);
      expect(parkOverhang(f, view, RADIUS)).toBeLessThanOrEqual(
        EDGE_SLACK + 1e-6,
      );
      // Ghost on screen: inside the view rectangle.
      const dx = (ghost.x - f.x - (ghost.z - f.z)) * Math.SQRT1_2;
      const dy =
        ((ghost.x - f.x + (ghost.z - f.z)) * Math.SQRT1_2) / Math.sqrt(3);
      expect(Math.abs(dx)).toBeLessThan(view.width / 2);
      expect(Math.abs(dy)).toBeLessThan(view.height / 2);
    }
  });
  it('follows the ghost unchanged in the middle of the park', () => {
    const f = clampFocus({ x: 1, z: -2 }, { x: 1, z: -2 }, view, RADIUS);
    expect(f.x).toBeCloseTo(1);
    expect(f.z).toBeCloseTo(-2);
  });
  it('is free of overhang at the start in the park centre', () => {
    expect(parkOverhang({ x: 0, z: 0 }, view, RADIUS)).toBe(0);
  });
});

describe('keepInView with the real houses', () => {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  const radius = layout.plan.radius + 1.4;
  const phoneSmall = viewSize(390 / 844);
  const pixel7 = viewSize(412 / 915);
  const all: [string, View][] = [
    ['phone 390x844', phoneSmall],
    ['pixel 7', pixel7],
    ['desktop 1280x800', viewSize(1280 / 800)],
  ];
  const inView = (f: Point, v: View, p: Point, lift = 0) => {
    const dx = (p.x - f.x - (p.z - f.z)) * Math.SQRT1_2;
    const dy =
      ((-(p.x - f.x) - (p.z - f.z)) * Math.SQRT1_2) / Math.sqrt(3) +
      lift * Math.sqrt(2 / 3);
    return Math.abs(dx) <= v.width / 2 && Math.abs(dy) <= v.height / 2;
  };
  for (const [name, view] of all)
    for (const h of layout.houses)
      it(`${name}: house ${h.index + 1} is fully in view with the ghost at its door`, () => {
        const f = clampFocus(
          h.approach,
          h.approach,
          view,
          radius,
          houseCorners(h),
        );
        for (const c of houseCorners(h)) {
          expect(inView(f, view, c)).toBe(true);
          expect(inView(f, view, c, HOUSE_HEIGHT)).toBe(true);
        }
      });
  it('keeps clampFocus unchanged without keep points', () => {
    expect(keepInView({ x: 3, z: 4 }, phoneSmall, [])).toEqual({ x: 3, z: 4 });
  });
});
