import type { Point } from './actions';

/** Where a house stands, relative to the main path. */
export interface HouseSpot {
  /** Index of a control point of the main path (`ParkPlan.path`); a branch path starts there. */
  anchor: number;
  /** Direction from the anchor to the house, in degrees (0 = +x, 90 = +z). */
  angle: number;
  /** Distance from the anchor to the middle of the house. */
  distance: number;
}

/** One house in the configuration. More entries give more houses, no other code change. */
export interface HouseInput {
  /** Translation key of the house name (kept a plain string so the core stays free of i18n). */
  titleKey: string;
  /** Room the door leads to later. Without it the door stays closed. */
  targetRoom?: string;
  /** Position of the house in the park. */
  spot: HouseSpot;
}

export interface Circle extends Point {
  r: number;
}

/** The fixed shape of the park (everything except the houses). */
export interface ParkPlan {
  /** Radius of the round park; the ring of bushes stands on it. */
  radius: number;
  /** Direction of the glass door (radians); the camera looks from +x, +z. */
  entranceAngle: number;
  /** Control points of the main path, from the glass door inwards (the door itself is added). */
  path: readonly Point[];
  pond: Circle;
  hills: readonly Circle[];
  benches: readonly { at: Point; rotationY: number }[];
}

export const HOUSE_WIDTH = 3.2;
export const HOUSE_DEPTH = 2.8;
export const MAIN_PATH_WIDTH = 2.2;
export const BRANCH_PATH_WIDTH = 1.8;
/** Radius of a flower of scale 1. */
export const FLOWER_RADIUS = 0.16;
export const WALKER_RADIUS = 0.35;
/** A hill is half an ellipsoid: its height is this fraction of its radius. */
export const HILL_HEIGHT_RATIO = 0.38;
const MAIN_STEPS = 6;
const BRANCH_STEPS = 4;
const TREE_RADIUS = 0.6;
const TREE_GROUPS = 11;
const FLOWER_COUNT = 560;
const FLOWER_GAP = 0.03; // free space between two flowers
const BUSH_COUNT = 64;
const GATE_GAP = 0.11; // half width of the bush gap (radians)
/** Distance of a signpost from the middle of the path it stands beside. */
const POST_SIDE = 1.9;
/** Radius around a signpost that stays free of trees and flowers. */
export const POST_CLEAR = 1.2;
/** Steps of the main path from the glass door to the first signpost. */
const START_POST_STEP = 4;

export interface House {
  titleKey: string;
  targetRoom?: string;
  index: number;
  /** Direction from the door to the back wall of the house (radians). */
  angle: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  /** Y rotation of a box whose local +z points away from the door. */
  rotationY: number;
  /** Middle of the door, on the wall that faces the main path. */
  door: Point;
  /** Where a visitor stands in front of the door. */
  approach: Point;
}

export interface ParkHouse extends House {
  /** Point of the main path where the branch path to the door starts. */
  anchor: Point;
  /** Index of the anchor in `ParkLayout.mainPath`. */
  anchorStep: number;
}

export interface Tree extends Circle {
  round: boolean;
}

export interface Flower {
  x: number;
  z: number;
  species: number;
  scale: number;
}

/** One arm of a signpost: it points to a house. */
export interface SignArm {
  /** Index of the house (`ParkLayout.houses`). */
  house: number;
  /** World direction of the arm (radians, atan2(dz, dx)). */
  angle: number;
}

/** A signpost beside the path. It never blocks the path (no collision). */
export interface Signpost {
  at: Point;
  arms: SignArm[];
}

export interface ParkLayout {
  plan: ParkPlan;
  houses: ParkHouse[];
  /** Smoothed main path, starting at the glass door. */
  mainPath: Point[];
  /** One smoothed branch per house: anchor, in front of the door, door. */
  branches: Point[][];
  gate: { at: Point; rotationY: number };
  /** Start of the ghost, on the path just behind the glass door. */
  start: Point;
  /** First post at the start with all houses, then one post per branch. */
  signposts: Signpost[];
  trees: Tree[];
  bushes: Point[];
  flowers: Flower[];
}

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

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

