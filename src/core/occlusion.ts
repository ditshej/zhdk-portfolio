import type { Point } from './actions';
import { toLocal, type House } from './garden';

/** Direction from the focus point to the isometric camera (see `placeCamera`). */
export const CAMERA_OFFSET = { x: 10, y: 10, z: 10 } as const;
export const HOUSE_HEIGHT = 2.8;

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
