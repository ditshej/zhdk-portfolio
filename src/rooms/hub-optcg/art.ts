import {
  CanvasTexture,
  ClampToEdgeWrapping,
  NearestFilter,
  SRGBColorSpace,
} from 'three';
import type { Facing } from '../../core/interact';
import { TILE_PX, kindAt, type Tile, type TileGrid } from '../../core/tilegrid';
import {
  HUB_BARRELS,
  HUB_COUNTER,
  HUB_PEOPLE,
  HUB_SPOTS,
  HUB_TABLES,
  SPOT_COLORS,
  HUB_WALL,
  type Person,
} from './config';

/** Four greys (manga look) and the only colours of the room so far: the straw hat. */
export const GREY = {
  black: '#14141a',
  dark: '#55555e',
  light: '#a9a9b2',
  white: '#f2f2f2',
} as const;
const HAT = '#f2c230';
const BAND = '#d8452e';

export type { Facing };

/** Own pixel art: the ghost with a straw hat, 16×16. K black, W white, Y hat, R band, P cheek (grey: only the hat is colour). */
const BODY_BACK = [
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
];
const BODY_FRONT = [
  '..KWWWWWWWWWWK..',
  '..KWWKWWWWKWWK..',
  '..KWWKWWWWKWWK..',
  '..KWPWWWWWWPWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
];
const BODY_LEFT = [
  '..KWWWWWWWWWWK..',
  '..KWKWWWWWWWWK..',
  '..KWKWWWWWWWWK..',
  '..KPWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
];
const BODY_RIGHT = [
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWKWK..',
  '..KWWWWWWWWKWK..',
  '..KWWWWWWWWWPK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
];
const HAT_ROWS = [
  '................',
  '.....KKKKKK.....',
  '....KYYYYYYK....',
  '....KYYYYYYK....',
  '...KRRRRRRRRK...',
  '.KKKKKKKKKKKKKK.',
  'KYYYYYYYYYYYYYYK',
  '.KKKKKKKKKKKKKK.',
];
const FEET = ['..KWWWWWWWWWWK..', '..KKWKKWWKKWKK..'];

const SPRITES: Record<Facing, readonly string[]> = {
  up: [...HAT_ROWS, ...BODY_BACK, ...FEET],
  down: [...HAT_ROWS, ...BODY_FRONT, ...FEET],
  left: [...HAT_ROWS, ...BODY_LEFT, ...FEET],
  right: [...HAT_ROWS, ...BODY_RIGHT, ...FEET],
};

const SPRITE_COLORS: Readonly<Record<string, string>> = {
  K: GREY.black,
  W: GREY.white,
  Y: HAT,
  R: BAND,
  P: GREY.light,
};

function pixelTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** One texture per facing for the ghost. */
export function ghostTextures(): Record<Facing, CanvasTexture> {
  const out = {} as Record<Facing, CanvasTexture>;
  for (const facing of Object.keys(SPRITES) as Facing[]) {
    const canvas = makeCanvas(TILE_PX, TILE_PX);
    const g = canvas.getContext('2d');
    SPRITES[facing].forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const color = SPRITE_COLORS[ch];
        if (!g || !color) return;
        g.fillStyle = color;
        g.fillRect(x, y, 1, 1);
      });
    });
    out[facing] = pixelTexture(canvas);
  }
  return out;
}

type Ctx = CanvasRenderingContext2D;

function drawFloor(g: Ctx, x: number, y: number, c: number, r: number): void {
  g.fillStyle = GREY.white;
  g.fillRect(x, y, TILE_PX, TILE_PX);
  // Boards: a seam every 8 px, shifted per row so the seams do not line up.
  g.fillStyle = GREY.light;
  g.fillRect(x, y + 7, TILE_PX, 1);
  g.fillRect(x, y + 15, TILE_PX, 1);
  const shift = (r % 2) * 8;
  g.fillRect(x + ((shift + 3) % TILE_PX), y, 1, 7);
  g.fillRect(x + ((shift + 11) % TILE_PX), y + 8, 1, 7);
  // A little screentone: sparse dots in a regular pattern.
  g.fillStyle = GREY.light;
  if ((c + r) % 2 === 0) {
    g.fillRect(x + 5, y + 3, 1, 1);
    g.fillRect(x + 13, y + 11, 1, 1);
  }
}