/** Smooth a polyline with Catmull-Rom, `steps` points per segment. */
export function smooth(pts: readonly Point[], steps: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)] as Point;
    const p1 = pts[i] as Point;
    const p2 = pts[i + 1] as Point;
    const p3 = pts[Math.min(pts.length - 1, i + 2)] as Point;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b +
          (-a + c) * t +
          (2 * a - 5 * b + 4 * c - d) * t * t +
          (-a + 3 * b - 3 * c + d) * t * t * t);
      out.push({
        x: f(p0.x, p1.x, p2.x, p3.x),
        z: f(p0.z, p1.z, p2.z, p3.z),
      });
    }
  }
  const last = pts[pts.length - 1];
  if (last) out.push(last);
  return out;
}

/** Distance from a point to a segment. */
export function segDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2;
  const c = Math.min(1, Math.max(0, t));
  return Math.hypot(p.x - (a.x + c * dx), p.z - (a.z + c * dz));
}

/** Distance from a point to a polyline. */
export function polylineDist(p: Point, line: readonly Point[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    if (a && b) best = Math.min(best, segDist(p, a, b));
  }
  return best;
}

/** Local coordinates of a point in the frame of a house (u away from the door, v sideways). */
export function toLocal(h: House, p: Point): { u: number; v: number } {
  const dx = p.x - h.x;
  const dz = p.z - h.z;
  const c = Math.cos(h.angle);
  const s = Math.sin(h.angle);
  return { u: dx * c + dz * s, v: -dx * s + dz * c };
}

