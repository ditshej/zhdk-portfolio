import { Group, Mesh, SphereGeometry } from 'three';
import type { Point } from '../../core/actions';
import { createRng } from '../../core/garden';
import { protoRoom, type ProtoDef } from '../_proto/engine';
import {
  C,
  bench,
  bush,
  disc,
  makeHouse,
  nearHouses,
  nearPolyline,
  pathLine,
  roundTree,
  scatter,
  smooth,
  tree,
} from '../_proto/kit';
import { FLOWER_SEED, HOUSES } from '../vorraum/config';
import { SPECIES, flowerMeshes, lambert } from '../vorraum/scene';

/** C: a landscape park: winding paths, houses spread freely, pond, trees, hills. */
const R = 20.5;
const ENTRANCE = Math.PI / 4;
const gateAt: Point = { x: Math.cos(ENTRANCE) * R, z: Math.sin(ENTRANCE) * R };
const facing = Math.atan2(-Math.cos(ENTRANCE), -Math.sin(ENTRANCE));

const MAIN: Point[] = [
  gateAt,
  { x: 11, z: 11.5 },
  { x: 7, z: 9.5 },
  { x: 3.5, z: 6.5 },
  { x: 0, z: 2.5 },
  { x: -4.5, z: 2 },
  { x: -9.5, z: -1 },
  { x: -11, z: -7 },
  { x: -8.5, z: -12.5 },
  { x: -3, z: -15 },
  { x: 3, z: -12 },
  { x: 6.5, z: -7 },
  { x: 9, z: -2 },
];
const mainPath = smooth(MAIN, 6);

const pond = { x: -3.5, z: -5, r: 4.2 };
const hills = [
  { x: -14, z: 5, r: 4 },
  { x: 13, z: -12, r: 3.5 },
  { x: 16, z: -5, r: 3 },
];

// Houses hang off the main path: (path point, direction in degrees, distance).
const SPOTS: [number, number, number][] = [
  [2, 100, 6],
  [3, 330, 6],
  [6, 190, 6],
  [8, 160, 6],
  [10, 300, 6],
];
const anchorOf = (i: number): Point => MAIN[SPOTS[i]?.[0] ?? 0] as Point;
const houses = SPOTS.map(([m, deg, len], i) => {
  const a = MAIN[m] as Point;
  const rad = (deg * Math.PI) / 180;
  const at = { x: a.x + Math.cos(rad) * len, z: a.z + Math.sin(rad) * len };
  return makeHouse(i, HOUSES[i]?.titleKey ?? '', at, a);
});
const branches = houses.map((h, i) =>
  smooth([anchorOf(i), h.approach, h.door], 4),
);
const allPaths = [mainPath, ...branches];

const onPath = (p: Point, reach: number) =>
  allPaths.some((l) => nearPolyline(p, l, reach));
const inWater = (p: Point, extra = 0) =>
  Math.hypot(p.x - pond.x, p.z - pond.z) < pond.r + extra;
const onHill = (p: Point, extra = 0) =>
  hills.some((h) => Math.hypot(p.x - h.x, p.z - h.z) < h.r + extra);

// Trees in groups, away from everything else.
const trees: (Point & { r: number })[] = (() => {
  const rnd = createRng(FLOWER_SEED + 7);
  const out: (Point & { r: number })[] = [];
  const centers = Array.from({ length: 11 }, () => {
    const a = rnd() * Math.PI * 2;
    const r = 6 + rnd() * 12;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  });
  for (const c of centers) {
    for (let k = 0; k < 6; k++) {
      const p = { x: c.x + (rnd() - 0.5) * 6, z: c.z + (rnd() - 0.5) * 6 };
      const farFromGate = Math.hypot(p.x - gateAt.x, p.z - gateAt.z) > 6;
      if (
        Math.hypot(p.x, p.z) < R - 2 &&
        farFromGate &&
        !onPath(p, 1.9) &&
        !nearHouses(houses, p, 1.8) &&
        !inWater(p, 1.2) &&
        !onHill(p, 0.8) &&
        !out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.6)
      )
        out.push({ ...p, r: 0.6 });
    }
  }
  return out;
})();

function build(): Group {
  const g = new Group();
  g.add(disc(45, C.grassDark, { x: 0, z: 0 }, -0.02));
  g.add(disc(R + 0.5, C.grass, { x: 0, z: 0 }, 0));
  g.add(pathLine(mainPath, 2.2, C.sand, 0.02));
  for (const b of branches) g.add(pathLine(b, 1.8, C.sand, 0.02));
  g.add(disc(pond.r + 0.35, C.sky, pond, 0.015));
  g.add(disc(pond.r, C.skyLight, pond, 0.03));
  for (const h of hills) {
    const m = new Mesh(new SphereGeometry(h.r, 28, 14), lambert(0xa9dcc0));
    m.scale.y = 0.38;
    m.position.set(h.x, 0, h.z);
    g.add(m);
  }
  const flowers = scatter(
    FLOWER_SEED,
    560,
    { x: -R, z: -R },
    { x: R, z: R },
    (p) =>
      Math.hypot(p.x, p.z) < R - 1.2 &&
      Math.sin(p.x * 0.45) * Math.sin(p.z * 0.45 + 1) > 0.05 &&
      !onPath(p, 1.5) &&
      !nearHouses(houses, p, 0.8) &&
      !inWater(p, 0.7) &&
      !onHill(p, 0.3) &&
      !trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 1),
    SPECIES.length,
  );
  for (const m of flowerMeshes(flowers, 0.05)) g.add(m);
  trees.forEach((t, i) =>
    g.add(i % 3 === 0 ? roundTree(t, 1.1) : tree(t, 1.1, 0, i)),
  );
  // A bench by the pond, one on the way.
  g.add(bench({ x: -3.5, z: -0.3 }, 0));
  g.add(bench({ x: -8.5, z: -9.5 }, -Math.PI / 2));
  // Ring of bushes with a gap at the glass door.
  for (let i = 0; i < 64; i++) {
    const a = ENTRANCE + ((i + 0.5) / 64) * 2 * Math.PI;
    if (
      Math.abs(Math.atan2(Math.sin(a - ENTRANCE), Math.cos(a - ENTRANCE))) <
      0.11
    )
      continue;
    g.add(
      bush({ x: Math.cos(a) * (R + 0.3), z: Math.sin(a) * (R + 0.3) }, 1.9),
    );
  }
  return g;
}

const startAt: Point = {
  x: Math.cos(ENTRANCE) * (R - 1.6),
  z: Math.sin(ENTRANCE) * (R - 1.6),
};

const def: ProtoDef = {
  id: 'vorraum-c',
  titleKey: 'room.vorraum-c.title',
  houses,
  start: startAt,
  heading: facing,
  gate: { at: gateAt, rotationY: facing, width: 3 },
  walkable: (p) =>
    Math.hypot(p.x, p.z) < R - 0.7 &&
    !inWater(p, 0.2) &&
    !onHill(p, -0.5) &&
    !trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r + 0.35),
  build,
  route: [
    startAt,
    { x: 11, z: 11.5 },
    { x: 7, z: 9.5 },
    ...smooth(
      [anchorOf(0), (houses[0] as (typeof houses)[number]).approach],
      2,
    ).slice(0, -1),
    (houses[0] as (typeof houses)[number]).approach,
  ],
};

export const vorraumC = protoRoom(def);
