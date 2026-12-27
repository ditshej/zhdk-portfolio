import { CylinderGeometry, Group, Mesh } from 'three';
import type { Point } from '../../core/actions';
import { createRng } from '../../core/garden';
import { protoRoom, type ProtoDef } from '../_proto/engine';
import {
  C,
  bench,
  bridge,
  bush,
  disc,
  makeHouse,
  nearHouses,
  roundBed,
  roundTree,
  scatter,
  segDist,
  slab,
  tree,
} from '../_proto/kit';
import { FLOWER_SEED, HOUSES } from '../vorraum/config';
import { SPECIES, flowerMeshes, lambert } from '../vorraum/scene';

/** E: water with a start island; every house stands on its own island, joined by wooden bridges. */
const START_R = 6;
const ISLAND_R = 4.3;
const ENTRANCE = Math.PI / 4;
const TOP = 0.35;

const polar = (deg: number, r: number): Point => ({
  x: Math.cos((deg * Math.PI) / 180) * r,
  z: Math.sin((deg * Math.PI) / 180) * r,
});
const unit = (deg: number): Point => polar(deg, 1);

const SPOTS: [number, number][] = [
  [145, 16],
  [185, 19],
  [225, 16],
  [265, 19],
  [305, 16],
];
const centers = SPOTS.map(([deg, r]) => polar(deg, r));
const houses = SPOTS.map(([deg], i) => {
  const c = centers[i] as Point;
  const d = unit(deg);
  const at = { x: c.x + d.x * 1.1, z: c.z + d.z * 1.1 };
  return makeHouse(i, HOUSES[i]?.titleKey ?? '', at, {
    x: c.x - d.x * 5,
    z: c.z - d.z * 5,
  });
});

/** Bridges as [from, to] pairs, ending a little inside the islands. */
const bridges: [Point, Point][] = [];
SPOTS.forEach(([deg], i) => {
  const c = centers[i] as Point;
  const d = unit(deg);
  bridges.push([
    polar(deg, START_R - 0.4),
    { x: c.x - d.x * (ISLAND_R - 0.4), z: c.z - d.z * (ISLAND_R - 0.4) },
  ]);
});
for (let i = 0; i + 1 < centers.length; i++) {
  const a = centers[i] as Point;
  const b = centers[i + 1] as Point;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  const k = ISLAND_R - 0.4;
  bridges.push([
    { x: a.x + u.x * k, z: a.z + u.z * k },
    { x: b.x - u.x * k, z: b.z - u.z * k },
  ]);
}

const bedAt: Point = { x: 0, z: 0 };
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

// Trees: one on the start island, one on each house island (to the side).
const trees: (Point & { r: number })[] = [
  { ...polar(100, 4.2), r: 0.6 },
  { ...polar(-10, 4.4), r: 0.6 },
  ...SPOTS.map(([deg], i) => {
    const c = centers[i] as Point;
    const side = unit(deg + 90);
    return {
      x: c.x + side.x * 2.6 + unit(deg).x * 0.4,
      z: c.z + side.z * 2.6 + unit(deg).z * 0.4,
      r: 0.6,
    };
  }),
];

const onLand = (p: Point, margin: number): boolean =>
  dist(p, { x: 0, z: 0 }) < START_R - margin ||
  centers.some((c) => dist(p, c) < ISLAND_R - margin);

function island(c: Point, r: number): Group {
  const g = new Group();
  const base = new Mesh(
    new CylinderGeometry(r, r - 0.25, 0.7, 40),
    lambert(C.sand),
  );
  base.position.set(c.x, TOP - 0.35, c.z);
  g.add(base, disc(r - 0.35, C.grass, c, TOP + 0.01));
  return g;
}