function fromLocal(h: House, u: number, v: number): Point {
  const c = Math.cos(h.angle);
  const s = Math.sin(h.angle);
  return { x: h.x + u * c - v * s, z: h.z + u * s + v * c };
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

/** True when a point lies in the footprint of a house, widened by `margin`. */
export function inHouse(h: House, p: Point, margin = 0): boolean {
  const { u, v } = toLocal(h, p);
  return (
    Math.abs(u) < h.depth / 2 + margin - 1e-9 &&
    Math.abs(v) < h.width / 2 + margin - 1e-9
  );
}

function makeHouse(
  index: number,
  input: HouseInput,
  anchor: Point,
  anchorStep: number,
): ParkHouse {
  const rad = (input.spot.angle * Math.PI) / 180;
  const x = anchor.x + Math.cos(rad) * input.spot.distance;
  const z = anchor.z + Math.sin(rad) * input.spot.distance;
  // The door faces the anchor; the back wall points away from it.
  const angle = Math.atan2(z - anchor.z, x - anchor.x);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const house: ParkHouse = {
    index,
    titleKey: input.titleKey,
    angle,
    x,
    z,
    width: HOUSE_WIDTH,
    depth: HOUSE_DEPTH,
    rotationY: Math.PI / 2 - angle,
    door: { x: x - (c * HOUSE_DEPTH) / 2, z: z - (s * HOUSE_DEPTH) / 2 },
    approach: {
      x: x - c * (HOUSE_DEPTH / 2 + 0.9),
      z: z - s * (HOUSE_DEPTH / 2 + 0.9),
    },
    anchor,
    anchorStep,
  };
  if (input.targetRoom !== undefined) house.targetRoom = input.targetRoom;
  return house;
}

const inCircle = (p: Point, c: Circle, extra = 0): boolean =>
  dist(p, c) < c.r + extra;

/** Unit normal of a polyline at index `i` (left of the walking direction). */
function normalAt(line: readonly Point[], i: number): Point {
  const a = line[Math.max(0, i - 1)] as Point;
  const b = line[Math.min(line.length - 1, i + 1)] as Point;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
}

/**
 * Signposts: one at the start with an arm for every house, one at each branch
 * with an arm for its house. A post stands beside the main path on a side that
 * is free of houses, branches, pond, hills and benches; `prefer` is tried first.
 */
function placeSignposts(
  plan: ParkPlan,
  houses: readonly ParkHouse[],
  mainPath: readonly Point[],
  branches: readonly (readonly Point[])[],
): Signpost[] {
  const free = (p: Point): boolean =>
    Math.hypot(p.x, p.z) < plan.radius - 2 &&
    !houses.some((h) => inHouse(h, p, 1.5)) &&
    !branches.some((b) => polylineDist(p, b) < BRANCH_PATH_WIDTH / 2 + 0.4) &&
    !inCircle(p, plan.pond, 1.4) &&
    !plan.hills.some((h) => inCircle(p, h, 0.6)) &&
    !plan.benches.some((b) => dist(b.at, p) < 1.6);
  const place = (step: number, prefer: Point | null): Point | null => {
    const base = mainPath[step];
    if (!base) return null;
    const n = normalAt(mainPath, step);
    const sides = [1, -1];
    if (prefer && (prefer.x - base.x) * n.x + (prefer.z - base.z) * n.z < 0)
      sides.reverse();
    for (const side of sides) {
      const p = {
        x: base.x + n.x * side * POST_SIDE,
        z: base.z + n.z * side * POST_SIDE,
      };
      if (free(p)) return p;
    }
    return null;
  };
  // Top to bottom: the arm that points most away from the camera first. A lower arm
  // is then never hidden by an upper arm in front of it.
  const towardCamera = (a: SignArm) => Math.cos(a.angle - Math.PI / 4);
  const byDepth = (a: SignArm, b: SignArm) => towardCamera(a) - towardCamera(b);
  const arm = (at: Point, h: House): SignArm => ({
    house: h.index,
    angle: readableAngle(h.x - at.x, h.z - at.z),
  });
  const posts: Signpost[] = [];
  const first = place(START_POST_STEP, null);
  if (first && houses.length > 0)
    posts.push({
      at: first,
      arms: houses.map((h) => arm(first, h)).sort(byDepth),
    });
  // Houses on the same anchor share one post.
  const steps = [...new Set(houses.map((h) => h.anchorStep))];
  for (const step of steps) {
    const mine = houses.filter((h) => h.anchorStep === step);
    const at = place(step, mine[0] as House);
    if (at) posts.push({ at, arms: mine.map((h) => arm(at, h)).sort(byDepth) });
  }
  return posts;
}

/**
 * Computes the whole park from the plan and the house list. Pure: no DOM, no WebGL.
 * Same input and seed always give the same park.
 */
export function layoutPark(
  plan: ParkPlan,
  inputs: readonly HouseInput[],
  seed: number,
): ParkLayout {
  const e = {
    x: Math.cos(plan.entranceAngle),
    z: Math.sin(plan.entranceAngle),
  };
  const gateAt = { x: e.x * plan.radius, z: e.z * plan.radius };
  const control = [gateAt, ...plan.path];
  const mainPath = smooth(control, MAIN_STEPS);

  const houses = inputs.map((input, i) => {
    // Anchor 0 is the first control point after the glass door.
    const step =
      Math.min(Math.max(input.spot.anchor, 0), plan.path.length - 1) + 1;
    return makeHouse(i, input, control[step] as Point, step * MAIN_STEPS);
  });
  const branches = houses.map((h) =>
    smooth([h.anchor, h.approach, h.door], BRANCH_STEPS),
  );

  const signposts = placeSignposts(plan, houses, mainPath, branches);

  const onPath = (p: Point, reach: number): boolean =>
    polylineDist(p, mainPath) <= MAIN_PATH_WIDTH / 2 + reach ||
    branches.some((b) => polylineDist(p, b) <= BRANCH_PATH_WIDTH / 2 + reach);
  const nearHouse = (p: Point, margin: number): boolean =>
    houses.some((h) => inHouse(h, p, margin));
  const nearBench = (p: Point, reach: number): boolean =>
    plan.benches.some((b) => dist(b.at, p) < reach);
  const nearPost = (p: Point, reach: number): boolean =>
    signposts.some((s) => dist(s.at, p) < reach);

  // Trees in groups, away from everything else.
  const rnd = createRng(seed + 7);
  const trees: Tree[] = [];
  const centers = Array.from({ length: TREE_GROUPS }, () => {
    const a = rnd() * Math.PI * 2;
    const r = 6 + rnd() * 12;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  });
  for (const c of centers) {
    for (let k = 0; k < 6; k++) {
      const p = { x: c.x + (rnd() - 0.5) * 6, z: c.z + (rnd() - 0.5) * 6 };
      if (
        Math.hypot(p.x, p.z) < plan.radius - 2 &&
        dist(p, gateAt) > 6 &&
        !onPath(p, 0.8) &&
        !nearHouse(p, 1.8) &&
        !nearBench(p, 1.6) &&
        !nearPost(p, POST_CLEAR + TREE_RADIUS + 0.4) &&
        !inCircle(p, plan.pond, 1.2) &&
        !plan.hills.some((h) => inCircle(p, h, 0.8)) &&
        !trees.some((t) => dist(t, p) < 1.6)
      ) {
        trees.push({ ...p, r: TREE_RADIUS, round: trees.length % 3 === 0 });
      }
    }
  }

  // Flowers in patches. No two flowers overlap: every accepted flower keeps
  // the sum of both radii (plus a gap) from all earlier ones.
  const frnd = createRng(seed);
  const flowers: Flower[] = [];
  const species = 4;
  for (let t = 0; flowers.length < FLOWER_COUNT && t < FLOWER_COUNT * 60; t++) {
    const p = {
      x: (frnd() * 2 - 1) * plan.radius,
      z: (frnd() * 2 - 1) * plan.radius,
    };
    const sp = Math.floor(frnd() * species);
    const scale = 0.8 + frnd() * 0.5;
    const r = FLOWER_RADIUS * scale;
    if (
      Math.hypot(p.x, p.z) < plan.radius - 1.2 &&
      Math.sin(p.x * 0.45) * Math.sin(p.z * 0.45 + 1) > 0.05 &&
      !onPath(p, r + 0.3) &&
      !nearHouse(p, r + 0.5) &&
      !nearBench(p, 1) &&
      !nearPost(p, 0.5 + r) &&
      !inCircle(p, plan.pond, r + 0.7) &&
      !plan.hills.some((h) => inCircle(p, h, r + 0.3)) &&
      !trees.some((tr) => dist(tr, p) < tr.r + r + 0.4) &&
      !flowers.some(
        (f) => dist(f, p) < FLOWER_RADIUS * (f.scale + scale) + FLOWER_GAP,
      )
    ) {
      flowers.push({ ...p, species: sp, scale });
    }
  }

  // Ring of bushes with a gap at the glass door.
  const bushes: Point[] = [];
  for (let i = 0; i < BUSH_COUNT; i++) {
    const a = plan.entranceAngle + ((i + 0.5) / BUSH_COUNT) * 2 * Math.PI;
    const off = Math.atan2(
      Math.sin(a - plan.entranceAngle),
      Math.cos(a - plan.entranceAngle),
    );
    if (Math.abs(off) < GATE_GAP) continue;
    bushes.push({
      x: Math.cos(a) * (plan.radius + 0.3),
      z: Math.sin(a) * (plan.radius + 0.3),
    });
  }

  return {
    plan,
    houses,
    mainPath,
    branches,
    gate: { at: gateAt, rotationY: Math.atan2(-e.x, -e.z) },
    start: { x: e.x * (plan.radius - 1.6), z: e.z * (plan.radius - 1.6) },
    signposts,
    trees,
    bushes,
    flowers,
  };
}

/** True when a walker of this radius may stand at `p`. */
export function canStand(
  layout: ParkLayout,
  p: Point,
  radius = WALKER_RADIUS,
): boolean {
  const { plan } = layout;
  return (
    Math.hypot(p.x, p.z) < plan.radius - 0.7 &&
    !inCircle(p, plan.pond, 0.2) &&
    !layout.trees.some((t) => dist(t, p) < t.r + radius) &&
    !layout.houses.some((h) => inHouse(h, p, radius))
  );
}

/** Height of the ground at `p`: 0 off the hills, the dome surface on a hill. */
export function groundHeight(layout: ParkLayout, p: Point): number {
  let y = 0;
  for (const h of layout.plan.hills) {
    const d = dist(p, h) / h.r;
    if (d < 1) y = Math.max(y, h.r * HILL_HEIGHT_RATIO * Math.sqrt(1 - d * d));
  }
  return y;
}

/** Highest ground under a disc of `radius` around `p` (centre and eight rim points). */
export function groundHeightAround(
  layout: ParkLayout,
  p: Point,
  radius: number,
): number {
  let y = groundHeight(layout, p);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    y = Math.max(
      y,
      groundHeight(layout, {
        x: p.x + Math.cos(a) * radius,
        z: p.z + Math.sin(a) * radius,
      }),
    );
  }
  return y;
}

