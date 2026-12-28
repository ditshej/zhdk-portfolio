import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  SRGBColorSpace,
  type Material,
} from 'three';
import type { Point } from '../../core/actions';
import { NIGHT_TOKENS, PARK } from '../entrance/palette';
import {
  FURNITURE,
  PLANTS,
  ROOM_CENTRE,
  RUG,
  type Furniture,
  type FurnitureId,
  type Sign,
} from './config';
import { glowTexture } from './night';

/** The camera looks along (-1, -1): a board with this yaw faces it. */
const FACE_CAMERA = Math.PI / 4;

const COLORS = {
  rug: 0xf0e0c8,
  rugBorder: 0xf5a3a3,
  sofa: PARK.benchLeg,
  cushion: PARK.benchSeat,
  wood: PARK.trunk,
  woodDark: 0xb98f68,
  board: 0x2a3550,
  screen: 0x9fd3ff,
  beanbag: PARK.pondRim,
  pot: 0xf5a3a3,
  leaf: PARK.bush,
  snacks: [0xffd59a, 0xf5a3a3, 0xffffff],
  books: [0xf5a3a3, 0xffd59a, 0xb6d8f0, 0x6fb593, 0xffffff],
} as const;

const lambert = (color: number) => new MeshLambertMaterial({ color });

/** A box with its foot on the ground at (0, y0, 0) of its parent. */
function box(
  size: readonly [number, number, number],
  at: readonly [number, number, number],
  material: Material,
): Mesh {
  const m = new Mesh(new BoxGeometry(...size), material);
  m.position.set(at[0], at[1] + size[1] / 2, at[2]);
  return m;
}

function cylinder(
  radius: number,
  height: number,
  at: readonly [number, number, number],
  material: Material,
): Mesh {
  const m = new Mesh(
    new CylinderGeometry(radius, radius, height, 14),
    material,
  );
  m.position.set(at[0], at[1] + height / 2, at[2]);
  return m;
}

/** The sign of a piece of furniture or a sign: a tap on it carries this pick id. */
export const pickId = (id: string) => `info:${id}`;

function tagPick(group: Group, id: string) {
  group.userData['pick'] = pickId(id);
  group.name = `info-${id}`;
}

/** Faces local +z towards `to` (a point), so the furniture looks into the room. */
const yawTowards = (from: Point, to: Point) =>
  Math.atan2(to.x - from.x, to.z - from.z);

function snacks(group: Group, x: number, y: number, z: number) {
  COLORS.snacks.forEach((c, i) => {
    const bowl = cylinder(
      0.11,
      0.07,
      [x + (i - 1) * 0.3, y, z],
      lambert(0xffffff),
    );
    group.add(bowl);
    const heap = new Mesh(new SphereGeometry(0.1, 10, 6), lambert(c));
    heap.scale.y = 0.6;
    heap.position.set(x + (i - 1) * 0.3, y + 0.09, z);
    group.add(heap);
  });
}

type Builder = (f: Furniture) => Group;

