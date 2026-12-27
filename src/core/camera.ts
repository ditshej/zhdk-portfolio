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

/** Seconds the camera takes to blend a house in or out of view. */
export const KEEP_BLEND_TIME = 1.4;
/** Rate (per second) at which the focus follows its goal. */
const FOLLOW_RATE = 8;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The camera focus. It follows the wanted point (the ghost) and, when a house
 * must stay in view, blends toward the focus that shows the house instead of
 * jumping there: the blend weight rises and falls over `KEEP_BLEND_TIME`.
 * Pure: no DOM, no WebGL.
 */
export class CameraRig {
  focus: Point = { x: 0, z: 0 };
  wanted: Point = { x: 0, z: 0 };
  private bounds: number | null = null;
  private keep: readonly Point[] = [];
  private keepActive = false;
  private blend = 0;
  /** Largest focus change of one step, per 1/60 s (for tests), since the last reset. */
  maxStep = 0;

  constructor(
    private view: View,
    private readonly blendTime = KEEP_BLEND_TIME,
  ) {}

  reset(): void {
    this.focus = { x: 0, z: 0 };
    this.wanted = { x: 0, z: 0 };
    this.bounds = null;
    this.keep = [];
    this.keepActive = false;
    this.blend = 0;
    this.maxStep = 0;
  }

  setView(view: View): void {
    this.view = view;
  }

  setBounds(radius: number | null): void {
    this.bounds = radius;
  }

  /** The house points to keep in view, or null to let go. The release blends out. */
  setKeep(points: readonly Point[] | null): void {
    if (points) {
      this.keep = points;
      this.keepActive = true;
    } else {
      this.keepActive = false;
    }
  }

  /** Where the focus would settle now. */
  goal(): Point {
    const w = this.wanted;
    if (this.bounds === null) return w;
    const plain = clampFocus(w, w, this.view, this.bounds);
    if (this.blend <= 0 || this.keep.length === 0) return plain;
    const kept = clampFocus(w, w, this.view, this.bounds, this.keep);
    const k = smooth(this.blend);
    return {
      x: plain.x + (kept.x - plain.x) * k,
      z: plain.z + (kept.z - plain.z) * k,
    };
  }

  /** Jumps to the goal (room start, teleport). */
  snap(): void {
    this.blend = this.keepActive ? 1 : 0;
    this.focus = this.goal();
  }

  step(dt: number): void {
    const dir = this.keepActive ? 1 : -1;
    this.blend = Math.min(
      1,
      Math.max(0, this.blend + (dir * dt) / this.blendTime),
    );
    if (this.blend === 0 && !this.keepActive) this.keep = [];
    const g = this.goal();
    const f = 1 - Math.exp(-FOLLOW_RATE * dt);
    const next = {
      x: this.focus.x + (g.x - this.focus.x) * f,
      z: this.focus.z + (g.z - this.focus.z) * f,
    };
    if (dt > 0) {
      const moved = Math.hypot(next.x - this.focus.x, next.z - this.focus.z);
      this.maxStep = Math.max(this.maxStep, (moved * (1 / 60)) / dt);
    }
    this.focus = next;
  }
}
