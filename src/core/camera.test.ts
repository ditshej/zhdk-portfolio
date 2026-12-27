import { describe, expect, it } from 'vitest';
import type { Point } from './actions';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { layoutPark } from './garden';
import {
  CameraRig,
  KEEP_BLEND_TIME,
  EDGE_SLACK,
  HOUSE_HEIGHT,
  clampFocus,
  houseCorners,
  keepInView,
  parkOverhang,
  viewSize,
  type View,
} from './camera';

const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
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

describe.each(views)('CameraRig on %s', (_name, view) => {
  const house = layout.houses[4];
  if (!house) throw new Error('no house 5');
  const corners = houseCorners(house);
  const door = house.door;
  const DT = 1 / 60;
  const MAX_STEP = 0.15; // world units per frame; a ghost walks 0.07

  /** Walks the ghost along the branch to the door and back, like the room does. */
  function walk(blendTime: number): number {
    const rig = new CameraRig(view, blendTime);
    rig.setBounds(RADIUS);
    const branch = [...(layout.branches[4] ?? [])].reverse();
    const route = [...branch.slice(0, 0), ...(layout.branches[4] ?? [])];
    const path = [...route, ...[...route].reverse()];
    rig.wanted = path[0] as Point;
    rig.snap();
    rig.maxStep = 0;
    let pos = path[0] as Point;
    let kept = false;
    for (const wp of path) {
      for (let i = 0; i < 2000; i++) {
        const d = Math.hypot(wp.x - pos.x, wp.z - pos.z);
        if (d < 0.05) break;
        const f = Math.min(1, (4 * DT) / d);
        pos = { x: pos.x + (wp.x - pos.x) * f, z: pos.z + (wp.z - pos.z) * f };
        const near = Math.hypot(pos.x - door.x, pos.z - door.z) < 4;
        if (near !== kept) {
          kept = near;
          rig.setKeep(near ? corners : null);
        }
        rig.wanted = pos;
        rig.step(DT);
      }
    }
    return rig.maxStep;
  }

  it('moves smoothly when the keep switches on and off', () => {
    expect(walk(KEEP_BLEND_TIME)).toBeLessThan(MAX_STEP);
  });

  it('the blend makes the camera calmer than a jump would (guards the test)', () => {
    expect(walk(KEEP_BLEND_TIME)).toBeLessThan(walk(1e-6) / 2);
  });

  it('would jump past the limit without a blend on a tall screen', () => {
    if (view.height < 20) return;
    expect(walk(1e-6)).toBeGreaterThan(MAX_STEP);
  });

  it('ends with the house fully in view', () => {
    const rig = new CameraRig(view);
    rig.setBounds(RADIUS);
    rig.wanted = house.door;
    rig.setKeep(corners);
    for (let i = 0; i < 600; i++) rig.step(DT);
    const goal = clampFocus(house.door, house.door, view, RADIUS, corners);
    expect(Math.hypot(rig.focus.x - goal.x, rig.focus.z - goal.z)).toBeLessThan(
      0.01,
    );
  });

  it('lets go of the keep after blending out', () => {
    const rig = new CameraRig(view);
    rig.setBounds(RADIUS);
    rig.wanted = house.door;
    rig.setKeep(corners);
    for (let i = 0; i < 300; i++) rig.step(DT);
    rig.setKeep(null);
    for (let i = 0; i < 600; i++) rig.step(DT);
    const plain = clampFocus(house.door, house.door, view, RADIUS);
    expect(
      Math.hypot(rig.focus.x - plain.x, rig.focus.z - plain.z),
    ).toBeLessThan(0.01);
  });
});
