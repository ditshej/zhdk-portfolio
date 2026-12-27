import { Group } from 'three';
import type { Point } from '../../core/actions';
import { protoRoom, type ProtoDef } from '../_proto/engine';
import {
  C,
  Frame,
  bench,
  bush,
  hedgeLine,
  makeHouse,
  nearHouses,
  roundBed,
  roundTree,
  scatterIn,
  slab,
  upFrame,
} from '../_proto/kit';
import { FLOWER_SEED, HOUSES } from '../vorraum/config';
import { SPECIES, box, flowerMeshes } from '../vorraum/scene';

/** D: a garden on three terraces, joined by stairs (Sky edges, light Sand steps). */
const F = upFrame({ x: 24, z: 24 });
const W = (a: number, b: number): Point => F.toWorld(a, b);
const HALF = 13; // half width of the terraces
const RISE = 1.5;
const STAIR = 2.6; // length of a staircase along a
const STEPS = 8;

interface Level {
  a0: number;
  a1: number;
  h: number;
  /** Staircase in front of the level: across b. */
  stair?: [number, number];
}
const LEVELS: Level[] = [
  { a0: 0, a1: 14, h: 0 },
  { a0: 14, a1: 31, h: RISE, stair: [-2.6, 2.6] },
  { a0: 31, a1: 48, h: RISE * 2, stair: [6.5, 11.5] },
];

/** A solid block of a frame, from the ground up to `h`. */
function block(
  f: Frame,
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  h: number,
  color: number,
  y0 = 0,
): Group {
  const g = new Group();
  const p = f.toWorld((a0 + a1) / 2, (b0 + b1) / 2);
  g.add(box(a1 - a0, h - y0, b1 - b0, color, p.x, (y0 + h) / 2, p.z, f.rotY));
  return g;
}

const houseSpots: [number, number, number][] = [
  [8, -8, 0],
  [22, -8, RISE],
  [22, 8, RISE],
  [40, -8, RISE * 2],
  [40, 8, RISE * 2],
];
const houses = houseSpots.map(([a, b], i) =>
  makeHouse(i, HOUSES[i]?.titleKey ?? '', W(a, b), W(a, 0)),
);

/** Ground height at a local position, or null outside every terrace and stair. */
function groundAt(a: number, b: number): number | null {
  if (Math.abs(b) > HALF - 0.6) return null;
  for (const [i, lv] of LEVELS.entries()) {
    if (i > 0 && lv.stair && a >= lv.a0 && a < lv.a0 + STAIR) {
      const [s0, s1] = lv.stair;
      if (b < s0 + 0.3 || b > s1 - 0.3) return null;
      const prev = (LEVELS[i - 1] as Level).h;
      return prev + ((a - lv.a0) / STAIR) * (lv.h - prev);
    }
    const start = i === 0 ? 0.6 : lv.a0 + STAIR;
    if (a >= start && a < lv.a1 - (i === 2 ? 0.6 : 0)) return lv.h;
  }
  return null;
}

const treeSpots: { a: number; b: number; r: number }[] = [
  { a: 4, b: 9, r: 0.6 },
  { a: 11, b: 8.5, r: 0.6 },
  { a: 18, b: -11, r: 0.6 },
  { a: 27, b: 11, r: 0.6 },
  { a: 27, b: -9, r: 0.6 },
  { a: 36, b: -11, r: 0.6 },
  { a: 36, b: 11.5, r: 0.6 },
  { a: 45, b: -10, r: 0.6 },
  { a: 45, b: 10, r: 0.6 },
];
const trees = treeSpots.map((t) => ({
  ...W(t.a, t.b),
  r: t.r,
  h: groundAt(t.a, t.b) ?? 0,
}));

