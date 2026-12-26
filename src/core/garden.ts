import type { Point } from './actions';

/** One house in the configuration. More entries give more houses, no other code change. */
export interface HouseInput {
  /** Translation key of the house name (kept a plain string so the core stays free of i18n). */
  titleKey: string;
  /** Room the door leads to later. Without it the door stays closed. */
  targetRoom?: string;
}

export const BED_RADIUS = 1.6;
export const PATH_WIDTH = 1.2;
export const RING_INNER = BED_RADIUS + 0.4;
export const RING_OUTER = RING_INNER + PATH_WIDTH;
export const HOUSE_WIDTH = 3.2;
export const HOUSE_DEPTH = 2.8;
const HOUSE_GAP = 1; // free space between two houses
const DOOR_PATH = 1.2; // length of the path between ring and door
const HEDGE_MARGIN = 0.7; // from the back of the houses to the hedge
const HEDGE_PIECE = 1.2;
/** The entrance is at the front, i.e. towards the isometric camera at (+x, +z). */
export const ENTRANCE_ANGLE = Math.PI / 4;

export interface House extends HouseInput {
  index: number;
  angle: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  /** Y rotation of a box whose local +z points away from the middle. */
  rotationY: number;
  /** Middle of the door, on the wall that faces the middle. */
  door: Point;
  /** Where a visitor stands in front of the door. */
  approach: Point;
}

export interface GardenPath {
  kind: 'entrance' | 'house';
  angle: number;
  /** Radius where the path starts (outer edge of the ring) and where it ends. */
  from: number;
  to: number;
  houseIndex?: number;
}

export interface Meadow {
  fromAngle: number;
  toAngle: number;
}

export interface HedgePiece {
  x: number;
  z: number;
  rotationY: number;
  length: number;
}

export interface GardenLayout {
  houses: House[];
  /** N+1 paths at equal angles: one entrance path and one per house. */
  paths: GardenPath[];
  meadows: Meadow[];
  hedge: HedgePiece[];
  entrance: {
    angle: number;
    /** Position of the glass door. */
    gate: Point;
    /** Start of the ghost, on the entrance path just behind the glass door. */
    start: Point;
    rotationY: number;
  };
  houseRadius: number;
  hedgeRadius: number;
}

const dir = (angle: number): Point => ({
  x: Math.cos(angle),
  z: Math.sin(angle),
});
const rotationFor = (angle: number): number => Math.PI / 2 - angle;
const norm = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Computes the whole garden from the house list. Pure: no DOM, no WebGL. */
export function layoutGarden(inputs: readonly HouseInput[]): GardenLayout {
  const n = inputs.length;
  const step = (2 * Math.PI) / (n + 1);
  // Two houses must not touch: their circumscribed circles keep a gap.
  const circum = Math.hypot(HOUSE_WIDTH, HOUSE_DEPTH) / 2;
  const byChord =
    n >= 2 ? (2 * circum + HOUSE_GAP) / (2 * Math.sin(step / 2)) : 0;
  const houseRadius = Math.max(
    RING_OUTER + DOOR_PATH + HOUSE_DEPTH / 2,
    byChord,
  );
  const hedgeRadius = houseRadius + HOUSE_DEPTH / 2 + HEDGE_MARGIN;
  const doorRadius = houseRadius - HOUSE_DEPTH / 2;

  const paths: GardenPath[] = [
    {
      kind: 'entrance',
      angle: ENTRANCE_ANGLE,
      from: RING_OUTER,
      to: hedgeRadius,
    },
  ];
  const houses = inputs.map((input, i): House => {
    const angle = ENTRANCE_ANGLE + step * (i + 1);
    const d = dir(angle);
    paths.push({
      kind: 'house',
      angle,
      from: RING_OUTER,
      to: doorRadius,
      houseIndex: i,
    });
    return {
      ...input,
      index: i,
      angle,
      x: d.x * houseRadius,
      z: d.z * houseRadius,
      width: HOUSE_WIDTH,
      depth: HOUSE_DEPTH,
      rotationY: rotationFor(angle),
      door: { x: d.x * doorRadius, z: d.z * doorRadius },
      approach: { x: d.x * (doorRadius - 0.9), z: d.z * (doorRadius - 0.9) },
    };
  });
  const meadows = paths.map((p, i) => ({
    fromAngle: p.angle,
    toAngle: ENTRANCE_ANGLE + step * (i + 1),
  }));

  const e = dir(ENTRANCE_ANGLE);
  const gateHalf = Math.atan((PATH_WIDTH / 2 + 0.5) / hedgeRadius);
  const pieces = Math.ceil((2 * Math.PI * hedgeRadius) / HEDGE_PIECE);
  const hedge: HedgePiece[] = [];
  for (let i = 0; i < pieces; i++) {
    const a = ENTRANCE_ANGLE + ((i + 0.5) / pieces) * 2 * Math.PI;
    if (Math.abs(norm(a - ENTRANCE_ANGLE)) < gateHalf) continue;
    const d = dir(a);
    hedge.push({
      x: d.x * hedgeRadius,
      z: d.z * hedgeRadius,
      rotationY: rotationFor(a),
      length: ((2 * Math.PI * hedgeRadius) / pieces) * 1.05,
    });
  }

  return {
    houses,
    paths,
    meadows,
    hedge,
    entrance: {
      angle: ENTRANCE_ANGLE,
      gate: { x: e.x * hedgeRadius, z: e.z * hedgeRadius },
      start: { x: e.x * (hedgeRadius - 1.4), z: e.z * (hedgeRadius - 1.4) },
      // Looks to the middle, i.e. against the outward direction.
      rotationY: Math.atan2(-e.x, -e.z),
    },
    houseRadius,
    hedgeRadius,
  };
}

