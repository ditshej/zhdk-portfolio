import type { Point } from './actions';
import { tileOf, type Tile } from './tilegrid';

export type Facing = 'up' | 'down' | 'left' | 'right';

/** Someone who can be talked to. `tiles` are all tiles that count as this person (e.g. the counter in front of the barkeeper). */
export interface Talker {
  id: string;
  tiles: readonly Tile[];
}

const DELTA: Readonly<Record<Facing, Point>> = {
  up: { x: 0, z: -1 },
  down: { x: 0, z: 1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

/** How far in front of the walker's centre the probe point lies (a tile is 1; the walker's half side is 0.3). */
const REACH = 0.8;

/** The tile directly in front of a walker at `pos` that looks in direction `facing`. */
export function tileInFront(pos: Point, facing: Facing): Tile {
  const d = DELTA[facing];
  return tileOf({ x: pos.x + d.x * REACH, z: pos.z + d.z * REACH });
}

/** The person in front of the walker (facing direction), or null. */
export function talkerInFront<T extends Talker>(
  talkers: readonly T[],
  pos: Point,
  facing: Facing,
): T | null {
  const front = tileInFront(pos, facing);
  return (
    talkers.find((t) =>
      t.tiles.some((tile) => tile.c === front.c && tile.r === front.r),
    ) ?? null
  );
}

/**
 * The free tile next to a person from which the walker can talk to them
 * (nearest to `from`), with the direction to look. Null if none is free.
 */
export function approachTile(
  talker: Talker,
  isFree: (t: Tile) => boolean,
  from: Tile,
): { tile: Tile; facing: Facing } | null {
  const options: { tile: Tile; facing: Facing }[] = [];
  for (const t of talker.tiles)
    for (const f of Object.keys(DELTA) as Facing[]) {
      const tile = { c: t.c - DELTA[f].x, r: t.r - DELTA[f].z };
      // Standing at `tile`, looking `f`, the person's tile is in front.
      if (isFree(tile)) options.push({ tile, facing: f });
    }
  options.sort(
    (a, b) =>
      Math.hypot(a.tile.c - from.c, a.tile.r - from.r) -
      Math.hypot(b.tile.c - from.c, b.tile.r - from.r),
  );
  return options[0] ?? null;
}
