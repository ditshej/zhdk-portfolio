import { Group } from 'three';
import type { Point } from '../../core/actions';
import { toLocal } from '../../core/garden';
import { protoRoom, type ProtoDef } from '../_proto/engine';
import {
  C,
  bench,
  bush,
  disc,
  makeHouse,
  roundBed,
  roundTree,
  scatter,
  segDist,
  slab,
  strip,
  tree,
} from '../_proto/kit';
import { HOUSES, FLOWER_SEED } from '../vorraum/config';
import { box, flowerMeshes, SPECIES } from '../vorraum/scene';

/** A: the current round garden, but big and airy (radius 16 instead of 8). */
const HEDGE_R = 16;
const BED_R = 4.5;
const RING_IN = 5;
const RING_OUT = 8;
const HOUSE_R = 12;
const ENTRANCE = Math.PI / 4;
const STEP = (2 * Math.PI) / (HOUSES.length + 1);

const polar = (angle: number, r: number): Point => ({
  x: Math.cos(angle) * r,
  z: Math.sin(angle) * r,
});

const houses = HOUSES.map((h, i) => {
  const a = ENTRANCE + STEP * (i + 1);
  return makeHouse(i, h.titleKey, polar(a, HOUSE_R), { x: 0, z: 0 });
});
const pathAngles = [ENTRANCE, ...houses.map((h) => h.angle)];
const mids = pathAngles.map((a) => a + STEP / 2);

const trees = mids.flatMap((a, i) => [
  { ...polar(a, 13), r: 0.8, big: i % 2 === 0 },
  { ...polar(a + 0.12, 10), r: 0.6, big: false },
]);

function build(): Group {
  const g = new Group();
  g.add(disc(40, C.grassDark, { x: 0, z: 0 }, -0.02));
  g.add(disc(HEDGE_R + 0.4, C.grass, { x: 0, z: 0 }, 0));
  g.add(disc(RING_OUT, C.sand, { x: 0, z: 0 }, 0.01));
  g.add(disc(RING_IN, C.grass, { x: 0, z: 0 }, 0.03));
  g.add(roundBed({ x: 0, z: 0 }, BED_R));
  pathAngles.forEach((a, i) => {
    const end = i === 0 ? HEDGE_R : HOUSE_R - 1.4;
    g.add(strip(polar(a, RING_OUT - 0.2), polar(a, end), 2.2, C.sand, 0.02));
  });

  // Flowers: the bed and the meadows between the paths.
  const bed = scatter(
    FLOWER_SEED,
    70,
    { x: -4, z: -4 },
    { x: 4, z: 4 },
    (p) => Math.hypot(p.x, p.z) < BED_R - 0.35,
  );
  for (const m of flowerMeshes(bed, 0.33)) g.add(m);
  const meadow = scatter(
    FLOWER_SEED + 1,
    520,
    { x: -HEDGE_R, z: -HEDGE_R },
    { x: HEDGE_R, z: HEDGE_R },
    (p) => {
      const r = Math.hypot(p.x, p.z);
      if (r < RING_OUT + 0.5 || r > HEDGE_R - 0.8) return false;
      if (
        pathAngles.some(
          (a, i) =>
            segDist(
              p,
              polar(a, RING_OUT),
              polar(a, i === 0 ? HEDGE_R : HOUSE_R - 1.4),
            ) < 1.6,
        )
      )
        return false;
      if (
        houses.some((h) => {
          const l = toLocal(h, p);
          return (
            Math.abs(l.u) < h.depth / 2 + 0.6 &&
            Math.abs(l.v) < h.width / 2 + 0.6
          );
        })
      )
        return false;
      return !trees.some((t) => Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.4);
    },
    SPECIES.length,
  );
  for (const m of flowerMeshes(meadow, 0.05)) g.add(m);

  // Trees, bushes, benches.
  trees.forEach((t, i) =>
    g.add(t.big ? tree(t, 1.3, 0, i) : roundTree(t, 0.9)),
  );
  mids.forEach((a, i) => {
    g.add(bench(polar(a, RING_OUT + 0.7), Math.PI / 2 - a + Math.PI));
    g.add(bush(polar(a + 0.2, 8.9), 1));
    if (i % 2 === 0) g.add(bush(polar(a - 0.2, 14.2), 1.4));
  });

  // Hedge with a gap for the glass door.
  const pieces = 90;
  for (let i = 0; i < pieces; i++) {
    const a = ENTRANCE + ((i + 0.5) / pieces) * 2 * Math.PI;
    if (
      Math.abs(Math.atan2(Math.sin(a - ENTRANCE), Math.cos(a - ENTRANCE))) < 0.1
    )
      continue;
    const p = polar(a, HEDGE_R + 0.2);
    g.add(
      box(
        ((2 * Math.PI * HEDGE_R) / pieces) * 1.05,
        0.7,
        0.8,
        C.hedge,
        p.x,
        0.35,
        p.z,
        Math.PI / 2 - a,
      ),
    );
  }
  g.add(slab(0.01, 0.01, C.grass, { x: 0, z: 0 }, 0));
  return g;
}

const e = polar(ENTRANCE, 1);
const first = houses[0] as (typeof houses)[number];
const startAt = polar(ENTRANCE, HEDGE_R - 1.6);

const def: ProtoDef = {
  id: 'vorraum-a',
  titleKey: 'room.vorraum-a.title',
  houses,
  start: startAt,
  heading: Math.atan2(-e.x, -e.z),
  gate: {
    at: polar(ENTRANCE, HEDGE_R + 0.2),
    rotationY: Math.atan2(-e.x, -e.z),
    width: 2.7,
  },
  walkable: (p) => {
    const r = Math.hypot(p.x, p.z);
    if (r < BED_R + 0.35 || r > HEDGE_R - 0.6) return false;
    return !trees.some((t) => Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.35);
  },
  build,
  route: [
    startAt,
    polar(ENTRANCE, 11),
    polar(ENTRANCE, 7),
    ...[0.25, 0.5, 0.75].map((t) => polar(ENTRANCE + STEP * t, 6.8)),
    polar(ENTRANCE + STEP, 7),
    polar(ENTRANCE + STEP, 10),
    first.approach,
  ],
};

export const vorraumA = protoRoom(def);