/** Moves from `from` to `want`; when blocked, slides along x or z, or stays. */
export function moveWalker(
  layout: ParkLayout,
  from: Point,
  want: Point,
  radius = WALKER_RADIUS,
): Point {
  return (
    [want, { x: want.x, z: from.z }, { x: from.x, z: want.z }].find((q) =>
      canStand(layout, q, radius),
    ) ?? from
  );
}

/** The house whose door is within reach of the point, or null. */
export function doorNear(
  layout: ParkLayout,
  p: Point,
  reach = 1,
): ParkHouse | null {
  let best: ParkHouse | null = null;
  let bestDist = reach;
  for (const h of layout.houses) {
    const d = dist(p, h.door);
    if (d <= bestDist) {
      best = h;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Direction of a sign arm toward (dx, dz), limited to +-45 degrees around the two
 * directions that face the camera (screen right: -pi/4, screen left: 3pi/4), so the
 * text is never seen edge-on. The side follows the screen x of the target.
 */
export function readableAngle(dx: number, dz: number): number {
  const right = dx - dz >= 0;
  const centre = right ? -Math.PI / 4 : (3 * Math.PI) / 4;
  let d = Math.atan2(dz, dx) - centre;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const lim = Math.PI / 4;
  return centre + Math.max(-lim, Math.min(lim, d));
}

/** Waypoints from the start along the paths to the spot in front of a door (for tests). */
export function routeToHouse(layout: ParkLayout, index: number): Point[] {
  const h = layout.houses[index];
  if (!h) return [];
  const branch = layout.branches[index] ?? [];
  const main = layout.mainPath
    .slice(0, h.anchorStep + 1)
    .filter((p) => dist(p, layout.gate.at) > 2.5);
  // The branch is smoothed over anchor, approach, door: stop at the approach.
  return [layout.start, ...main, ...branch.slice(1, BRANCH_STEPS + 1)];
}

/**
 * Waypoints from any spot to the place in front of a door, along the paths:
 * to the nearest path point, back down the branch it is on, along the main
 * path, then up the branch of the house. Pure: the caller walks it.
 */
export function routeFromTo(
  layout: ParkLayout,
  from: Point,
  index: number,
): Point[] {
  const target = layout.houses[index];
  if (!target) return [];
  const up = (i: number): Point[] =>
    (layout.branches[i] ?? []).slice(1, BRANCH_STEPS + 1);
  // Nearest path point: on the main path, or on a branch (indices 1..BRANCH_STEPS).
  let at: { branch: number | null; k: number } = { branch: null, k: 0 };
  let best = Infinity;
  layout.mainPath.forEach((p, k) => {
    const d = dist(p, from);
    if (d < best) {
      best = d;
      at = { branch: null, k };
    }
  });
  layout.branches.forEach((b, i) =>
    b.slice(1, BRANCH_STEPS + 1).forEach((p, j) => {
      const d = dist(p, from);
      if (d < best) {
        best = d;
        at = { branch: i, k: j + 1 };
      }
    }),
  );
  const out: Point[] = [];
  let mainIndex = at.k;
  if (at.branch !== null) {
    const own = layout.branches[at.branch] ?? [];
    if (at.branch === index) return own.slice(at.k, BRANCH_STEPS + 1);
    const home = layout.houses[at.branch];
    for (let j = at.k; j >= 1; j--) out.push(own[j] as Point);
    mainIndex = home?.anchorStep ?? 0;
  }
  const goal = target.anchorStep;
  const dir = goal >= mainIndex ? 1 : -1;
  for (let i = mainIndex; i !== goal + dir; i += dir)
    out.push(layout.mainPath[i] as Point);
  return [...out, ...up(index)];
}