/** Local coordinates of a point in the frame of a house (u outward, v sideways). */
function toLocal(h: House, p: Point): { u: number; v: number } {
  const d = dir(h.angle);
  const dx = p.x - h.x;
  const dz = p.z - h.z;
  return { u: dx * d.x + dz * d.z, v: -dx * d.z + dz * d.x };
}

function fromLocal(h: House, u: number, v: number): Point {
  const d = dir(h.angle);
  return { x: h.x + u * d.x - v * d.z, z: h.z + u * d.z + v * d.x };
}

/** True when the footprints of two houses overlap (separating axis test). */
export function housesOverlap(a: House, b: House): boolean {
  for (const h of [a, b]) {
    const o = h === a ? b : a;
    const hu = h.depth / 2;
    const hv = h.width / 2;
    const corners = [
      [o.depth / 2, o.width / 2],
      [o.depth / 2, -o.width / 2],
      [-o.depth / 2, o.width / 2],
      [-o.depth / 2, -o.width / 2],
    ].map(([u, v]) => toLocal(h, fromLocal(o, u as number, v as number)));
    if (
      corners.every((c) => c.u > hu) ||
      corners.every((c) => c.u < -hu) ||
      corners.every((c) => c.v > hv) ||
      corners.every((c) => c.v < -hv)
    ) {
      return false;
    }
  }
  return true;
}

/** Keeps a walker of this radius inside the garden and out of the bed and the houses. */
export function constrain(
  layout: GardenLayout,
  p: Point,
  radius = 0.35,
): Point {
  let { x, z } = p;
  const clampRadius = (min: number, max: number) => {
    const r = Math.hypot(x, z) || 1e-6;
    const c = Math.min(max, Math.max(min, r));
    x = (x / r) * c;
    z = (z / r) * c;
  };
  clampRadius(BED_RADIUS + radius, layout.hedgeRadius - 0.5);
  for (const h of layout.houses) {
    const { u, v } = toLocal(h, { x, z });
    const hu = h.depth / 2 + radius;
    const hv = h.width / 2 + radius;
    if (Math.abs(u) >= hu || Math.abs(v) >= hv) continue;
    const out =
      hu - Math.abs(u) < hv - Math.abs(v)
        ? fromLocal(h, (u < 0 ? -1 : 1) * hu, v)
        : fromLocal(h, u, (v < 0 ? -1 : 1) * hv);
    x = out.x;
    z = out.z;
  }
  return { x, z };
}

/** The house whose door is within reach of the point, or null. */
export function doorNear(
  layout: GardenLayout,
  p: Point,
  reach = 1.5,
): House | null {
  let best: House | null = null;
  let bestDist = reach;
  for (const h of layout.houses) {
    const dist = Math.hypot(p.x - h.door.x, p.z - h.door.z);
    if (dist <= bestDist) {
      best = h;
      bestDist = dist;
    }
  }
  return best;
}

/** Small seeded random generator (mulberry32): same seed, same picture. */
export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Flower {
  x: number;
  z: number;
  species: number;
  scale: number;
}

function distToPath(path: GardenPath, p: Point): number {
  const d = dir(path.angle);
  const along = Math.min(path.to, Math.max(path.from, p.x * d.x + p.z * d.z));
  return Math.hypot(p.x - d.x * along, p.z - d.z * along);
}

/** Flowers for the meadows: not on paths, not inside houses. */
export function scatterFlowers(
  layout: GardenLayout,
  seed: number,
  count: number,
  species: number,
): Flower[] {
  const rnd = createRng(seed);
  const flowers: Flower[] = [];
  const minR = RING_OUTER + 0.4;
  const maxR = layout.hedgeRadius - 0.5;
  for (let tries = 0; flowers.length < count && tries < count * 40; tries++) {
    const a = rnd() * 2 * Math.PI;
    const r = Math.sqrt(minR * minR + rnd() * (maxR * maxR - minR * minR));
    const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    const speciesIndex = Math.floor(rnd() * species);
    const scale = 0.8 + rnd() * 0.5;
    if (layout.paths.some((path) => distToPath(path, p) < PATH_WIDTH / 2 + 0.3))
      continue;
    const inHouse = layout.houses.some((h) => {
      const { u, v } = toLocal(h, p);
      return Math.abs(u) < h.depth / 2 + 0.4 && Math.abs(v) < h.width / 2 + 0.4;
    });
    if (!inHouse) flowers.push({ ...p, species: speciesIndex, scale });
  }
  return flowers;
}

/** Flowers inside the round bed. */
export function scatterBed(
  seed: number,
  count: number,
  species: number,
): Flower[] {
  const rnd = createRng(seed);
  return Array.from({ length: count }, () => {
    const a = rnd() * 2 * Math.PI;
    const r = Math.sqrt(rnd()) * (BED_RADIUS - 0.25);
    return {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      species: Math.floor(rnd() * species),
      scale: 0.9 + rnd() * 0.5,
    };
  });
}