function build(): Group {
  const g = new Group();
  g.add(slab(160, 160, C.skyLight, { x: 0, z: 0 }, -0.1));
  // Lily pads on the water.
  const rnd = createRng(FLOWER_SEED + 3);
  for (let i = 0, n = 0; n < 40 && i < 400; i++) {
    const p = { x: (rnd() - 0.5) * 60, z: (rnd() - 0.5) * 60 };
    if (onLand(p, -1.5) || bridges.some(([a, b]) => segDist(p, a, b) < 2))
      continue;
    n++;
    g.add(
      disc(0.35 + rnd() * 0.25, i % 5 === 0 ? C.coralLight : C.plant, p, -0.08),
    );
  }
  g.add(island({ x: 0, z: 0 }, START_R));
  centers.forEach((c) => g.add(island(c, ISLAND_R)));
  for (const [a, b] of bridges) g.add(bridge(a, b, 1.8, TOP - 0.2));
  // Start island: a round bed, benches, a tree.
  g.add(roundBed(bedAt, 1.5, TOP));
  const bedFlowers = scatter(
    FLOWER_SEED,
    22,
    { x: -1.5, z: -1.5 },
    { x: 1.5, z: 1.5 },
    (p) => dist(p, bedAt) < 1.2,
    SPECIES.length,
  );
  for (const m of flowerMeshes(bedFlowers, TOP + 0.33)) g.add(m);
  g.add(
    bench(polar(70, 3.2), Math.PI / 2 - (70 * Math.PI) / 180 + Math.PI, TOP),
  );
  g.add(
    bench(polar(20, 3.2), Math.PI / 2 - (20 * Math.PI) / 180 + Math.PI, TOP),
  );
  // Flowers on all islands.
  const all = scatter(
    FLOWER_SEED + 1,
    420,
    { x: -26, z: -26 },
    { x: 8, z: 8 },
    (p) =>
      onLand(p, 0.8) &&
      dist(p, bedAt) > 2 &&
      !nearHouses(houses, p, 0.8) &&
      !bridges.some(([a, b]) => segDist(p, a, b) < 1.4) &&
      !trees.some((t) => dist(t, p) < 1.1),
    SPECIES.length,
  );
  for (const m of flowerMeshes(all, TOP + 0.06)) g.add(m);
  trees.forEach((t, i) =>
    g.add(i % 2 ? roundTree(t, 1, TOP) : tree(t, 1.1, TOP, i)),
  );
  centers.forEach((c, i) => {
    const d = unit((SPOTS[i] as [number, number])[0]);
    g.add(
      bush(
        { x: c.x - d.x * 1.4 - d.z * 3, z: c.z - d.z * 1.4 + d.x * 3 },
        1,
        TOP,
      ),
    );
  });
  return g;
}

const startAt = polar(45, START_R - 1.5);

/** Points from `a` to `b`, at most `step` apart. */
function along(a: Point, b: Point, step = 3.5): Point[] {
  const n = Math.max(1, Math.ceil(dist(a, b) / step));
  return Array.from({ length: n }, (_, i) => ({
    x: a.x + ((b.x - a.x) * (i + 1)) / n,
    z: a.z + ((b.z - a.z) * (i + 1)) / n,
  }));
}

const first = houses[0] as (typeof houses)[number];
const firstBridge = bridges[0] as [Point, Point];
const gateRot = Math.atan2(-Math.cos(ENTRANCE), -Math.sin(ENTRANCE));

const def: ProtoDef = {
  id: 'vorraum-e',
  titleKey: 'room.vorraum-e.title',
  houses,
  start: startAt,
  heading: gateRot,
  gate: { at: polar(45, START_R - 0.2), rotationY: gateRot, width: 3 },
  walkable: (p) => {
    if (trees.some((t) => dist(t, p) < t.r + 0.35)) return false;
    if (dist(p, bedAt) < 1.5 + 0.35) return false;
    if (onLand(p, 0.35)) return true;
    return bridges.some(([a, b]) => segDist(p, a, b) < 0.85);
  },
  heightAt: () => TOP,
  build,
  route: [
    startAt,
    ...[70, 95, 120, 145].map((d) => polar(d, 4.6)),
    ...along(polar(145, 4.6), firstBridge[1]),
    ...along(firstBridge[1], first.approach),
  ],
};
void ISLAND_R;

export const vorraumE = protoRoom(def);