function build(): Group {
  const g = new Group();
  g.add(slab(120, 120, C.grassDark, W(24, 0), -0.02));
  for (const [i, lv] of LEVELS.entries()) {
    const mid = W((lv.a0 + lv.a1) / 2, 0);
    if (i === 0) {
      g.add(slab(lv.a1 - lv.a0 + 1, HALF * 2, C.grass, mid, 0, F.rotY));
      continue;
    }
    const sd = STAIR;
    const [s0, s1] = lv.stair as [number, number];
    // Body behind the stairs, and the two wall pieces at the sides of the stairs.
    g.add(block(F, lv.a0 + sd, lv.a1, -HALF, HALF, lv.h, C.sky));
    g.add(block(F, lv.a0, lv.a0 + sd, -HALF, s0, lv.h, C.sky));
    g.add(block(F, lv.a0, lv.a0 + sd, s1, HALF, lv.h, C.sky));
    const top = lv.h + 0.01;
    g.add(
      slab(
        lv.a1 - lv.a0 - sd,
        HALF * 2,
        C.grass,
        W((lv.a0 + sd + lv.a1) / 2, 0),
        top,
        F.rotY,
      ),
    );
    g.add(
      slab(
        sd,
        s0 + HALF,
        C.grass,
        W(lv.a0 + sd / 2, (s0 - HALF) / 2),
        top,
        F.rotY,
      ),
    );
    g.add(
      slab(
        sd,
        HALF - s1,
        C.grass,
        W(lv.a0 + sd / 2, (s1 + HALF) / 2),
        top,
        F.rotY,
      ),
    );
    // The stairs: light Sand steps.
    const prev = (LEVELS[i - 1] as Level).h;
    for (let k = 0; k < STEPS; k++) {
      const top2 = prev + ((k + 1) / STEPS) * (lv.h - prev);
      g.add(
        block(
          F,
          lv.a0 + (k * sd) / STEPS,
          lv.a0 + ((k + 1) * sd) / STEPS,
          s0,
          s1,
          top2,
          C.sandLight,
        ),
      );
    }
    // A sand path from the stairs to the middle of the terrace.
    g.add(
      slab(
        2.4,
        lv.a1 - lv.a0 - sd,
        C.sand,
        W((lv.a0 + sd + lv.a1) / 2, (s0 + s1) / 2),
        top + 0.01,
        F.rotY + Math.PI / 2,
      ),
    );
  }
  g.add(slab(2.4, 12, C.sand, W(7, 0), 0.02, F.rotY + Math.PI / 2));
  // Paths in front of the house doors.
  for (const [i, h] of houses.entries()) {
    const l = F.toLocal(h);
    const lv = (LEVELS.find((v) => l.a >= v.a0 && l.a < v.a1) ??
      LEVELS[0]) as Level;
    const side = l.b < 0 ? -1 : 1;
    void i;
    g.add(
      slab(
        1.8,
        5.2,
        C.sand,
        W(l.a, side * 4.3),
        lv.h + 0.02 + (lv.h > 0 ? 0.01 : 0),
        F.rotY,
      ),
    );
  }
  // Flowers on every terrace.
  for (const [i, lv] of LEVELS.entries()) {
    const flowers = scatterIn(
      F,
      FLOWER_SEED + i,
      190,
      [lv.a0 + (i ? STAIR : 1) + 0.5, lv.a1 - 0.8],
      [-HALF + 0.8, HALF - 0.8],
      (p, l) =>
        Math.abs(l.b) > 2 &&
        !nearHouses(houses, p, 1.3) &&
        !(l.b < 0 ? l.b > -7.2 : false) &&
        !trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 1.2),
      SPECIES.length,
    );
    for (const m of flowerMeshes(flowers, lv.h + 0.06)) g.add(m);
  }
  g.add(
    roundBed(W(10.5, 0), 1.3, 0),
    roundBed(W(24.5, 0), 1.3, RISE),
    roundBed(W(41.5, 0), 1.6, RISE * 2),
  );
  for (const t of trees) g.add(roundTree(t, 1.1, t.h));
  for (const [a, h] of [
    [12.5, 0],
    [29, RISE],
    [46.5, RISE * 2],
  ] as const) {
    for (const s of [-1, 1]) g.add(bush(W(a, s * (HALF - 0.9)), 1.2, h));
  }
  // Benches at the viewpoint on the top terrace.
  g.add(
    bench(W(46.4, -3), F.facing + Math.PI, RISE * 2),
    bench(W(46.4, 3), F.facing + Math.PI, RISE * 2),
  );
  // Hedges around the glass door and along the sides of the lowest terrace.
  g.add(hedgeLine(W(0, -HALF), W(0, -2.2)), hedgeLine(W(0, 2.2), W(0, HALF)));
  g.add(
    hedgeLine(W(0, -HALF), W(14, -HALF)),
    hedgeLine(W(0, HALF), W(14, HALF)),
  );
  return g;
}

const startAt = W(2, 0);
const first = houses[0] as (typeof houses)[number];

const def: ProtoDef = {
  id: 'vorraum-d',
  titleKey: 'room.vorraum-d.title',
  houses,
  start: startAt,
  heading: F.facing,
  gate: { at: W(0, 0), rotationY: F.facing, width: 4.4 },
  walkable: (p) => {
    const l = F.toLocal(p);
    if (groundAt(l.a, l.b) === null) return false;
    return !trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r + 0.35);
  },
  heightAt: (p) => {
    const l = F.toLocal(p);
    return groundAt(l.a, l.b) ?? 0;
  },
  build,
  route: [startAt, W(5, -2), W(8, -4), first.approach],
};

export const vorraumD = protoRoom(def);
