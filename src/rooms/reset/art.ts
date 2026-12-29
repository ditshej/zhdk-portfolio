import { CanvasTexture, SRGBColorSpace } from 'three';
import {
  ALDIR,
  DWARF,
  HALFLING,
  PASSAGE_HALF_WIDTH,
  RESET_SPOTS,
  ROOM_RADIUS,
  TORCHES,
} from './config';

/** The look "torch night": dark stone, warm painted circles of light, paper layers. */
export const COLORS = {
  background: 0x0a0807,
  centre: '#2b2521',
  mid: '#3b332c',
  wall: '#4c4239',
  rim: '#6a5d4f',
  flame: '#ffd58a',
  coral: '#ff7f6e',
};

/** Side of the floor picture in world units and its resolution. */
export const FLOOR_SIDE = 2 * ROOM_RADIUS + 4;
const FLOOR_PX = 48;
/** The layers: the centre is lowest, then the middle ring, then the wall ring. */
const MID_FROM = 4.8;
const WALL_FROM = 10.2;
/** Size of a figure picture in world units and its resolution. */
export const FIGURE_SIDE = 2.4;
const FIGURE_PX = 256;

type Ctx = CanvasRenderingContext2D;

function canvasTexture(
  size: number,
  draw: (g: Ctx) => void,
): CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;
  draw(g);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Small deterministic random numbers: the stone looks the same on every load. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Floor point (world units) to a pixel of the floor picture. */
const px = (v: number) => (v + FLOOR_SIDE / 2) * FLOOR_PX;

function annulus(g: Ctx, r0: number, r1: number): void {
  g.beginPath();
  g.arc(px(0), px(0), r1 * FLOOR_PX, 0, Math.PI * 2);
  g.arc(px(0), px(0), r0 * FLOOR_PX, 0, Math.PI * 2, true);
  g.closePath();
}

/** Paper layer: a ring with a soft shadow that falls on the lower layer. */
function layer(g: Ctx, r0: number, r1: number, color: string): void {
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.65)';
  g.shadowBlur = 0.55 * FLOOR_PX;
  g.fillStyle = color;
  annulus(g, r0, r1);
  g.fill('evenodd');
  g.restore();
}

