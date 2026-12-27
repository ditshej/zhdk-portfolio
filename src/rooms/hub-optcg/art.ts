import {
  CanvasTexture,
  ClampToEdgeWrapping,
  NearestFilter,
  SRGBColorSpace,
} from 'three';
import { TILE_PX, kindAt, type TileGrid } from '../../core/tilegrid';

/** Four greys (manga look) and the only colours of the room so far: the straw hat. */
export const GREY = {
  black: '#14141a',
  dark: '#55555e',
  light: '#a9a9b2',
  white: '#f2f2f2',
} as const;
const HAT = '#f2c230';
const BAND = '#d8452e';
const CHEEK = '#e9a1a1';

export type Facing = 'up' | 'down' | 'left' | 'right';

/** Own pixel art: the ghost with a straw hat, 16×16. K black, W white, Y hat, R band, P cheek. */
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
  P: CHEEK,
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

function drawObstacle(g: Ctx, x: number, y: number): void {
  drawFloor(g, x, y, 0, 0);
  g.fillStyle = GREY.black;
  g.fillRect(x + 1, y + 1, 14, 14);
  g.fillStyle = GREY.dark;
  g.fillRect(x + 2, y + 2, 12, 12);
  g.fillStyle = GREY.light;
  // Crate lid and cross.
  g.fillRect(x + 2, y + 2, 12, 2);
  g.fillRect(x + 7, y + 4, 2, 10);
  g.fillStyle = GREY.black;
  g.fillRect(x + 2, y + 4, 12, 1);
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
            drawObstacle(g, x, y);
            break;
          case 'door':
            drawDoor(g, x, y, kindAt(grid, c - 1, r) !== 'door');
            break;
          default:
            drawFloor(g, x, y, c, r);
        }
      }
    }
  }
  return pixelTexture(canvas);
}