function drawWall(g: Ctx, x: number, y: number, below: boolean): void {
  g.fillStyle = GREY.black;
  g.fillRect(x, y, TILE_PX, TILE_PX);
  g.fillStyle = GREY.dark;
  // Bricks.
  g.fillRect(x, y + 3, TILE_PX, 1);
  g.fillRect(x, y + 9, TILE_PX, 1);
  g.fillRect(x + 7, y, 1, 3);
  g.fillRect(x + 3, y + 4, 1, 5);
  g.fillRect(x + 11, y + 10, 1, 6);
  if (below) {
    // Lit lower edge where the wall meets the floor side.
    g.fillStyle = GREY.light;
    g.fillRect(x, y + 15, TILE_PX, 1);
  }
}

function drawDoor(g: Ctx, x: number, y: number, left: boolean): void {
  g.fillStyle = GREY.light;
  g.fillRect(x, y, TILE_PX, TILE_PX);
  g.fillStyle = GREY.dark;
  for (let i = 0; i < TILE_PX; i += 4) g.fillRect(x, y + i, TILE_PX, 1);
  g.fillStyle = GREY.black;
  g.fillRect(left ? x : x + 15, y, 1, TILE_PX);
  g.fillRect(x, y, TILE_PX, 1);
}

/** The whole room as one picture (16 px per tile). */
export function roomTexture(grid: TileGrid): CanvasTexture {
  const canvas = makeCanvas(grid.cols * TILE_PX, grid.rows * TILE_PX);
  const g = canvas.getContext('2d');
  if (g) {
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const x = c * TILE_PX;
        const y = r * TILE_PX;
        switch (kindAt(grid, c, r)) {
          case 'wall':
            drawWall(g, x, y, kindAt(grid, c, r + 1) !== 'wall');
            break;
          case 'obstacle':
            drawFloor(g, x, y, c, r);
            break;
          case 'door':
            drawDoor(g, x, y, kindAt(grid, c - 1, r) !== 'door');
            break;
          default:
            drawFloor(g, x, y, c, r);
        }
      }
    }
    drawFurniture(g);
  }
  return pixelTexture(canvas);
}

const rect = (
  g: Ctx,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};

/** Screentone: a checkerboard of dots, the manga way to shade. */
function tone(
  g: Ctx,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  g.fillStyle = color;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if ((x + i + y + j) % 2 === 0) g.fillRect(x + i, y + j, 1, 1);
}

function drawTable(g: Ctx, t: Tile): void {
  const x = t.c * TILE_PX;
  const y = t.r * TILE_PX;
  rect(g, GREY.black, x + 1, y + 1, 30, 13);
  rect(g, GREY.light, x + 2, y + 2, 28, 8);
  // Planks.
  rect(g, GREY.dark, x + 2, y + 6, 28, 1);
  rect(g, GREY.dark, x + 10, y + 2, 1, 4);
  rect(g, GREY.dark, x + 21, y + 7, 1, 3);
  // Front edge in shade.
  rect(g, GREY.dark, x + 2, y + 10, 28, 3);
  // Cards: two white ones and a fan.
  for (const [cx, cy] of [
    [6, 3],
    [20, 3],
    [14, 7],
  ] as const) {
    rect(g, GREY.black, x + cx, y + cy, 5, 4);
    rect(g, GREY.white, x + cx + 1, y + cy + 1, 3, 2);
  }
  rect(g, GREY.black, x + 13, y + 3, 1, 1);
  // Shadow on the floor in front of the table.
  tone(g, GREY.dark, x + 2, y + 14, 29, 2);
}

function drawBarrel(g: Ctx, t: Tile): void {
  const x = t.c * TILE_PX;
  const y = t.r * TILE_PX;
  tone(g, GREY.dark, x + 3, y + 14, 12, 2);
  for (let j = 0; j < 15; j++)
    for (let i = 0; i < 15; i++) {
      const d = Math.hypot(i - 7, j - 7);
      if (d > 7.2) continue;
      g.fillStyle =
        d > 6.2
          ? GREY.black
          : d > 4.5
            ? GREY.dark
            : d > 3.5
              ? GREY.black
              : GREY.light;
      g.fillRect(x + 1 + i, y + j, 1, 1);
    }
  // Staves across the lid.
  rect(g, GREY.dark, x + 8, y + 4, 1, 7);
  rect(g, GREY.dark, x + 5, y + 6, 7, 1);
}

