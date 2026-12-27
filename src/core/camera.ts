import type { Point } from './actions';

/** Visible world height of the orthographic camera on a landscape screen. */
export const VIEW_SIZE = 14;
/** Tallest view on a portrait screen; the park is about 24 units tall on screen. */
export const MAX_VIEW_HEIGHT = 20;
/** How far the view may reach past the park edge, as a share of the view size. */
export const EDGE_SLACK = 0.1;
/** The ghost stays at least this far (screen units) from the edge of the view. */
const GHOST_INSET = 1;
/** Ground depth on screen: sin of the camera elevation for the offset (1, 1, 1). */
const DEPTH = 1 / Math.sqrt(3);
/** A world height shows on screen this much shorter: cos of the camera elevation. */
const RISE = Math.sqrt(2 / 3);
/** Height of a house with its roof (world units). */
export const HOUSE_HEIGHT = 2.9;
/** Space kept around a house that must stay in view (screen units). */
const KEEP_PAD = 0.5;

export interface View {
  width: number;
  height: number;
}

/** Size of the visible area in world units for a screen aspect ratio (width / height). */
export function viewSize(aspect: number): View {
  const height = Math.min(
    aspect < 1 ? VIEW_SIZE / aspect : VIEW_SIZE,
    MAX_VIEW_HEIGHT,
  );
  return { width: height * aspect, height };
}

/** Floor point to screen units (right, up), relative to the world origin. */
function toScreen(p: Point): { x: number; y: number } {
  return {
    x: (p.x - p.z) * Math.SQRT1_2,
    y: -(p.x + p.z) * Math.SQRT1_2 * DEPTH,
  };
}

function toFloor(s: { x: number; y: number }): Point {
  const a = s.x * Math.SQRT2;
  const b = (-s.y * Math.SQRT2) / DEPTH;
  return { x: (a + b) / 2, z: (b - a) / 2 };
}

/** True when all corners of the view around `focus` lie in the park ellipse widened by `slack`. */
function fits(f: Point, view: View, radius: number, slack: number): boolean {
  const c = toScreen(f);
  const rx = radius + slack * view.width;
  const ry = radius * DEPTH + slack * view.height;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const x = (c.x + (sx * view.width) / 2) / rx;
      const y = (c.y + (sy * view.height) / 2) / ry;
      if (x * x + y * y > 1 + 1e-9) return false;
    }
  return true;
}

/**
 * Share of the view size by which the view around `focus` reaches past the
 * screen bounding box of the round park of this `radius` (the larger of the
 * horizontal and vertical share). 0 means the view lies inside the park.
 * Where the park is pointed (left and right tip on screen) the corners of a
 * view that follows the ghost cannot stay inside the round shape, so the
 * bounding box is the measure.
 */
export function parkOverhang(focus: Point, view: View, radius: number): number {
  const c = toScreen(focus);
  const x = Math.abs(c.x) + view.width / 2 - radius;
  const y = Math.abs(c.y) + view.height / 2 - radius * DEPTH;
  return Math.max(0, x / view.width, y / view.height);
}

/** Floor footprint of a house: the four corners of a box `width` x `depth` turned by `rotationY`. */
export function houseCorners(h: {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotationY: number;
}): Point[] {
  const c = Math.cos(h.rotationY);
  const s = Math.sin(h.rotationY);
  const out: Point[] = [];
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const u = (a * h.width) / 2;
      const v = (b * h.depth) / 2;
      // Rotation about Y as in three.js: x' = x cos + z sin, z' = -x sin + z cos.
      out.push({ x: h.x + u * c + v * s, z: h.z - u * s + v * c });
    }
  return out;
}

/**
 * Moves the view around `focus` the shortest way until the screen box of the
 * floor points `keep` (raised by `HOUSE_HEIGHT`, with a small pad) lies inside
 * it. If the box is larger than the view, it is centred.
 */
export function keepInView(
  focus: Point,
  view: View,
  keep: readonly Point[],
): Point {
  if (keep.length === 0) return focus;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const k of keep) {
    const p = toScreen(k);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y + HOUSE_HEIGHT * RISE);
  }
  minX -= KEEP_PAD;
  maxX += KEEP_PAD;
  minY -= KEEP_PAD;
  maxY += KEEP_PAD;
  const f = toScreen(focus);
  const axis = (c: number, lo: number, hi: number, size: number) =>
    hi - lo >= size
      ? (lo + hi) / 2
      : Math.min(Math.max(c, hi - size / 2), lo + size / 2);
  return toFloor({
    x: axis(f.x, minX, maxX, view.width),
    y: axis(f.y, minY, maxY, view.height),
  });
}

/**
 * Where the camera looks while following `ghost`: the wanted focus, pulled
 * toward the park centre until the view reaches past the park edge by at most
 * `EDGE_SLACK`, but never so far that the ghost leaves the view. Points in
 * `keep` (a house at the ghost's door) take precedence over the park edge.
 */
export function clampFocus(
  wanted: Point,
  ghost: Point,
  view: View,
  radius: number,
  keep: readonly Point[] = [],
): Point {
  let f = wanted;
  if (!fits(f, view, radius, EDGE_SLACK)) {
    if (!fits({ x: 0, z: 0 }, view, radius, EDGE_SLACK)) {
      f = { x: 0, z: 0 };
    } else {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (
          fits(
            { x: wanted.x * mid, z: wanted.z * mid },
            view,
            radius,
            EDGE_SLACK,
          )
        )
          lo = mid;
        else hi = mid;
      }
      f = { x: wanted.x * lo, z: wanted.z * lo };
    }
  }
  // A house at the ghost's door stays fully in view, even past the park edge.
  f = keepInView(f, view, keep);
  // The ghost is always visible: move the view back toward it if needed.
  const g = toScreen(ghost);
  const s = toScreen(f);
  const mx = Math.max(view.width / 2 - GHOST_INSET, 0);
  const my = Math.max(view.height / 2 - GHOST_INSET, 0);
  return toFloor({
    x: Math.min(Math.max(s.x, g.x - mx), g.x + mx),
    y: Math.min(Math.max(s.y, g.y - my), g.y + my),
  });
}