function drawFloor(g: Ctx): void {
  const R = ROOM_RADIUS;
  const rnd = random(1094);
  // The lowest layer: the centre.
  g.fillStyle = COLORS.centre;
  g.beginPath();
  g.arc(px(0), px(0), R * FLOOR_PX, 0, Math.PI * 2);
  g.fill();
  layer(g, MID_FROM, R, COLORS.mid);
  layer(g, WALL_FROM, R, COLORS.wall);

  // Stone: speckles and the joints of the wall blocks.
  for (let i = 0; i < 5000; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * R;
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,235,200,0.05)';
    g.beginPath();
    g.arc(
      px(Math.cos(a) * r),
      px(Math.sin(a) * r),
      (0.03 + rnd() * 0.06) * FLOOR_PX,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = 0.04 * FLOOR_PX;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    g.beginPath();
    g.moveTo(px(Math.cos(a) * WALL_FROM), px(Math.sin(a) * WALL_FROM));
    g.lineTo(px(Math.cos(a) * R), px(Math.sin(a) * R));
    g.stroke();
  }
  g.strokeStyle = 'rgba(0,0,0,0.3)';
  for (const r of [MID_FROM + 0.9, 7.4]) {
    g.beginPath();
    g.arc(px(0), px(0), r * FLOOR_PX, 0, Math.PI * 2);
    g.stroke();
  }
  // Rim of the wall.
  g.strokeStyle = COLORS.rim;
  g.lineWidth = 0.12 * FLOOR_PX;
  g.beginPath();
  g.arc(px(0), px(0), (R - 0.06) * FLOOR_PX, 0, Math.PI * 2);
  g.stroke();

  // The big passage: the wall ring is cut through and the way runs on, dark, past the wall.
  const hw = PASSAGE_HALF_WIDTH;
  const top = -R - 2;
  g.fillStyle = COLORS.mid;
  g.fillRect(
    px(-hw),
    px(top),
    2 * hw * FLOOR_PX,
    (-WALL_FROM - top) * FLOOR_PX,
  );
  for (const side of [-1, 1]) {
    const x0 = side * hw;
    const grad = g.createLinearGradient(px(x0), 0, px(x0 - side * 0.7), 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.6)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(
      px(Math.min(x0, x0 - side * 0.7)),
      px(top),
      0.7 * FLOOR_PX,
      (-WALL_FROM - top) * FLOOR_PX,
    );
  }
  const dark = g.createLinearGradient(0, px(-R + 0.5), 0, px(top));
  dark.addColorStop(0, 'rgba(10,8,7,0)');
  dark.addColorStop(1, 'rgba(10,8,7,1)');
  g.fillStyle = dark;
  g.fillRect(
    px(-hw),
    px(top),
    2 * hw * FLOOR_PX,
    (top * -1 - R + 0.5) * FLOOR_PX,
  );

  // The shaft high in the wall: a dark opening with a faint cold light far inside.
  const s = RESET_SPOTS.shaft;
  const glow = g.createRadialGradient(
    px(s.x),
    px(s.z),
    0,
    px(s.x),
    px(s.z),
    s.r * FLOOR_PX,
  );
  glow.addColorStop(0, 'rgba(120,150,175,0.55)');
  glow.addColorStop(0.55, 'rgba(15,14,18,1)');
  glow.addColorStop(1, 'rgba(5,5,6,1)');
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.8)';
  g.shadowBlur = 0.4 * FLOOR_PX;
  g.fillStyle = glow;
  g.beginPath();
  g.arc(px(s.x), px(s.z), s.r * FLOOR_PX, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.strokeStyle = COLORS.rim;
  g.lineWidth = 0.08 * FLOOR_PX;
  g.beginPath();
  g.arc(px(s.x), px(s.z), (s.r + 0.04) * FLOOR_PX, 0, Math.PI * 2);
  g.stroke();

  // Torch brackets: a round iron holder, with a torch or empty.
  for (const t of TORCHES) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.7)';
    g.shadowBlur = 0.2 * FLOOR_PX;
    g.fillStyle = '#251f1b';
    g.beginPath();
    g.arc(px(t.x), px(t.z), 0.36 * FLOOR_PX, 0, Math.PI * 2);
    g.fill();
    g.restore();
    if (t.present) {
      const f = g.createRadialGradient(
        px(t.x),
        px(t.z),
        0,
        px(t.x),
        px(t.z),
        0.3 * FLOOR_PX,
      );
      f.addColorStop(0, '#fff3c4');
      f.addColorStop(0.5, COLORS.flame);
      f.addColorStop(1, '#e8742a');
      g.fillStyle = f;
      g.beginPath();
      g.arc(px(t.x), px(t.z), 0.3 * FLOOR_PX, 0, Math.PI * 2);
      g.fill();
    } else {
      g.strokeStyle = '#0d0a09';
      g.lineWidth = 0.07 * FLOOR_PX;
      g.beginPath();
      g.arc(px(t.x), px(t.z), 0.2 * FLOOR_PX, 0, Math.PI * 2);
      g.stroke();
    }
  }
}

/** The painted floor: layers, stone, passage, shaft, torch brackets. */
export function floorTexture(): CanvasTexture | null {
  return canvasTexture(FLOOR_SIDE * FLOOR_PX, drawFloor);
}

