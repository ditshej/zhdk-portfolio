import {
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  PlaneGeometry,
  SphereGeometry,
  type Object3D,
} from 'three';
import type { Point } from '../../core/actions';
import {
  HOUSE_DEPTH,
  HOUSE_WIDTH,
  createRng,
  toLocal,
  type Flower,
  type House,
} from '../../core/garden';
import { box, flat, lambert } from '../vorraum/scene';

/** Colours (palette 3g, see docs/element-library.md). */
export const C = {
  grass: 0xbfe3cc,
  grassDark: 0xa6d4b8,
  plant: 0x86c9a6,
  hedge: 0x6fb593,
  sand: 0xf0e0c8,
  sandLight: 0xf3e5d0,
  sky: 0x9cc8e8,
  skyLight: 0xb6d8f0,
  skyPale: 0xdcecf8,
  wood: 0xdcb48c,
  coral: 0xff9f8f,
  coralLight: 0xffc2b4,
  petrol: 0x2e7d82,
} as const;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** A rotated coordinate frame: `a` runs along the axis, `b` across it. */
export class Frame {
  readonly cos: number;
  readonly sin: number;
  /** Y rotation for a box whose local x runs along `a`. */
  readonly rotY: number;
  constructor(
    readonly origin: Point,
    readonly angle: number,
  ) {
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
    this.rotY = -angle;
  }
  /** Y rotation that looks along `a` (for the ghost and the gate). */
  get facing(): number {
    return Math.PI / 2 - this.angle;
  }
  toWorld(a: number, b: number): Point {
    return {
      x: this.origin.x + a * this.cos - b * this.sin,
      z: this.origin.z + a * this.sin + b * this.cos,
    };
  }
  toLocal(p: Point): { a: number; b: number } {
    const dx = p.x - this.origin.x;
    const dz = p.z - this.origin.z;
    return {
      a: dx * this.cos + dz * this.sin,
      b: -dx * this.sin + dz * this.cos,
    };
  }
}

/** The frame whose `a` axis points away from the camera (up on the screen). */
export const upFrame = (origin: Point = { x: 0, z: 0 }) =>
  new Frame(origin, Math.atan2(-1, -1));

/** Distance from a point to a segment. */
export function segDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2;
  const c = Math.min(1, Math.max(0, t));
  return Math.hypot(p.x - (a.x + c * dx), p.z - (a.z + c * dz));
}

export function nearPolyline(p: Point, line: readonly Point[], reach: number) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    if (a && b && segDist(p, a, b) <= reach) return true;
  }
  return false;
}

export interface Circle extends Point {
  r: number;
}
export const inCircle = (p: Point, c: Circle, extra = 0) =>
  dist(p, c) < c.r + extra;

/**
 * A house whose door faces `faceTo`. `House.angle` is the direction of the
 * back wall (away from the door), as in `core/garden.ts`.
 */
export function makeHouse(
  index: number,
  titleKey: string,
  at: Point,
  faceTo: Point,
): House {
  const angle = Math.atan2(at.z - faceTo.z, at.x - faceTo.x);
  const d = { x: Math.cos(angle), z: Math.sin(angle) };
  return {
    titleKey,
    index,
    angle,
    x: at.x,
    z: at.z,
    width: HOUSE_WIDTH,
    depth: HOUSE_DEPTH,
    rotationY: Math.PI / 2 - angle,
    door: {
      x: at.x - (d.x * HOUSE_DEPTH) / 2,
      z: at.z - (d.z * HOUSE_DEPTH) / 2,
    },
    approach: {
      x: at.x - d.x * (HOUSE_DEPTH / 2 + 0.9),
      z: at.z - d.z * (HOUSE_DEPTH / 2 + 0.9),
    },
  };
}

// --- Builders (flat, simple shapes) ---

export function disc(r: number, color: number, p: Point, y: number): Mesh {
  const m = new Mesh(flat(new CircleGeometry(r, 40)), lambert(color));
  m.position.set(p.x, y, p.z);
  return m;
}

