import type { Point } from './actions';

/** One tile position: column and row. Tile (c, r) covers x in [c, c+1) and z in [r, r+1). */
export interface Tile {
  c: number;
  r: number;
}

/** Tiles of the handheld view: 10 × 9 tiles of 16 px = 160 × 144 game pixels. */
export const VIEW_COLS = 10;
export const VIEW_ROWS = 9;
export const TILE_PX = 16;
/** Half the side of the walker's square (tile units). */
export const TILE_WALKER_HALF = 0.3;

export type TileKind = 'floor' | 'wall' | 'obstacle' | 'door';

export interface TileGrid {
  cols: number;
  rows: number;
  kinds: readonly TileKind[];
}

const KIND_OF: Readonly<Record<string, TileKind>> = {
  '.': 'floor',
  '#': 'wall',
  X: 'obstacle',
  D: 'door',
};

/** Builds a grid from rows of text: `.` floor, `#` wall, `X` obstacle, `D` exit door. */
export function parseGrid(rows: readonly string[]): TileGrid {
  const cols = rows[0]?.length ?? 0;
  const kinds: TileKind[] = [];
  for (const row of rows) {
    if (row.length !== cols) throw new Error('Grid rows differ in length');
    for (const ch of row) {
      const kind = KIND_OF[ch];
      if (!kind) throw new Error(`Unknown tile character: ${ch}`);
      kinds.push(kind);
    }
  }
  return { cols, rows: rows.length, kinds };
}

export function kindAt(grid: TileGrid, c: number, r: number): TileKind {
  if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) return 'wall';
  return grid.kinds[r * grid.cols + c] ?? 'wall';
}

/** Floors and doors can be walked on; walls and obstacles cannot. */
export function isFree(grid: TileGrid, c: number, r: number): boolean {
  const k = kindAt(grid, c, r);
  return k === 'floor' || k === 'door';
}

export const tileOf = (p: Point): Tile => ({
  c: Math.floor(p.x),
  r: Math.floor(p.z),
});

export const tileCenter = (t: Tile): Point => ({ x: t.c + 0.5, z: t.r + 0.5 });

/** True when a square walker of half side `half` centred at `p` touches no wall or obstacle. */
export function canStandAt(
  grid: TileGrid,
  p: Point,
  half = TILE_WALKER_HALF,
): boolean {
  const c0 = Math.floor(p.x - half);
  const c1 = Math.floor(p.x + half);
  const r0 = Math.floor(p.z - half);
  const r1 = Math.floor(p.z + half);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) if (!isFree(grid, c, r)) return false;
  return true;
}

/** Moves from `from` to `want`; when blocked, slides along x or z, or stays. */
export function moveInGrid(
  grid: TileGrid,
  from: Point,
  want: Point,
  half = TILE_WALKER_HALF,
): Point {
  return (
    [want, { x: want.x, z: from.z }, { x: from.x, z: want.z }].find((q) =>
      canStandAt(grid, q, half),
    ) ?? from
  );
}

const NEIGHBOURS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Shortest path over free tiles (4 neighbours, breadth first) from `from` to
 * `to`. Walls and obstacles are never crossed. If `to` is blocked or cannot
 * be reached, the path ends at the reachable tile nearest to `to`. The result
 * has no `from`; it is empty when the walker is already at the best tile.
 */
export function findTilePath(grid: TileGrid, from: Tile, to: Tile): Tile[] {
  const index = (t: Tile) => t.r * grid.cols + t.c;
  const prev = new Map<number, Tile | null>([[index(from), null]]);
  const queue: Tile[] = [from];
  let best = from;
  let bestDist = Math.hypot(to.c - from.c, to.r - from.r);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] as Tile;
    const d = Math.hypot(to.c - cur.c, to.r - cur.r);
    // Nearest to the target wins; the earlier found (shorter way) wins a tie.
    if (d < bestDist - 1e-9) {
      best = cur;
      bestDist = d;
    }
    if (cur.c === to.c && cur.r === to.r) break;
    for (const [dc, dr] of NEIGHBOURS) {
      const next = { c: cur.c + dc, r: cur.r + dr };
      if (!isFree(grid, next.c, next.r) || prev.has(index(next))) continue;
      prev.set(index(next), cur);
      queue.push(next);
    }
  }
  const path: Tile[] = [];
  for (
    let t: Tile | null = best;
    t && !(t.c === from.c && t.r === from.r);
    t = prev.get(index(t)) ?? null
  )
    path.push(t);
  return path.reverse();
}

/** Waypoints (tile centres) for a walker at `from` going to the point `to`. */
export function walkTiles(grid: TileGrid, from: Point, to: Point): Point[] {
  const start = tileOf(from);
  const path = findTilePath(grid, start, tileOf(to));
  const pts = path.map(tileCenter);
  // Move to the middle of the own tile first, so turning corners cannot clip a wall.
  const own = tileCenter(start);
  if (path.length > 0 && Math.hypot(own.x - from.x, own.z - from.z) > 0.05)
    pts.unshift(own);
  return pts;
}

/**
 * Where the camera looks (tile units): the walker, but the view of
 * `viewCols × viewRows` tiles stays inside the room. A room smaller than the
 * view is centred. The result is rounded to whole game pixels (sharp picture).
 */
export function cameraFocusFor(
  grid: Pick<TileGrid, 'cols' | 'rows'>,
  p: Point,
  viewCols = VIEW_COLS,
  viewRows = VIEW_ROWS,
  tilePx = TILE_PX,
): Point {
  const axis = (v: number, size: number, view: number) => {
    if (size <= view) return size / 2;
    const clamped = Math.min(Math.max(v, view / 2), size - view / 2);
    // 1/2 pixel steps from the view centre keep the picture on whole pixels.
    return Math.round(clamped * tilePx) / tilePx;
  };
  return {
    x: axis(p.x, grid.cols, viewCols),
    z: axis(p.z, grid.rows, viewRows),
  };
}

/** Whole number of screen pixels per game pixel that fits the window (at least 1). */
export function pixelScale(
  width: number,
  height: number,
  viewW = VIEW_COLS * TILE_PX,
  viewH = VIEW_ROWS * TILE_PX,
): number {
  return Math.max(1, Math.floor(Math.min(width / viewW, height / viewH)));
}