/** Warm circles of light around the torches (painted, not lights); drawn additively over the room. */
export function lightTexture(): CanvasTexture | null {
  return canvasTexture(FLOOR_SIDE * FLOOR_PX, (g) => {
    for (const t of TORCHES) {
      if (!t.present) continue;
      const r = 6.2 * FLOOR_PX;
      const grad = g.createRadialGradient(
        px(t.x),
        px(t.z),
        0,
        px(t.x),
        px(t.z),
        r,
      );
      grad.addColorStop(0, 'rgba(255,170,80,0.5)');
      grad.addColorStop(0.35, 'rgba(255,140,50,0.22)');
      grad.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(px(t.x), px(t.z), r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Draws a paper figure: `body` paints it facing down the picture; the soft shadow is added. */
function figure(body: (g: Ctx, u: number) => void): CanvasTexture | null {
  const u = FIGURE_PX / FIGURE_SIDE;
  return canvasTexture(FIGURE_PX, (g) => {
    g.translate(FIGURE_PX / 2, FIGURE_PX / 2);
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.6)';
    g.shadowBlur = 0.14 * u;
    g.shadowOffsetX = 0.05 * u;
    g.shadowOffsetY = 0.09 * u;
    body(g, u);
    g.restore();
    // A second pass without shadow keeps the paper edges crisp.
    g.shadowColor = 'transparent';
    body(g, u);
  });
}

const blob = (
  g: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  u: number,
) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x * u, y * u, rx * u, ry * u, 0, 0, Math.PI * 2);
  g.fill();
};

const dot = (g: Ctx, x: number, y: number, r: number, c: string, u: number) =>
  blob(g, x, y, r, r, c, u);

/** The ghost from above: white body, coral ring, a small dagger in the hand (it looks down the picture). */
export function ghostTexture(): CanvasTexture | null {
  return figure((g, u) => {
    g.strokeStyle = COLORS.coral;
    g.lineWidth = 0.07 * u;
    g.beginPath();
    g.arc(0, 0, 0.53 * u, 0, Math.PI * 2);
    g.stroke();
    dot(g, 0, 0, 0.4, '#ffffff', u);
    // The dagger: a pale blade, a dark hilt, held in the right hand.
    g.fillStyle = '#dfe6ee';
    g.beginPath();
    g.moveTo(0.5 * u, 0.1 * u);
    g.lineTo(0.56 * u, 0.1 * u);
    g.lineTo(0.53 * u, 0.58 * u);
    g.closePath();
    g.fill();
    g.fillStyle = '#4a3a30';
    g.fillRect(0.46 * u, 0.06 * u, 0.14 * u, 0.05 * u);
    dot(g, 0.53, 0.04, 0.09, '#ffffff', u);
    // Face: two dark petrol eyes and pink cheeks.
    for (const s of [-1, 1]) {
      dot(g, 0.14 * s, 0.17, 0.045, '#1f5c63', u);
      dot(g, 0.24 * s, 0.24, 0.05, '#f5a3a3', u);
    }
  });
}

const OUTLINE = 'rgba(20,14,10,0.55)';

function outlined(g: Ctx, u: number): void {
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.02 * u;
  g.stroke();
}

/** Aldir, half elf: tall, slim, pointed ears. */
export function aldirTexture(): CanvasTexture | null {
  return figure((g, u) => {
    // The long cloak trails behind (up the picture).
    blob(g, 0, -0.18, 0.22, 0.5, '#5d7766', u);
    blob(g, 0, 0.02, 0.32, 0.17, '#6f8a78', u);
    for (const s of [-1, 1]) {
      g.fillStyle = '#e8c9a6';
      g.beginPath();
      g.moveTo(0.14 * s * u, 0.14 * u);
      g.lineTo(0.34 * s * u, 0.05 * u);
      g.lineTo(0.17 * s * u, 0.24 * u);
      g.closePath();
      g.fill();
      outlined(g, u);
    }
    dot(g, 0, 0.2, 0.17, '#e8c9a6', u);
    g.fillStyle = '#d9d9e6';
    g.beginPath();
    g.ellipse(0, 0.14 * u, 0.18 * u, 0.12 * u, 0, Math.PI, Math.PI * 2);
    g.fill();
  });
}

/** The dwarf: broad, with a big beard. */
export function dwarfTexture(): CanvasTexture | null {
  return figure((g, u) => {
    blob(g, 0, 0, 0.64, 0.36, '#8a5a3a', u);
    dot(g, -0.62, 0.08, 0.1, '#e8c9a6', u);
    dot(g, 0.62, 0.08, 0.1, '#e8c9a6', u);
    dot(g, 0, 0.16, 0.25, '#e8c9a6', u);
    blob(g, 0, 0.36, 0.26, 0.2, '#b5562b', u);
    g.fillStyle = '#6a6e75';
    g.beginPath();
    g.ellipse(0, 0.08 * u, 0.26 * u, 0.17 * u, 0, Math.PI, Math.PI * 2);
    g.fill();
  });
}

/** The halfling: small and round. */
export function halflingTexture(): CanvasTexture | null {
  return figure((g, u) => {
    dot(g, 0, 0, 0.36, '#9a7b3f', u);
    dot(g, 0, 0.1, 0.2, '#e8c9a6', u);
    g.fillStyle = '#6b4a2a';
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      dot(g, Math.cos(a) * 0.17, 0.1 + Math.sin(a) * 0.17, 0.07, '#6b4a2a', u);
    }
  });
}

export const COMPANION_ART = [
  { id: 'aldir', spot: ALDIR, texture: aldirTexture },
  { id: 'dwarf', spot: DWARF, texture: dwarfTexture },
  { id: 'halfling', spot: HALFLING, texture: halflingTexture },
] as const;
