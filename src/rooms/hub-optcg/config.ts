import type { Facing, Talker } from '../../core/interact';
import { parseGrid, type Tile } from '../../core/tilegrid';
import type { TranslationKey } from '../../i18n/types';

const COLS = 14;
const ROWS = 12;

/** A person: where they sit or stand, where they look, and what they say (a text key). */
export interface Person extends Talker {
  kind: 'player' | 'barkeeper';
  /** The tile the body occupies (the barkeeper's `tiles` also include the counter). */
  tile: Tile;
  look: Facing;
  /** Own look: hair, hat, shirt. */
  variant: number;
  textKey: TranslationKey;
}

const player = (
  n: number,
  c: number,
  r: number,
  look: Facing,
  variant: number,
): Person => ({
  id: `player${n}`,
  kind: 'player',
  tile: { c, r },
  tiles: [{ c, r }],
  look,
  variant,
  textKey: `hub.talk.player${n}` as TranslationKey,
});

/** The five tables are two tiles wide; `c`, `r` is the left tile. */
export const HUB_TABLES: readonly Tile[] = [
  { c: 2, r: 5 },
  { c: 9, r: 5 },
  { c: 2, r: 8 },
  { c: 9, r: 8 },
  { c: 6, r: 7 },
];

export const HUB_BARRELS: readonly Tile[] = [
  { c: 1, r: 1 },
  { c: 2, r: 1 },
  { c: 1, r: 2 },
];

/** The counter: four tiles; the barkeeper stands behind it. */
export const HUB_COUNTER: readonly Tile[] = [8, 9, 10, 11].map((c) => ({
  c,
  r: 2,
}));

export const HUB_PEOPLE: readonly Person[] = [
  player(1, 1, 5, 'right', 0),
  player(2, 4, 5, 'left', 1),
  player(3, 8, 5, 'right', 2),
  player(4, 1, 8, 'right', 3),
  player(5, 4, 8, 'left', 0),
  player(6, 11, 8, 'left', 2),
  player(7, 5, 7, 'right', 1),
  player(8, 8, 7, 'left', 3),
  {
    id: 'barkeeper',
    kind: 'barkeeper',
    tile: { c: 10, r: 1 },
    tiles: [{ c: 10, r: 1 }, ...HUB_COUNTER],
    look: 'down',
    variant: 0,
    textKey: 'hub.talk.barkeeper',
  },
];

/** Things on the top wall: wanted posters (paper) and the ship's wheel, by column. */
export const HUB_WALL: readonly { kind: 'poster' | 'wheel'; c: number }[] = [
  { kind: 'poster', c: 3 },
  { kind: 'poster', c: 5 },
  { kind: 'wheel', c: 7 },
  { kind: 'poster', c: 11 },
];

const furniture = (): Tile[] => [
  ...HUB_TABLES.flatMap((t) => [t, { c: t.c + 1, r: t.r }]),
  ...HUB_BARRELS,
  ...HUB_COUNTER,
  ...HUB_PEOPLE.map((p) => p.tile),
];

/**
 * The room as tiles (16 px each): `#` wall, `.` floor, `X` obstacle (tables,
 * counter, barrels, people), `D` exit door.
 */
function buildRows(): string[] {
  const rows = Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) =>
      r === 0 || c === 0 || c === COLS - 1 || r === ROWS - 1 ? '#' : '.',
    ),
  );
  for (const c of [6, 7]) (rows[ROWS - 1] as string[])[c] = 'D';
  for (const t of furniture()) (rows[t.r] as string[])[t.c] = 'X';
  return rows.map((row) => row.join(''));
}

export const HUB_ROWS: readonly string[] = buildRows();

export const HUB_GRID = parseGrid(HUB_ROWS);

/** Where the walker stands when entering: just inside the exit door. */
export const HUB_START = { x: 7, z: 9.6 };

/** Room the exit door and the menu entry lead to. */
export const HUB_EXIT_ROOM = 'entrance';
