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

/**
 * Things on the top wall: wanted posters (paper), the ship's wheel and the
 * red board (a spot), by column.
 */
export const HUB_WALL: readonly {
  kind: 'poster' | 'wheel' | 'board';
  c: number;
}[] = [
  { kind: 'board', c: 3 },
  { kind: 'poster', c: 5 },
  { kind: 'wheel', c: 7 },
  { kind: 'poster', c: 11 },
];

/** A coloured spot: a sentence in the text box first, then a large card. */
export interface Spot extends Talker {
  /** The one colour of the spot (CSS). */
  color: string;
  tile: Tile;
  say: TranslationKey;
  title: TranslationKey;
  text: TranslationKey;
  /** The card links to the live project (new tab). */
  link?: string;
}

export const SPOT_COLORS = {
  red: '#d8452e',
  yellow: '#f2c230',
  blue: '#2f6fd8',
} as const;

/** Red board on the top wall (stand below it), yellow terminal next to the counter, blue chest by the exit. */
export const HUB_SPOTS: readonly Spot[] = [
  {
    id: 'board',
    color: SPOT_COLORS.red,
    tile: { c: 3, r: 0 },
    tiles: [{ c: 3, r: 0 }],
    say: 'hub.spot.board.say',
    title: 'hub.spot.board.title',
    text: 'hub.spot.board.text',
  },
  {
    id: 'terminal',
    color: SPOT_COLORS.yellow,
    tile: { c: 12, r: 2 },
    tiles: [{ c: 12, r: 2 }],
    say: 'hub.spot.terminal.say',
    title: 'hub.spot.terminal.title',
    text: 'hub.spot.terminal.text',
  },
  {
    id: 'chest',
    color: SPOT_COLORS.blue,
    tile: { c: 9, r: 10 },
    tiles: [{ c: 9, r: 10 }],
    say: 'hub.spot.chest.say',
    title: 'hub.spot.chest.title',
    text: 'hub.spot.chest.text',
    link: 'https://hub.optcg.ch',
  },
];

const furniture = (): Tile[] => [
  ...HUB_SPOTS.map((s) => s.tile).filter((t) => t.r > 0), // the board is in the wall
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