const BUILDERS: Record<FurnitureId, Builder> = {
  tv(f) {
    const g = new Group();
    g.add(box([f.hx * 2, 0.45, f.hz * 2], [0, 0, 0], lambert(COLORS.wood)));
    g.add(box([1.5, 0.9, 0.08], [0, 0.55, 0], lambert(COLORS.board)));
    const screen = new Mesh(
      new PlaneGeometry(1.36, 0.76),
      new MeshBasicMaterial({ color: COLORS.screen }),
    );
    // The screen looks into the room (local +z).
    screen.position.set(0, 0.55 + 0.45, 0.045);
    g.add(screen);
    g.add(cylinder(0.05, 0.1, [0, 0.45, 0], lambert(COLORS.board)));
    return g;
  },
  shelf(f) {
    const g = new Group();
    // Local +z is the open side; the shelf is as wide as its box is long (hz here).
    const w = f.hz * 2;
    g.add(box([w, 1.6, 0.06], [0, 0, -f.hx + 0.03], lambert(COLORS.wood)));
    for (const x of [-w / 2 + 0.03, w / 2 - 0.03])
      g.add(box([0.06, 1.6, f.hx * 2], [x, 0, 0], lambert(COLORS.wood)));
    for (const y of [0, 0.5, 1.0, 1.55])
      g.add(box([w, 0.05, f.hx * 2], [0, y, 0], lambert(COLORS.wood)));
    let i = 0;
    for (const y of [0.05, 0.55, 1.05]) {
      for (let k = 0; k < 4; k++) {
        const color = COLORS.books[(i + k) % COLORS.books.length] ?? 0xffffff;
        g.add(
          box(
            [0.13, 0.32 + ((i + k) % 3) * 0.04, 0.2],
            [-0.5 + k * 0.28, y, 0],
            lambert(color),
          ),
        );
      }
      i++;
    }
    return g;
  },
  table(f) {
    const g = new Group();
    g.add(box([f.hx * 2, 0.07, f.hz * 2], [0, 0.4, 0], lambert(COLORS.wood)));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        g.add(
          cylinder(
            0.04,
            0.4,
            [sx * (f.hx - 0.1), 0, sz * (f.hz - 0.1)],
            lambert(COLORS.woodDark),
          ),
        );
    snacks(g, 0, 0.47, 0);
    return g;
  },
  sofa(f) {
    const g = new Group();
    const w = f.hx * 2;
    g.add(box([w, 0.3, f.hz * 2], [0, 0.1, 0], lambert(COLORS.sofa)));
    // Back at -z (local), the seat looks along +z.
    g.add(box([w, 0.55, 0.2], [0, 0.3, -f.hz + 0.1], lambert(COLORS.sofa)));
    for (const sx of [-1, 1])
      g.add(
        box(
          [0.2, 0.42, f.hz * 2],
          [sx * (f.hx - 0.1), 0.3, 0],
          lambert(COLORS.sofa),
        ),
      );
    for (const sx of [-0.5, 0.5])
      g.add(
        box([0.3, 0.3, 0.1], [sx, 0.4, -f.hz + 0.3], lambert(COLORS.cushion)),
      );
    for (const sx of [-1, 1])
      g.add(
        box(
          [0.08, 0.1, 0.08],
          [sx * (f.hx - 0.1), 0, f.hz - 0.1],
          lambert(COLORS.woodDark),
        ),
      );
    return g;
  },
  lamp(f) {
    const g = new Group();
    g.add(cylinder(0.2, 0.05, [0, 0, 0], lambert(COLORS.board)));
    g.add(cylinder(0.025, 1.45, [0, 0.05, 0], lambert(COLORS.board)));
    const shade = new Mesh(
      new CylinderGeometry(0.17, 0.25, 0.32, 14),
      new MeshBasicMaterial({ color: NIGHT_TOKENS.warm }),
    );
    shade.position.y = 1.62;
    g.add(shade);
    const light = new PointLight(NIGHT_TOKENS.warm, 4, 5, 1.6);
    light.position.set(0, 1.6, 0);
    g.add(light);
    void f;
    return g;
  },
  beanbag(f) {
    const g = new Group();
    const body = new Mesh(
      new SphereGeometry(f.hx, 16, 12),
      lambert(COLORS.beanbag),
    );
    body.scale.set(1, 0.8, 1);
    body.position.y = f.hx * 0.8 * 0.85;
    g.add(body);
    const top = new Mesh(
      new SphereGeometry(f.hx * 0.55, 12, 8),
      lambert(COLORS.beanbag),
    );
    top.scale.set(1, 0.5, 1);
    top.position.set(0.05, f.hx * 1.45, 0.05);
    g.add(top);
    return g;
  },
};

/** Where each piece looks (towards the middle of the room, TV and sofa towards each other). */
function facingOf(f: Furniture): Point {
  switch (f.id) {
    case 'tv':
      return { x: f.x, z: f.z + 1 };
    case 'sofa':
      return { x: f.x, z: f.z - 1 };
    case 'shelf':
      return { x: f.x + 1, z: f.z };
    default:
      return ROOM_CENTRE;
  }
}

