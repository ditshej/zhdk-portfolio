import { describe, expect, it } from 'vitest';
import {
  BED_RADIUS,
  ENTRANCE_ANGLE,
  PATH_WIDTH,
  constrain,
  doorNear,
  housesOverlap,
  layoutGarden,
  scatterBed,
  scatterFlowers,
  createRng,
  type HouseInput,
} from './garden';

function at<T>(list: readonly T[], i: number): T {
  const item = list[i];
  if (item === undefined) throw new Error(`No item at ${i}`);
  return item;
}

const houses = (n: number): HouseInput[] =>
  Array.from({ length: n }, (_, i) => ({ titleKey: `house.${i + 1}` }));

describe.each([1, 5, 8, 12])('layout for %i houses', (n) => {
  const layout = layoutGarden(houses(n));

  it('has N+1 paths with equal angles', () => {
    expect(layout.paths).toHaveLength(n + 1);
    const step = (2 * Math.PI) / (n + 1);
    for (let i = 1; i < layout.paths.length; i++) {
      const diff =
        (at(layout.paths, i).angle - at(layout.paths, i - 1).angle) %
        (2 * Math.PI);
      expect(diff).toBeCloseTo(step);
    }
    expect(layout.meadows).toHaveLength(n + 1);
  });

  it('keeps all houses apart', () => {
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        expect(housesOverlap(at(layout.houses, i), at(layout.houses, j))).toBe(
          false,
        );
  });

  it('turns every door to the middle', () => {
    for (const h of layout.houses) {
      const toMiddle = { x: -h.door.x, z: -h.door.z };
      const out = { x: h.door.x - h.x, z: h.door.z - h.z };
      // The door sits on the inner wall: its offset from the house points to the middle.
      expect(out.x * toMiddle.z - out.z * toMiddle.x).toBeCloseTo(0);
      expect(out.x * toMiddle.x + out.z * toMiddle.z).toBeGreaterThan(0);
      expect(Math.hypot(h.approach.x, h.approach.z)).toBeLessThan(
        Math.hypot(h.door.x, h.door.z),
      );
    }
  });

  it('puts the entrance at the front, towards the camera', () => {
    const { gate, start } = layout.entrance;
    expect(layout.entrance.angle).toBeCloseTo(ENTRANCE_ANGLE);
    expect(gate.x).toBeGreaterThan(0);
    expect(gate.z).toBeGreaterThan(0);
    expect(gate.x).toBeCloseTo(gate.z);
    expect(Math.hypot(start.x, start.z)).toBeLessThan(
      Math.hypot(gate.x, gate.z),
    );
  });

  it('leaves a gap in the hedge at the entrance only', () => {
    const near = layout.hedge.filter(
      (p) =>
        Math.hypot(p.x - layout.entrance.gate.x, p.z - layout.entrance.gate.z) <
        PATH_WIDTH / 2,
    );
    expect(near).toHaveLength(0);
    expect(layout.hedge.length).toBeGreaterThan(10);
  });
});

describe('configuration', () => {
  it('5 houses give 6 paths, one more entry gives 7', () => {
    expect(layoutGarden(houses(5)).paths).toHaveLength(6);
    expect(layoutGarden(houses(6)).paths).toHaveLength(7);
  });
  it('grows the garden with the number of houses', () => {
    expect(layoutGarden(houses(12)).hedgeRadius).toBeGreaterThan(
      layoutGarden(houses(5)).hedgeRadius,
    );
  });
  it('keeps the optional target room', () => {
    const l = layoutGarden([{ titleKey: 'a', targetRoom: 'room-a' }]);
    expect(at(l.houses, 0).targetRoom).toBe('room-a');
  });
  it('works without any house', () => {
    expect(layoutGarden([]).paths).toHaveLength(1);
  });
});

describe('walking', () => {
  const layout = layoutGarden(houses(5));
  it('keeps the walker out of the bed, the houses and the hedge', () => {
    const inBed = constrain(layout, { x: 0.1, z: 0 });
    expect(Math.hypot(inBed.x, inBed.z)).toBeGreaterThanOrEqual(BED_RADIUS);
    const h = at(layout.houses, 0);
    const inHouse = constrain(layout, { x: h.x, z: h.z });
    expect(Math.hypot(inHouse.x - h.x, inHouse.z - h.z)).toBeGreaterThan(1.4);
    const far = constrain(layout, { x: 100, z: 100 });
    expect(Math.hypot(far.x, far.z)).toBeLessThan(layout.hedgeRadius);
  });
  it('lets the walker stand at the door', () => {
    const h = at(layout.houses, 2);
    const p = constrain(layout, h.approach);
    expect(p.x).toBeCloseTo(h.approach.x);
    expect(p.z).toBeCloseTo(h.approach.z);
  });
  it('finds the door in reach and nothing elsewhere', () => {
    const h = at(layout.houses, 3);
    expect(doorNear(layout, h.approach)?.index).toBe(3);
    expect(doorNear(layout, layout.entrance.start)).toBeNull();
  });
});

describe('walking at corners and doors', () => {
  for (const n of [5, 8]) {
    const layout = layoutGarden(houses(n));
    const max = layout.hedgeRadius - 0.5;
    it(`keeps the walker inside the hedge at every house corner (N=${n})`, () => {
      for (const h of layout.houses) {
        for (let gx = -4; gx <= 4; gx += 0.25) {
          for (let gz = -4; gz <= 4; gz += 0.25) {
            const p = constrain(layout, { x: h.x + gx, z: h.z + gz });
            const r = Math.hypot(p.x, p.z);
            expect(r).toBeLessThanOrEqual(max + 1e-6);
            expect(r).toBeGreaterThanOrEqual(BED_RADIUS + 0.35 - 1e-6);
          }
        }
      }
    });
    it(`shows no door hint on the ring path (N=${n})`, () => {
      for (const path of layout.paths) {
        for (let a = -0.5; a <= 0.5; a += 0.05) {
          const ang = path.angle + a;
          const p = { x: Math.cos(ang) * 3.2, z: Math.sin(ang) * 3.2 };
          expect(doorNear(layout, p)).toBeNull();
        }
      }
    });
  }
  it('pushes the exact middle out of the bed', () => {
    const layout = layoutGarden(houses(5));
    const p = constrain(layout, { x: 0, z: 0 });
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(
      BED_RADIUS + 0.35 - 1e-9,
    );
  });
});

describe('flowers', () => {
  const layout = layoutGarden(houses(5));
  it('are the same for the same seed', () => {
    expect(scatterFlowers(layout, 7, 50, 4)).toEqual(
      scatterFlowers(layout, 7, 50, 4),
    );
    expect(createRng(1)()).toBe(createRng(1)());
  });
  it('stay off the paths and out of the houses', () => {
    const flowers = scatterFlowers(layout, 7, 150, 4);
    expect(flowers.length).toBeGreaterThan(100);
    for (const f of flowers) {
      expect(f.species).toBeLessThan(4);
      for (const h of layout.houses)
        expect(Math.hypot(f.x - h.x, f.z - h.z)).toBeGreaterThan(1.5);
    }
  });
  it('fill the bed', () => {
    for (const f of scatterBed(3, 20, 4)) {
      expect(Math.hypot(f.x, f.z)).toBeLessThan(BED_RADIUS);
    }
  });
});