function drawCounter(g: Ctx): void {
  const first = HUB_COUNTER[0];
  if (!first) return;
  const x = first.c * TILE_PX;
  const y = first.r * TILE_PX;
  const w = HUB_COUNTER.length * TILE_PX;
  rect(g, GREY.black, x, y + 2, w, 14);
  rect(g, GREY.light, x + 1, y + 3, w - 2, 6);
  rect(g, GREY.dark, x + 1, y + 9, w - 2, 6);
  for (let i = 8; i < w; i += 8) rect(g, GREY.black, x + i, y + 10, 1, 5);
  rect(g, GREY.white, x + 1, y + 3, w - 2, 1);
  // Mugs on the counter.
  for (const mx of [6, 24, 44]) {
    rect(g, GREY.black, x + mx, y + 4, 5, 5);
    rect(g, GREY.white, x + mx + 1, y + 5, 3, 3);
    rect(g, GREY.black, x + mx + 5, y + 5, 1, 3);
  }
}

/** A person, 16×16: head, hair or cap by variant, shirt, cards in hand. */
function drawPerson(g: Ctx, p: Person): void {
  const x = p.tile.c * TILE_PX;
  const y = p.tile.r * TILE_PX;
  const v = p.variant;
  const shirt = v % 2 === 0 ? GREY.dark : GREY.light;
  tone(g, GREY.dark, x + 3, y + 14, 11, 2);
  // Body and arms.
  rect(g, GREY.black, x + 3, y + 8, 10, 7);
  rect(g, shirt, x + 4, y + 9, 8, 5);
  rect(g, GREY.black, x + 6, y + 9, 4, 1);
  // Head.
  rect(g, GREY.black, x + 4, y + 1, 8, 8);
  rect(g, GREY.white, x + 5, y + 3, 6, 5);
  // Eyes look toward `look`; the sideways ones sit closer to that side.
  const dx = p.look === 'right' ? 1 : p.look === 'left' ? -1 : 0;
  rect(g, GREY.black, x + 6 + dx, y + 5, 1, 2);
  rect(g, GREY.black, x + 9 + dx, y + 5, 1, 2);
  // Hair and hats differ per variant.
  if (v === 0) rect(g, GREY.black, x + 5, y + 2, 6, 2);
  if (v === 1) {
    rect(g, GREY.dark, x + 5, y + 2, 6, 2);
    rect(g, GREY.dark, x + 4, y + 3, 1, 5);
    rect(g, GREY.dark, x + 11, y + 3, 1, 5);
  }
  if (v === 2) {
    rect(g, GREY.black, x + 4, y + 1, 8, 3);
    rect(g, GREY.dark, x + 5, y + 2, 6, 1);
    rect(g, GREY.black, x + 3, y + 4, 10, 1);
  }
  if (v === 3) {
    tone(g, GREY.dark, x + 5, y + 2, 6, 2);
    rect(g, GREY.white, x + 7, y + 7, 2, 1);
  }
  // Cards held toward the table.
  if (p.kind === 'player') {
    const cx = p.look === 'right' ? x + 12 : x + 1;
    rect(g, GREY.black, cx, y + 10, 3, 4);
    rect(g, GREY.white, cx + (p.look === 'right' ? 0 : 1), y + 11, 2, 2);
  }
}

function drawBarkeeper(g: Ctx, p: Person): void {
  drawPerson(g, p);
  const x = p.tile.c * TILE_PX;
  const y = p.tile.r * TILE_PX;
  // Bandana and apron.
  rect(g, GREY.black, x + 4, y + 1, 8, 3);
  rect(g, GREY.white, x + 5, y + 2, 2, 1);
  rect(g, GREY.white, x + 8, y + 2, 2, 1);
  rect(g, GREY.white, x + 5, y + 10, 6, 4);
}