/** The rug, the six pieces of furniture and the plants; a tap on a piece carries `info:<id>`. */
export function buildLivingRoom(): Group {
  const room = new Group();
  room.name = 'living-room';
  const rug = new Group();
  const base = box([RUG.w, 0.03, RUG.d], [0, 0, 0], lambert(COLORS.rugBorder));
  const inner = box(
    [RUG.w - 0.5, 0.034, RUG.d - 0.5],
    [0, 0, 0],
    lambert(COLORS.rug),
  );
  base.userData['flat'] = true;
  inner.userData['flat'] = true;
  rug.add(base, inner);
  rug.position.set(ROOM_CENTRE.x, 0.01, ROOM_CENTRE.z);
  room.add(rug);
  for (const f of FURNITURE) {
    const g = BUILDERS[f.id](f);
    g.position.set(f.x, 0.02, f.z);
    g.rotation.y =
      f.id === 'beanbag' || f.id === 'lamp' || f.id === 'table'
        ? 0
        : yawTowards(f, facingOf(f));
    tagPick(g, f.id);
    room.add(g);
  }
  for (const p of PLANTS) {
    const g = new Group();
    g.add(cylinder(0.2, 0.28, [0, 0, 0], lambert(COLORS.pot)));
    const leaves = new Mesh(
      new SphereGeometry(0.34, 12, 9),
      lambert(COLORS.leaf),
    );
    leaves.position.y = 0.62;
    g.add(leaves);
    g.position.set(p.x, 0, p.z);
    room.add(g);
  }
  return room;
}

const SIGN_HEIGHT = 1.1;
const BOARD = { w: 1.2, h: 0.5 };

function boardTexture(text: string): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 160;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle = '#16224f';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = '#ffcf80';
  c.lineWidth = 8;
  c.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  c.fillStyle = '#ffe6b8';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = 72;
  c.font = `800 ${size}px system-ui, sans-serif`;
  while (c.measureText(text).width > canvas.width - 40 && size > 16) {
    size -= 4;
    c.font = `800 ${size}px system-ui, sans-serif`;
  }
  c.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export interface GlowSign {
  group: Group;
  /** Sets the word on the board (after a language change). */
  setText(text: string): void;
}

/**
 * A glowing sign (night look): a wooden post and a dark blue board with warm lettering that
 * turns towards the camera, and a soft pool of light on the ground. A tap carries `info:<id>`.
 */
export function buildSign(sign: Sign, text: string): GlowSign {
  const group = new Group();
  tagPick(group, sign.id);
  group.position.set(sign.x, 0, sign.z);
  const wood = lambert(COLORS.wood);
  const post = cylinder(0.05, SIGN_HEIGHT, [0, 0, 0], wood);
  const boardMaterial = new MeshBasicMaterial({ color: 0xffffff });
  const board = new Mesh(new PlaneGeometry(BOARD.w, BOARD.h), boardMaterial);
  board.position.z = 0.04;
  const frame = new Mesh(
    new BoxGeometry(BOARD.w + 0.1, BOARD.h + 0.1, 0.05),
    wood,
  );
  const head = new Group();
  head.position.y = SIGN_HEIGHT;
  head.rotation.y = FACE_CAMERA;
  head.add(frame, board);
  const map = glowTexture();
  const pool = new Mesh(
    new PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      color: NIGHT_TOKENS.warm,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: AdditiveBlending,
      ...(map ? { map } : {}),
    }),
  );
  pool.position.y = 0.07;
  pool.userData['flat'] = true;
  group.add(post, head, pool);
  const setText = (value: string) => {
    boardMaterial.map?.dispose();
    boardMaterial.map = boardTexture(value);
    boardMaterial.needsUpdate = true;
  };
  setText(text);
  return { group, setText };
}