export function slab(
  w: number,
  d: number,
  color: number,
  p: Point,
  y: number,
  rotationY = 0,
): Mesh {
  const m = new Mesh(flat(new PlaneGeometry(w, d)), lambert(color));
  m.position.set(p.x, y, p.z);
  m.rotation.y = rotationY;
  return m;
}

/** A strip of path between two points. */
export function strip(
  a: Point,
  b: Point,
  width: number,
  color: number,
  y: number,
): Mesh {
  const len = dist(a, b);
  const m = new Mesh(
    flat(new PlaneGeometry(width, len + 0.01)),
    lambert(color),
  );
  m.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  m.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
  return m;
}

/** A path along a polyline with round joints. */
export function pathLine(
  line: readonly Point[],
  width: number,
  color: number,
  y: number,
): Group {
  const g = new Group();
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    const q = line[i + 1];
    if (!p) continue;
    g.add(disc(width / 2, color, p, y));
    if (q) g.add(strip(p, q, width, color, y));
  }
  return g;
}

/** Smooth a polyline with Catmull-Rom, `steps` points per segment. */
export function smooth(pts: readonly Point[], steps = 6): Point[] {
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

export function tree(p: Point, scale = 1, y = 0, tone = 0): Group {
  const g = new Group();
  const trunk = new Mesh(
    new CylinderGeometry(0.16 * scale, 0.22 * scale, 1.2 * scale, 8),
    lambert(C.wood),
  );
  trunk.position.y = 0.6 * scale;
  const crown = new Mesh(
    new ConeGeometry(1.0 * scale, 2.4 * scale, 8),
    lambert(tone % 2 === 0 ? C.plant : C.hedge),
  );
  crown.position.y = 2.3 * scale;
  g.add(trunk, crown);
  g.position.set(p.x, y, p.z);
  return g;
}

export function roundTree(p: Point, scale = 1, y = 0): Group {
  const g = new Group();
  const trunk = new Mesh(
    new CylinderGeometry(0.18 * scale, 0.24 * scale, 1.4 * scale, 8),
    lambert(C.wood),
  );
  trunk.position.y = 0.7 * scale;
  const crown = new Mesh(
    new SphereGeometry(1.1 * scale, 12, 8),
    lambert(C.plant),
  );
  crown.position.y = 2.1 * scale;
  g.add(trunk, crown);
  g.position.set(p.x, y, p.z);
  return g;
}

export function bush(p: Point, scale = 1, y = 0): Mesh {
  const m = new Mesh(new SphereGeometry(0.6 * scale, 10, 6), lambert(C.hedge));
  m.scale.y = 0.7;
  m.position.set(p.x, y + 0.35 * scale, p.z);
  return m;
}

/** A bench whose seat faces `facing` (Y rotation, local +z). */
export function bench(p: Point, rotationY: number, y = 0): Group {
  const g = new Group();
  const seat = box(1.6, 0.12, 0.5, C.coralLight, 0, 0.45, 0);
  const back = box(1.6, 0.5, 0.1, C.coralLight, 0, 0.8, -0.25);
  const l1 = box(0.1, 0.45, 0.4, C.petrol, -0.65, 0.22, 0);
  const l2 = box(0.1, 0.45, 0.4, C.petrol, 0.65, 0.22, 0);
  g.add(seat, back, l1, l2);
  g.position.set(p.x, y, p.z);
  g.rotation.y = rotationY;
  return g;
}

export function fountain(p: Point, y = 0): Group {
  const g = new Group();
  const basin = new Mesh(
    new CylinderGeometry(2.2, 2.4, 0.5, 32),
    lambert(C.coralLight),
  );
  basin.position.y = 0.25;
  const water = new Mesh(
    flat(new CircleGeometry(1.95, 32)),
    lambert(C.skyLight),
  );
  water.position.y = 0.46;
  const pillar = new Mesh(
    new CylinderGeometry(0.25, 0.35, 1.4, 12),
    lambert(C.coralLight),
  );
  pillar.position.y = 1.0;
  const bowl = new Mesh(
    new CylinderGeometry(0.8, 0.4, 0.3, 16),
    lambert(C.coral),
  );
  bowl.position.y = 1.7;
  const jet = new Mesh(new SphereGeometry(0.3, 10, 8), lambert(C.skyPale));
  jet.position.y = 2.0;
  g.add(basin, water, pillar, bowl, jet);
  g.position.set(p.x, y, p.z);
  return g;
}

/** A round flower bed with a coral rim. */
export function roundBed(p: Point, r: number, y = 0): Group {
  const g = new Group();
  const rim = new Mesh(new CylinderGeometry(r, r, 0.3, 32), lambert(C.coral));
  rim.position.y = 0.15;
  const soil = new Mesh(
    flat(new CircleGeometry(r - 0.12, 32)),
    lambert(0xdcb48c),
  );
  soil.position.y = 0.31;
  g.add(rim, soil);
  g.position.set(p.x, y, p.z);
  return g;
}

/** Wooden planks or a bridge between two points. */
export function bridge(a: Point, b: Point, width: number, y = 0): Group {
  const g = new Group();
  const len = dist(a, b);
  const rot = Math.atan2(b.x - a.x, b.z - a.z);
  const deck = box(width, 0.2, len, C.wood, 0, y + 0.1, 0);
  const rail = (s: number) =>
    box(0.1, 0.5, len, C.petrol, (s * width) / 2, y + 0.45, 0);
  g.add(deck, rail(-1), rail(1));
  g.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
  g.rotation.y = rot;
  return g;
}

/** Random flowers inside a region (seeded: the same picture on every load). */
export function scatter(
  seed: number,
  count: number,
  from: Point,
  to: Point,
  accept: (p: Point) => boolean,
  species = 4,
): Flower[] {
  const rnd = createRng(seed);
  const out: Flower[] = [];
  for (let t = 0; out.length < count && t < count * 60; t++) {
    const p = {
      x: from.x + rnd() * (to.x - from.x),
      z: from.z + rnd() * (to.z - from.z),
    };
    const s = Math.floor(rnd() * species);
    const scale = 0.8 + rnd() * 0.5;
    if (accept(p)) out.push({ ...p, species: s, scale });
  }
  return out;
}

export function addAll(root: Object3D, items: Object3D[]): void {
  for (const i of items) root.add(i);
}

/** A hedge (or wall) between two points. */
export function hedgeLine(
  a: Point,
  b: Point,
  color: number = C.hedge,
  h = 0.7,
): Mesh {
  const len = dist(a, b);
  return box(
    len,
    h,
    0.8,
    color,
    (a.x + b.x) / 2,
    h / 2,
    (a.z + b.z) / 2,
    -Math.atan2(b.z - a.z, b.x - a.x),
  );
}

/** Flowers in a rectangle of a frame (a along, b across). */
export function scatterIn(
  f: Frame,
  seed: number,
  count: number,
  a: [number, number],
  b: [number, number],
  accept: (p: Point, l: { a: number; b: number }) => boolean,
  species = 4,
): Flower[] {
  const rnd = createRng(seed);
  const out: Flower[] = [];
  for (let t = 0; out.length < count && t < count * 60; t++) {
    const l = {
      a: a[0] + rnd() * (a[1] - a[0]),
      b: b[0] + rnd() * (b[1] - b[0]),
    };
    const p = f.toWorld(l.a, l.b);
    const sp = Math.floor(rnd() * species);
    const scale = 0.8 + rnd() * 0.5;
    if (accept(p, l)) out.push({ ...p, species: sp, scale });
  }
  return out;
}

/** True when a point lies in a house footprint (with a margin). */
export function nearHouses(
  houses: readonly House[],
  p: Point,
  margin = 0.6,
): boolean {
  return houses.some((h) => {
    const l = toLocal(h, p);
    return (
      Math.abs(l.u) < h.depth / 2 + margin &&
      Math.abs(l.v) < h.width / 2 + margin
    );
  });
}
