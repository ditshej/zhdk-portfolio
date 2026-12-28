import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { canStand, layoutPark } from './garden';
import { lanternSpots, mirrorLayout, mirrorPoint, mirrorYaw } from './mirror';

const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
const mirrored = mirrorLayout(layout);

describe('mirrorPoint', () => {
  it('swaps x and z, which is left/right for the isometric camera', () => {
    expect(mirrorPoint({ x: 3, z: -5 })).toEqual({ x: -5, z: 3 });
  });

  it('keeps points on the mirror plane and is its own inverse', () => {
    expect(mirrorPoint({ x: 2, z: 2 })).toEqual({ x: 2, z: 2 });
    const p = { x: 1.5, z: -7 };
    expect(mirrorPoint(mirrorPoint(p))).toEqual(p);
  });

  it('turns a yaw into its mirror image', () => {
    // Facing +z (yaw 0) becomes facing +x (yaw 90 degrees).
    expect(mirrorYaw(0)).toBeCloseTo(Math.PI / 2);
    expect(mirrorYaw(mirrorYaw(0.7))).toBeCloseTo(0.7);
  });
});

describe('mirrorLayout', () => {
  it('mirrors the pond, hills, benches and the main path', () => {
    expect(mirrored.plan.pond).toEqual({
      ...PARK.pond,
      x: PARK.pond.z,
      z: PARK.pond.x,
    });
    expect(mirrored.plan.hills[0]).toMatchObject({
      x: PARK.hills[0]?.z,
      z: PARK.hills[0]?.x,
    });
    expect(mirrored.plan.benches[0]?.at).toEqual(
      mirrorPoint(PARK.benches[0]?.at ?? { x: 0, z: 0 }),
    );
    expect(mirrored.mainPath).toEqual(layout.mainPath.map(mirrorPoint));
    expect(mirrored.branches[2]).toEqual(layout.branches[2]?.map(mirrorPoint));
  });

  it('mirrors every house with its door and keeps the distances', () => {
    expect(mirrored.houses).toHaveLength(layout.houses.length);
    layout.houses.forEach((h, i) => {
      const m = mirrored.houses[i];
      expect(m).toMatchObject({ x: h.z, z: h.x, index: h.index });
      expect(m?.door.x).toBeCloseTo(h.door.z);
      expect(m?.door.z).toBeCloseTo(h.door.x);
      // The door still faces the main path: its distance to the anchor is unchanged.
      const d = (a: { x: number; z: number }, b: { x: number; z: number }) =>
        Math.hypot(a.x - b.x, a.z - b.z);
      expect(d(m?.door ?? h.door, m?.anchor ?? h.anchor)).toBeCloseTo(
        d(h.door, h.anchor),
      );
    });
  });

  it('closes every door: no house keeps a target room', () => {
    expect(layout.houses.some((h) => h.targetRoom)).toBe(true);
    expect(mirrored.houses.every((h) => h.targetRoom === undefined)).toBe(true);
  });

  it('mirrors trees, bushes and flowers, and the mirror of the mirror is the park', () => {
    expect(mirrored.trees).toHaveLength(layout.trees.length);
    expect(mirrored.trees[0]).toMatchObject({
      x: layout.trees[0]?.z,
      z: layout.trees[0]?.x,
      round: layout.trees[0]?.round,
    });
    const back = mirrorLayout(mirrored);
    expect(back.trees).toEqual(layout.trees);
    expect(back.flowers).toEqual(layout.flowers);
    expect(back.bushes).toEqual(layout.bushes);
    expect(back.plan.pond).toEqual(layout.plan.pond);
  });

  it('keeps the gate on the mirror plane', () => {
    expect(mirrored.gate.at.x).toBeCloseTo(layout.gate.at.x);
    expect(mirrored.gate.at.z).toBeCloseTo(layout.gate.at.z);
  });

  it('is a park as walkable as the original', () => {
    for (const h of mirrored.houses)
      expect(canStand(mirrored, h.approach)).toBe(true);
    expect(canStand(mirrored, mirrored.start)).toBe(true);
  });
});

describe('lanternSpots', () => {
  it('puts lanterns along the paths, never inside a tree or a house', () => {
    const spots = lanternSpots(mirrored);
    expect(spots.length).toBeGreaterThanOrEqual(8);
    for (const p of spots) expect(canStand(mirrored, p, 0.2)).toBe(true);
  });

  it('gives the same lanterns for the same park', () => {
    expect(lanternSpots(mirrored)).toEqual(lanternSpots(mirrored));
  });
});
