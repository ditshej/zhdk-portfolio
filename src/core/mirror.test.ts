import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { canStand, inHouse, layoutPark } from './garden';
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

describe('mirrored houses keep their alignment', () => {
  // Points around the footprint: on the walls, just in and just out of them.
  const around = (h: { x: number; z: number }) => {
    const out: { x: number; z: number }[] = [];
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++)
        out.push({ x: h.x + i * 0.3, z: h.z + j * 0.3 });
    return out;
  };

  it('has the same footprint: inside the house maps to inside the mirrored house', () => {
    layout.houses.forEach((h, i) => {
      const m = mirrored.houses[i];
      if (!m) throw new Error('missing mirrored house');
      for (const p of around(h)) {
        for (const margin of [0, 0.35]) {
          expect(inHouse(m, mirrorPoint(p), margin)).toBe(
            inHouse(h, p, margin),
          );
        }
      }
    });
  });

  it('has the corners and wall midpoints of the footprint mirrored', () => {
    layout.houses.forEach((h, i) => {
      const m = mirrored.houses[i];
      if (!m) throw new Error('missing mirrored house');
      const e = 1e-3;
      // Just inside and just outside each wall (edge points) of the original.
      const { width: w, depth: d } = h;
      for (const [u, v] of [
        [d / 2, 0],
        [-d / 2, 0],
        [0, w / 2],
        [0, -w / 2],
        [d / 2, w / 2],
        [-d / 2, -w / 2],
      ] as const) {
        const c = Math.cos(h.angle);
        const s = Math.sin(h.angle);
        const edge = { x: h.x + u * c - v * s, z: h.z + u * s + v * c };
        const dirU = Math.sign(u) || 0;
        const dirV = Math.sign(v) || 0;
        const inside = {
          x: edge.x - (dirU * c - dirV * s) * e,
          z: edge.z - (dirU * s + dirV * c) * e,
        };
        const outside = {
          x: edge.x + (dirU * c - dirV * s) * e,
          z: edge.z + (dirU * s + dirV * c) * e,
        };
        expect(inHouse(h, inside)).toBe(true);
        expect(inHouse(m, mirrorPoint(inside))).toBe(true);
        expect(inHouse(h, outside)).toBe(false);
        expect(inHouse(m, mirrorPoint(outside))).toBe(false);
      }
    });
  });

  it('turns the door normal into its mirror image', () => {
    layout.houses.forEach((h, i) => {
      const m = mirrored.houses[i];
      if (!m) throw new Error('missing mirrored house');
      // Door normal: from the middle of the house out through the door.
      const normal = { x: h.door.x - h.x, z: h.door.z - h.z };
      const mNormal = { x: m.door.x - m.x, z: m.door.z - m.z };
      expect(mNormal.x).toBeCloseTo(normal.z);
      expect(mNormal.z).toBeCloseTo(normal.x);
      // The rendered house faces -z in its own frame, turned by rotationY.
      const facing = (rotationY: number) => ({
        x: -Math.sin(rotationY),
        z: -Math.cos(rotationY),
      });
      const f = facing(h.rotationY);
      const mf = facing(m.rotationY);
      expect(f.x).toBeCloseTo(normal.x / Math.hypot(normal.x, normal.z));
      expect(mf.x).toBeCloseTo(f.z);
      expect(mf.z).toBeCloseTo(f.x);
      // The spot in front of the door stays in front of it.
      expect(m.approach.x).toBeCloseTo(h.approach.z);
      expect(m.approach.z).toBeCloseTo(h.approach.x);
    });
  });
});
