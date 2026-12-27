import type { Point } from './actions';
import { MinHeap } from './heap';

export interface PathOptions {
  /** Radius of the square area (around the origin) that is searched. */
  radius: number;
  /** Grid cell size in world units. */
  cell?: number;
}

const DEFAULT_CELL = 0.4;
/** Spacing of the samples of the line-of-sight test. */
const SAMPLE = 0.15;

interface Node {
  i: number;
  j: number;
  g: number;
  parent: Node | null;
}

/** True when the straight line from `a` to `b` stays on standable ground. */
export function lineClear(
  standable: (p: Point) => boolean,
  a: Point,
  b: Point,
): boolean {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(d / SAMPLE));
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    if (!standable({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }))
      return false;
  }
  return true;
}

/**
 * Path from `from` to `to` around obstacles: A* on a grid (8 neighbours, no
 * corner cutting), then pulled straight where the line of sight is free.
 * If `to` cannot be stood on or reached, the path ends at the reachable grid
 * point nearest to `to`. Returns waypoints without `from`; empty when already there.
 * Pure: `standable` says where the walker may stand.
 */
export function findPath(
  standable: (p: Point) => boolean,
  from: Point,
  to: Point,
  options: PathOptions,
): Point[] {
  const cell = options.cell ?? DEFAULT_CELL;
  if (standable(to) && lineClear(standable, from, to)) return [to];

  const half = Math.ceil(options.radius / cell);
  const size = 2 * half + 1;
  const toCell = (v: number) => Math.round(v / cell);
  const center = (i: number, j: number): Point => ({
    x: i * cell,
    z: j * cell,
  });
  const inside = (i: number, j: number) =>
    Math.abs(i) <= half && Math.abs(j) <= half;
  const key = (i: number, j: number) => (i + half) * size + (j + half);

  const start = { i: toCell(from.x), j: toCell(from.z) };
  const goal = { i: toCell(to.x), j: toCell(to.z) };
  const walkable = new Map<number, boolean>();
  const ok = (i: number, j: number): boolean => {
    if (!inside(i, j)) return false;
    const k = key(i, j);
    let v = walkable.get(k);
    if (v === undefined) {
      v = standable(center(i, j));
      walkable.set(k, v);
    }
    return v;
  };
  const heuristic = (i: number, j: number) =>
    Math.hypot(i - goal.i, j - goal.j) * cell;

  // Open list as a binary heap. A better route to a cell is pushed again; the
  // stale entry is skipped when popped (lazy deletion, via `closed`).
  const first: Node = { i: start.i, j: start.j, g: 0, parent: null };
  const open = new MinHeap<Node>();
  open.push(first, heuristic(start.i, start.j));
  const best = new Map<number, number>([[key(start.i, start.j), 0]]);
  const closed = new Set<number>();
  let reached: Node | null = null;
  // Closest node to the target so far, for targets that cannot be reached.
  let nearest: Node = first;
  let nearestH = heuristic(start.i, start.j);

  while (open.size > 0) {
    const cur = open.pop() as Node;
    const ck = key(cur.i, cur.j);
    if (closed.has(ck)) continue;
    closed.add(ck);
    const h = heuristic(cur.i, cur.j);
    if (h < nearestH) {
      nearest = cur;
      nearestH = h;
    }
    if (cur.i === goal.i && cur.j === goal.j) {
      reached = cur;
      break;
    }
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (di === 0 && dj === 0) continue;
        const ni = cur.i + di;
        const nj = cur.j + dj;
        if (!ok(ni, nj) || closed.has(key(ni, nj))) continue;
        // No cutting of corners: both neighbours of a diagonal step must be free.
        if (
          di !== 0 &&
          dj !== 0 &&
          !(ok(cur.i + di, cur.j) && ok(cur.i, cur.j + dj))
        )
          continue;
        const g = cur.g + (di !== 0 && dj !== 0 ? Math.SQRT2 : 1) * cell;
        const nk = key(ni, nj);
        if (g >= (best.get(nk) ?? Infinity)) continue;
        best.set(nk, g);
        open.push({ i: ni, j: nj, g, parent: cur }, g + heuristic(ni, nj));
      }
  }

  const end = reached ?? nearest;
  const cells: Point[] = [];
  for (let n: Node | null = end; n; n = n.parent) cells.push(center(n.i, n.j));
  cells.reverse();
  cells.shift(); // the start cell: the walker is already there
  const exact = reached && standable(to) ? [to] : [];
  if (reached && exact.length) cells.pop();
  const points = [...cells, ...exact];
  if (points.length === 0) return [];

  // Pull the path straight wherever the line of sight is free.
  const out: Point[] = [];
  let anchor = from;
  let k = 0;
  while (k < points.length) {
    let far = k;
    for (let m = points.length - 1; m > k; m--) {
      if (lineClear(standable, anchor, points[m] as Point)) {
        far = m;
        break;
      }
    }
    const p = points[far] as Point;
    out.push(p);
    anchor = p;
    k = far + 1;
  }
  return out;
}
