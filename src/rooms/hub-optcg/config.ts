import { parseGrid } from '../../core/tilegrid';

/**
 * The room as tiles (16 px each): `#` wall, `.` floor, `X` obstacle, `D` exit door.
 * Empty for now; the `X` blocks are placeholders for the tests (the furniture comes later).
 */
export const HUB_ROWS: readonly string[] = [
  '##############',
  '#............#',
  '#............#',
  '#..XX....XX..#',
  '#............#',
  '#............#',
  '#............#',
  '#..X......X..#',
  '#............#',
  '#............#',
  '#............#',
  '######DD######',
];

export const HUB_GRID = parseGrid(HUB_ROWS);

/** Where the walker stands when entering: just inside the exit door. */
export const HUB_START = { x: 7, z: 9.6 };

/** Room the exit door and the menu entry lead to. */
export const HUB_EXIT_ROOM = 'entrance';
