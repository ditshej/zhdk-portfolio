import { Group } from 'three';
import type { Point } from '../../core/actions';
import { protoRoom, type ProtoDef } from '../_proto/engine';
import {
  C,
  bench,
  bush,
  fountain,
  hedgeLine,
  makeHouse,
  nearHouses,
  roundBed,
  roundTree,
  scatterIn,
  slab,
  tree,
  disc,
  upFrame,
} from '../_proto/kit';
import { FLOWER_SEED, HOUSES } from '../vorraum/config';
import { SPECIES, flowerMeshes } from '../vorraum/scene';

/** B: a long avenue from the glass door to a plaza with a fountain. */
const F = upFrame({ x: 22, z: 22 });
const LENGTH = 48;
const HALF = 10.5;
const PLAZA_A = 41;
const PLAZA_R = 6.5;

const W = (a: number, b: number): Point => F.toWorld(a, b);
const left = (a: number, i: number) =>
  makeHouse(i, HOUSES[i]?.titleKey ?? '', W(a, -8), W(a, -3));
const right = (a: number, i: number) =>
  makeHouse(i, HOUSES[i]?.titleKey ?? '', W(a, 8), W(a, 3));
// Houses alternate left and right along the avenue.
const houses = [
  left(6, 0),
  right(12, 1),
  left(18, 2),
  right(24, 3),
  left(30, 4),
];

const treeSpots = Array.from({ length: 6 }, (_, k) => 3 + 6 * k).flatMap(
  (a) => [
    { ...W(a, -3.8), r: 0.7, a, side: -1 },
    { ...W(a, 3.8), r: 0.7, a, side: 1 },
  ],
);
const fountainAt = W(PLAZA_A, 0);

function build(): Group {
  const g = new Group();
  g.add(slab(90, 90, C.grassDark, W(LENGTH / 2, 0), -0.02));
  g.add(slab(LENGTH + 2, HALF * 2 + 2, C.grass, W(LENGTH / 2, 0), 0, F.rotY));
  // Avenue and plaza.
  g.add(
    slab(PLAZA_A - 4, 4.4, C.sand, W((PLAZA_A - 4) / 2 + 0.2, 0), 0.02, F.rotY),
  );
  g.add(disc(PLAZA_R, C.sand, fountainAt, 0.02));
  g.add(disc(PLAZA_R - 0.5, C.sandLight, fountainAt, 0.03));
  g.add(fountain(fountainAt));
  for (const s of [-1, 1]) {
    g.add(roundBed(W(PLAZA_A + 0.5, s * 5.6), 1.0));
    g.add(roundBed(W(PLAZA_A + 5.8, s * 2.6), 0.9));
  }
  for (const k of [-1, 0, 1]) {
    g.add(bench(W(PLAZA_A - 4.4, k * 3.6), F.facing + Math.PI));
  }
  // House paths from the avenue to the doors.
  for (const h of houses) {
    const side = h.angle === 0 ? 0 : F.toLocal(h).b < 0 ? -1 : 1;
    g.add(
      slab(
        2.2,
        3.4,
        C.sand,
        W(F.toLocal(h).a, side * 4.9),
        0.02,
        F.rotY + Math.PI / 2,
      ),
    );
  }
  // Flowers on the meadows left and right of the avenue.
  const meadow = scatterIn(
    F,
    FLOWER_SEED,
    650,
    [1, LENGTH - 1],
    [-HALF + 0.8, HALF - 0.8],
    (p, l) => {
      if (Math.abs(l.b) < 2.8) return false;
      if (
        l.a > PLAZA_A - PLAZA_R - 0.5 &&
        Math.hypot(l.a - PLAZA_A, l.b) < PLAZA_R + 0.5
      )
        return false;
      if (nearHouses(houses, p, 1.2)) return false;
      return !houses.some(
        (h) => Math.abs(F.toLocal(h).a - l.a) < 1.6 && Math.abs(l.b) < 7,
      );
    },
    SPECIES.length,
  );
  for (const m of flowerMeshes(meadow, 0.05)) g.add(m);
  // Trees along the avenue (alternating shapes), bushes along the hedge.
  treeSpots.forEach((t, i) =>
    g.add(i % 2 === 0 ? tree(t, 1.25, 0, i) : roundTree(t, 1)),
  );
  for (let a = 2; a < LENGTH - 2; a += 4.5) {
    for (const s of [-1, 1]) {
      const p = W(a, s * (HALF - 1.4));
      if (!nearHouses(houses, p, 1)) g.add(bush(p, 1.2));
    }
  }
  // Hedges: both sides, the end, and the wall around the glass door.
  g.add(
    hedgeLine(W(0, -HALF), W(LENGTH, -HALF)),
    hedgeLine(W(0, HALF), W(LENGTH, HALF)),
  );
  g.add(hedgeLine(W(LENGTH, -HALF), W(LENGTH, HALF)));
  g.add(hedgeLine(W(0, -HALF), W(0, -2.2)), hedgeLine(W(0, 2.2), W(0, HALF)));
  return g;
}

const startAt = W(2, 0);
const first = houses[0] as (typeof houses)[number];

const def: ProtoDef = {
  id: 'vorraum-b',
  titleKey: 'room.vorraum-b.title',
  houses,
  start: startAt,
  heading: F.facing,
  gate: { at: W(0, 0), rotationY: F.facing, width: 4.4 },
  walkable: (p) => {
    const l = F.toLocal(p);
    if (l.a < 0.6 || l.a > LENGTH - 0.6 || Math.abs(l.b) > HALF - 0.6)
      return false;
    if (Math.hypot(p.x - fountainAt.x, p.z - fountainAt.z) < 2.8) return false;
    return !treeSpots.some(
      (t) => Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.35,
    );
  },
  build,
  route: [startAt, W(5, 0), W(6, -1), first.approach],
};

export const vorraumB = protoRoom(def);
