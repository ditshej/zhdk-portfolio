import type { Point } from './actions';
import { toLocal, type House, type Tree } from './garden';

/** Direction from the focus point to the isometric camera (see `placeCamera`). */
export const CAMERA_OFFSET = { x: 10, y: 10, z: 10 } as const;
export const HOUSE_HEIGHT = 2.8;
/** The crown of a tree: height range and radius (round crown 1.1, cone 1.0 at the base). */
export const CROWN_BOTTOM = 0.9;
export const CROWN_TOP = 3.4;
export const CROWN_RADIUS = 1.1;

/**
 * True when the house stands between the camera and a visitor at `p`.
 * The camera is orthographic, so the line of sight is a ray from the visitor
 * along `CAMERA_OFFSET`. `margin` widens the house by the visitor's size.
 */
export function houseHidesPoint(
  house: House,
  p: Point,
  height = 0.6,
  margin = 0.35,
): boolean {
  const o = toLocal(house, p);
  const tip = toLocal(house, {
    x: p.x + CAMERA_OFFSET.x,
    z: p.z + CAMERA_OFFSET.z,
  });
  const dir = [tip.u - o.u, CAMERA_OFFSET.y, tip.v - o.v] as const;
  const origin = [o.u, height, o.v] as const;
  const min = [-house.depth / 2 - margin, 0, -house.width / 2 - margin];
  const max = [
    house.depth / 2 + margin,
    HOUSE_HEIGHT,
    house.width / 2 + margin,
  ];
  let t0 = 0;
  let t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    const d = dir[i] ?? 0;
    const a = origin[i] ?? 0;
    const lo = min[i] ?? 0;
    const hi = max[i] ?? 0;
    if (d === 0) {
      if (a < lo || a > hi) return false;
      continue;
    }
    const ta = (lo - a) / d;
    const tb = (hi - a) / d;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 > t1) return false;
  }
  return true;
}

/** Indices of the houses that hide the visitor. */
export function hidingHouses(houses: readonly House[], p: Point): number[] {
  return houses.filter((h) => houseHidesPoint(h, p)).map((h) => h.index);
}

/**
 * True when a vertical cylinder (axis at `c`, from `bottom` to `top`, radius `radius`)
 * stands between the camera and a visitor at `p`. The line of sight rises along
 * `CAMERA_OFFSET`. `margin` widens the cylinder by the visitor's size.
 */
export function cylinderHidesPoint(
  c: Point,
  bottom: number,
  top: number,
  radius: number,
  p: Point,
  height = 0.6,
  margin = 0.35,
): boolean {
  // Along the ray (t = height gained) the horizontal position moves by (k t, k t).
  const t0 = Math.max(0, bottom - height);
  const t1 = top - height;
  if (t1 < t0) return false;
  const k = CAMERA_OFFSET.x / CAMERA_OFFSET.y;
  const dx = c.x - p.x;
  const dz = c.z - p.z;
  // Closest approach of the ray to the axis, kept inside the height range.
  const tBest = Math.min(Math.max((dx + dz) / 2 / k, t0), t1);
  const hx = dx - tBest * k;
  const hz = dz - tBest * k;
  return Math.hypot(hx, hz) < radius + margin;
}

/**
 * True when the crown of the tree stands between the camera and a visitor at `p`
 * (a vertical cylinder; the thin trunk hides nobody).
 */
export function treeHidesPoint(
  tree: Tree,
  p: Point,
  height = 0.6,
  margin = 0.35,
): boolean {
  return cylinderHidesPoint(
    tree,
    CROWN_BOTTOM,
    CROWN_TOP,
    CROWN_RADIUS,
    p,
    height,
    margin,
  );
}

/** Height and reach of a signpost (post and arms) for the hiding test. */
export const POST_HEIGHT = 2.6;
export const POST_REACH = 1.1;

/** Indices (in `posts`) of the signposts that hide the visitor. */
export function hidingSignposts(posts: readonly Point[], p: Point): number[] {
  const out: number[] = [];
  posts.forEach((c, i) => {
    if (cylinderHidesPoint(c, 0, POST_HEIGHT, POST_REACH, p)) out.push(i);
  });
  return out;
}

/** Indices (in `trees`) of the trees that hide the visitor. */
export function hidingTrees(trees: readonly Tree[], p: Point): number[] {
  const out: number[] = [];
  trees.forEach((t, i) => {
    if (treeHidesPoint(t, p)) out.push(i);
  });
  return out;
}