/** The red board on the wall: a frame, pinned notes and a heading strip. */
function drawBoard(g: Ctx, x: number, y: number): void {
  rect(g, GREY.black, x + 1, y + 1, 14, 14);
  rect(g, SPOT_COLORS.red, x + 2, y + 2, 12, 12);
  rect(g, GREY.white, x + 3, y + 3, 10, 3);
  rect(g, GREY.white, x + 3, y + 8, 4, 5);
  rect(g, GREY.white, x + 9, y + 8, 4, 5);
  rect(g, GREY.dark, x + 4, y + 4, 8, 1);
  tone(g, GREY.dark, x + 4, y + 10, 2, 2);
  tone(g, GREY.dark, x + 10, y + 10, 2, 2);
  rect(g, GREY.black, x + 5, y + 8, 1, 1);
  rect(g, GREY.black, x + 11, y + 8, 1, 1);
}

/** The yellow terminal: a box with a screen, keys and a stand. */
function drawTerminal(g: Ctx, t: Tile): void {
  const x = t.c * TILE_PX;
  const y = t.r * TILE_PX;
  rect(g, GREY.black, x + 1, y + 1, 14, 11);
  rect(g, SPOT_COLORS.yellow, x + 3, y + 3, 10, 6);
  rect(g, GREY.black, x + 4, y + 4, 4, 1);
  rect(g, GREY.black, x + 4, y + 6, 6, 1);
  rect(g, GREY.light, x + 2, y + 10, 12, 1);
  rect(g, GREY.black, x + 3, y + 12, 10, 3);
  tone(g, GREY.light, x + 4, y + 13, 8, 1);
}

/** The blue chest: wooden body, blue lid and clasp. */
function drawChest(g: Ctx, t: Tile): void {
  const x = t.c * TILE_PX;
  const y = t.r * TILE_PX;
  rect(g, GREY.black, x + 1, y + 3, 14, 12);
  rect(g, SPOT_COLORS.blue, x + 2, y + 4, 12, 4);
  rect(g, GREY.light, x + 2, y + 9, 12, 5);
  tone(g, GREY.dark, x + 2, y + 11, 12, 3);
  rect(g, GREY.black, x + 2, y + 8, 12, 1);
  rect(g, GREY.white, x + 7, y + 7, 2, 3);
  rect(g, GREY.black, x + 8, y + 8, 1, 1);
}

function drawWallItem(
  g: Ctx,
  kind: 'poster' | 'wheel' | 'board',
  c: number,
): void {
  const x = c * TILE_PX;
  const y = 0;
  if (kind === 'board') {
    drawBoard(g, x, y);
    return;
  }
  if (kind === 'poster') {
    rect(g, GREY.black, x + 2, y + 1, 12, 14);
    rect(g, GREY.white, x + 3, y + 2, 10, 12);
    rect(g, GREY.black, x + 4, y + 3, 8, 2);
    // A scribbled face and two lines of text.
    rect(g, GREY.black, x + 6, y + 6, 4, 4);
    rect(g, GREY.light, x + 7, y + 7, 2, 2);
    tone(g, GREY.dark, x + 4, y + 10, 8, 1);
    rect(g, GREY.dark, x + 5, y + 12, 6, 1);
    return;
  }
  // Ship's wheel: ring, hub and eight spokes with handles.
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 16; i++) {
      const d = Math.hypot(i - 7.5, j - 7.5);
      if (d > 4.5 && d <= 5.7) rect(g, GREY.light, x + i, y + j, 1, 1);
      else if (d <= 1.6) rect(g, GREY.white, x + i, y + j, 1, 1);
    }
  rect(g, GREY.light, x + 7, y + 1, 2, 14);
  rect(g, GREY.light, x + 1, y + 7, 14, 2);
  for (const [i, j] of [
    [3, 3],
    [12, 3],
    [3, 12],
    [12, 12],
  ] as const)
    rect(g, GREY.light, x + i, y + j, 1, 1);
}

function drawFurniture(g: Ctx): void {
  for (const w of HUB_WALL) drawWallItem(g, w.kind, w.c);
  drawCounter(g);
  for (const t of HUB_TABLES) drawTable(g, t);
  for (const b of HUB_BARRELS) drawBarrel(g, b);
  for (const sp of HUB_SPOTS) {
    if (sp.id === 'terminal') drawTerminal(g, sp.tile);
    if (sp.id === 'chest') drawChest(g, sp.tile);
  }
  for (const p of HUB_PEOPLE)
    if (p.kind === 'barkeeper') drawBarkeeper(g, p);
    else drawPerson(g, p);
}
