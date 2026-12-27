import type { Point } from '../../core/actions';
import { C, floorLamp, lowboard, plant, snacks, sofa, tv } from '../_proto/kit';
import { PARK } from '../entrance/palette';
import { buildHouse } from '../entrance/scene';
import type { GardenKit, GardenSpec } from './kit';

const FLOOR = 0.07; // floor tiles lie above the park flowers (0.05), below the ghost shadow (0.12)
const HW = 5; // half width of the room (x)
const HD = 3.5; // half depth of the room (z)

/** Same furniture in every variant: kitchenette, island, lounge corner. */
function furnish(k: GardenKit, opts: { kitchen?: boolean } = {}): void {
  const kitchen = opts.kitchen ?? true;
  if (kitchen) {
    k.box([0.8, 0.95, 3.2], [-4.45, FLOOR, 0.9], C.white, { solid: true });
    k.box([0.95, 0.07, 3.4], [-4.45, 0.95 + FLOOR, 0.9], C.wood);
    k.cyl(0.18, 0.12, [-4.45, 1.02 + FLOOR, 1.6], C.petrolDark);
    snacks(k, -4.45, 1.02 + FLOOR, 2.1);
    snacks(k, -4.45, 1.02 + FLOOR, 0.0);
    k.box([0.45, 0.9, 1.3], [-4.7, 1.9 + FLOOR, 1.8], C.wood);
  }
  k.box([2.4, 0.95, 0.9], [-1.9, FLOOR, 0.8], C.coralLight, { solid: true });
  k.box([2.6, 0.07, 1.05], [-1.9, 0.95 + FLOOR, 0.8], C.white);
  snacks(k, -1.9, 1.02 + FLOOR, 0.8);
  for (const z of [-0.2, 0.8, 1.8]) {
    k.cyl(0.22, 0.04, [-0.55, 0.62 + FLOOR, z], C.petrol, { solid: true });
    k.cyl(0.04, 0.62, [-0.55, FLOOR, z], C.petrolDark);
  }
  k.flat(3.8, 3, 2.4, 0.9, C.coral, FLOOR + 0.02);
  const lift = new Set<unknown>();
  const before = k.root.children.length;
  sofa(k, 2.4, 2.3, 3, C.petrol, 'south');
  lowboard(k, 2.4, -0.3, 2.6, 0.5, C.white);
  tv(k, 2.4, -0.3, 'north', 1.2, C.petrolDark);
  k.box([1.2, 0.3, 0.8], [2.4, FLOOR, 1.0], C.wood, { solid: true });
  snacks(k, 2.4, 0.3 + FLOOR, 1.0);
  plant(k, 4.4, 2.9, 1.1);
  floorLamp(k, 4.0, -0.9, C.coralLight);
  // Lift everything added by the helpers onto the floor.
  k.root.children.slice(before).forEach((o) => {
    if (!lift.has(o)) o.position.y += FLOOR;
  });
}

const wallColor = PARK.houseWall;
const capColor = PARK.houseTop;

/** Back walls (west x, north z) as thick house walls with cap and light inner panel. */
function backWalls(
  k: GardenKit,
  h = 2.9,
  opts: { windows?: boolean } = {},
): void {
  k.box([0.35, h, 2 * HD + 0.35], [-HW - 0.175, 0, 0], wallColor, {
    solid: true,
  });
  k.box([2 * HW + 0.35, h, 0.35], [-0.175, 0, -HD - 0.175], wallColor, {
    solid: true,
  });
  k.box([0.5, 0.14, 2 * HD + 0.5], [-HW - 0.175, h, 0], capColor);
  k.box([2 * HW + 0.5, 0.14, 0.5], [-0.175, h, -HD - 0.175], capColor);
  k.box([0.06, h - 0.2, 2 * HD], [-HW + 0.03, FLOOR, 0], C.sky);
  k.box([2 * HW, h - 0.2, 0.06], [0, FLOOR, -HD + 0.03], C.skyPale);
  k.box([0.1, 0.2, 2 * HD], [-HW + 0.05, FLOOR, 0], C.petrolDark);
  k.box([2 * HW, 0.2, 0.1], [0, FLOOR, -HD + 0.05], C.petrolDark);
  if (opts.windows) {
    for (const x of [-2.4, 2.4]) windowOn(k, x, -HD, 'x');
    windowOn(k, 0, -HD, 'x', 0.001);
    for (const z of [-1.4, 1.8]) windowOn(k, -HW, z, 'z');
  }
}

function windowOn(
  k: GardenKit,
  x: number,
  z: number,
  along: 'x' | 'z',
  skip = 0,
): void {
  if (skip) return;
  const s = (a: number, b: number): [number, number, number] =>
    along === 'x' ? [a, b, 0.4] : [0.4, b, a];
  k.box(s(1.8, 1.5), [x, 1.0 + FLOOR, z - (along === 'x' ? 0.18 : 0)], C.white);
  k.box(
    s(1.6, 1.3),
    [
      x + (along === 'z' ? 0.01 : 0),
      1.1 + FLOOR,
      z - (along === 'x' ? 0.18 : 0),
    ],
    C.glass,
    { emissive: true },
  );
  k.box(
    s(0.07, 1.3),
    [x, 1.1 + FLOOR, z - (along === 'x' ? 0.18 : 0)],
    C.white,
  );
}

/** A white door frame (open) at the east edge, z centred. */
function doorFrame(k: GardenKit, x: number, z: number, h = 2.3): void {
  for (const dz of [-1.05, 1.05]) k.box([0.2, h, 0.2], [x, 0, z + dz], C.white);
  k.box([0.22, 0.2, 2.5], [x, h, z], C.white);
}

/** A kerb: low wall in the house colour with a light cap. */
function kerb(
  k: GardenKit,
  size: [number, number],
  at: [number, number],
  h = 0.5,
  gap?: { z?: number; x?: number; w: number },
): void {
  const alongZ = size[1] > size[0];
  const pieces: [number, number, number, number][] = []; // cx, cz, w, d
  if (alongZ) {
    const g = gap?.z ?? 0;
    const w = gap?.w ?? 0;
    const lo = at[1] - size[1] / 2;
    const hi = at[1] + size[1] / 2;
    if (gap) {
      pieces.push([at[0], (lo + g - w / 2) / 2, size[0], g - w / 2 - lo]);
      pieces.push([at[0], (hi + g + w / 2) / 2, size[0], hi - g - w / 2]);
    } else pieces.push([at[0], at[1], size[0], size[1]]);
  } else {
    const g = gap?.x ?? 0;
    const w = gap?.w ?? 0;
    const lo = at[0] - size[0] / 2;
    const hi = at[0] + size[0] / 2;
    if (gap) {
      pieces.push([(lo + g - w / 2) / 2, at[1], g - w / 2 - lo, size[1]]);
      pieces.push([(hi + g + w / 2) / 2, at[1], hi - g - w / 2, size[1]]);
    } else pieces.push([at[0], at[1], size[0], size[1]]);
  }
  for (const [cx, cz, w, d] of pieces) {
    k.box([w, h, d], [cx, 0, cz], wallColor, { solid: true });
    k.box([w + 0.1, 0.1, d + 0.1], [cx, h, cz], capColor);
  }
}

const P = (x: number, z: number): Point => ({ x, z });

/** 1 Cutaway: house 4 from outside, front and east walls cut away (doll house). */
export const garden1: GardenSpec = {
  room: { w: 10, d: 7 },
  clear: { x: 0, z: 0, w: 11.2, d: 8.2 },
  start: P(6.2, 0),
  build(k) {
    k.box([2 * HW + 0.7, FLOOR, 2 * HD + 0.7], [0, 0, 0], capColor);
    k.tiles({ x: 0, z: 0, w: 2 * HW, d: 2 * HD }, FLOOR + 0.003);
    backWalls(k, 3.0, { windows: true });
    // Chimney and a cut roof edge on top of the back walls.
    k.box([0.9, 1.5, 0.9], [-3.8, 3.1, -2.8], capColor);
    k.box([1.0, 0.12, 1.0], [-3.8, 4.6, -2.8], PARK.door);
    kerb(k, [0.3, 2 * HD + 0.6], [HW + 0.15, 0], 0.5, { z: 0, w: 2.4 });
    kerb(k, [2 * HW + 0.6, 0.3], [0.15, HD + 0.15], 0.5);
    doorFrame(k, HW + 0.15, 0);
    for (const s of [-1, 1])
      k.box([1, 0.14, 0.6], [HW + 0.6, 0, s * 1.6], capColor);
    k.path([P(8, 0), P(HW + 0.9, 0)], 1.8);
    furnish(k);
    // Garden all around: park trees, bushes, flowers up to the plinth.
    k.tree(-6.6, 0.4, true);
    k.tree(-2.4, -5.6, false);
    k.tree(4.2, -5.4, true);
    k.tree(7.6, 4.8, false);
    k.tree(-6.4, 5.6, true);
    for (const [x, z] of [
      [-1, 5.1],
      [3, 5.4],
      [6.8, 3.3],
      [-4.4, 5.3],
    ] as const)
      k.bush(x, z);
    k.flowers({ x: 0, z: 5.6, w: 12, d: 2.2 }, 40, 3);
    k.flowers({ x: 7, z: 0, w: 2.4, d: 9 }, 28, 4);
    k.flowers({ x: -6.8, z: -4.2, w: 2, d: 5 }, 14, 5);
    k.bench(5.6, 5.4, Math.PI);
  },
};

/** 2 Conservatory: east and south sides are glass, terrace and planting flow outwards. */
export const garden2: GardenSpec = {
  room: { w: 10, d: 7 },
  clear: { x: 1.5, z: 1.5, w: 14, d: 10 },
  start: P(8.5, 0),
  build(k) {
    // Indoor floor with a planting bed along the north wall (grass shows through).
    k.tiles({ x: 0.5, z: 0.5, w: 9, d: 5 }, FLOOR);
    k.tiles({ x: -4.5, z: -2.5, w: 1, d: 1 }, FLOOR);
    k.tiles({ x: -2.5, z: -2.5, w: 3, d: 1 }, FLOOR); // gap kept for the bed: x 0..4
    k.tiles({ x: 4.5, z: -2.5, w: 1, d: 1 }, FLOOR);
    k.tiles({ x: 0.5, z: 2.5, w: 9, d: 1 }, FLOOR);
    // Terrace outside in warm sand.
    k.tiles({ x: 7, z: 0, w: 4, d: 7 }, FLOOR, C.sand, C.sandLight);
    k.tiles({ x: 0, z: 5.5, w: 10, d: 4 }, FLOOR, C.sand, C.sandLight);
    backWalls(k, 3.0, { windows: true });
    // Glass: east and south with white mullions; doors left open.
    const mull = (x: number, z: number, h = 2.9) =>
      k.box([0.12, h, 0.12], [x, FLOOR, z], C.white);
    for (let z = -HD; z <= HD + 0.01; z += 1.75) {
      if (Math.abs(z) < 1.2) continue;
      mull(HW, z);
    }
    for (let x = -HW; x <= HW + 0.01; x += 2.5) {
      if (x > 2) continue;
      mull(x, HD);
    }
    k.glass([0.06, 2.8, 2.4], [HW, FLOOR, -2.2]);
    k.glass([0.06, 2.8, 2.4], [HW, FLOOR, 2.2]);
    k.box([0.14, 0.1, 2 * HD], [HW, 2.9 + FLOOR, 0], C.white);
    k.box([2 * HW, 0.1, 0.14], [0, 2.9 + FLOOR, HD], C.white);
    k.glass([2 * HW - 2.5, 2.8, 0.06], [-1.25, FLOOR, HD]);
    k.box([0.14, 0.2, 2 * HD], [HW, FLOOR, 0], C.white, { solid: false });
    k.block(HW, -2.2, 0.2, 2.4);
    k.block(HW, 2.2, 0.2, 2.4);
    k.block(-1.25, HD, 2 * HW - 2.5, 0.2);
    doorFrame(k, HW, 0, 2.9);
    furnish(k);
    // Inside: planting bed with park flowers, a tree in the corner and bushes.
    k.flowers({ x: 2, z: -2.9, w: 4, d: 0.9 }, 16, 9);
    k.tree(4.2, -2.4, true);
    k.bush(0.6, -3.0);
    k.bush(-3.4, -3.0);
    // Outside: terrace pots, bench, then lawn, trees and flowers.
    for (const [x, z] of [
      [6.2, -3.2],
      [6.2, 3.2],
      [-4, 5.2],
      [4.5, 5.2],
    ] as const)
      plant(k, x, z, 1.2);
    k.bench(8.2, -2.4, -Math.PI / 2);
    k.tree(-6.5, 1, false);
    k.tree(-2, -5.5, true);
    k.tree(9, 5.8, true);
    k.tree(-1.5, 8.6, false);
    k.flowers({ x: 1, z: 8.6, w: 14, d: 2 }, 40, 2);
    k.flowers({ x: 10.2, z: 0, w: 1.6, d: 7 }, 20, 6);
    k.path([P(11, 0), P(9, 0)], 1.8);
  },
};

/** 3 Island in the park: soft ground edge, grass and flowers to the walls, open to the path. */
export const garden3: GardenSpec = {
  room: { w: 10, d: 7 },
  clear: { x: 0, z: 0, w: 9.2, d: 6.2 },
  start: P(7.5, 0),
  build(k) {
    // Floor as a soft pad: cream in the middle, fading into the grass (like the park's ground edge).
    k.softPad({ x: 0, z: 0, w: 12, d: 9 }, C.cream, FLOOR);
    k.softPad({ x: 2.4, z: 1.0, w: 7, d: 5.6 }, C.sandLight, FLOOR + 0.01);
    // House walls on two sides only, flowers and bushes grow up to them.
    backWalls(k, 2.9, { windows: true });
    furnish(k);
    // Path flows into the room.
    k.path([P(9, 0), P(5.5, 0.4), P(3.5, 0.6)], 1.8);
    k.flowers({ x: 0, z: 0, w: 10.4, d: 7.4 }, 70, 11);
    k.flowers({ x: -6, z: 0, w: 1.6, d: 8 }, 24, 12);
    k.flowers({ x: 0, z: -4.4, w: 11, d: 1.4 }, 28, 13);
    for (const [x, z] of [
      [-5.9, -3.6],
      [-5.9, 3.8],
      [-3, -4.6],
      [3, -4.6],
    ] as const)
      k.bush(x, z);
    for (const [x, z] of [
      [-1.5, 4.4],
      [1.8, 4.7],
      [5.4, 4.3],
    ] as const)
      k.bush(x, z);
    k.tree(-6.8, -1.5, true);
    k.tree(-1, -5.8, false);
    k.tree(6.2, -5.2, true);
    k.tree(-5.8, 5.6, false);
    k.bench(7.2, 3.4, Math.PI);
  },
};

/** 4 View-through: huge windows and an open door frame; garden, houses and signpost behind. */
export const garden4: GardenSpec = {
  room: { w: 10, d: 7 },
  clear: { x: 0, z: 0, w: 11.2, d: 8.2 },
  start: P(6.4, 0),
  build(k) {
    k.box([2 * HW + 0.7, FLOOR, 2 * HD + 0.7], [0, 0, 0], capColor);
    k.tiles({ x: 0, z: 0, w: 2 * HW, d: 2 * HD }, FLOOR + 0.003);
    // North and west walls as frames: sill, lintel, pillars; the view is open.
    const h = 3.1;
    const sill = 0.55;
    k.box([2 * HW + 0.5, sill, 0.35], [-0.2, 0, -HD - 0.175], wallColor, {
      solid: true,
    });
    k.box([0.35, sill, 2 * HD + 0.35], [-HW - 0.175, 0, 0], wallColor, {
      solid: true,
    });
    k.box([2 * HW + 0.5, h - 2.6, 0.35], [-0.2, 2.6, -HD - 0.175], wallColor);
    k.box([0.35, h - 2.6, 2 * HD + 0.35], [-HW - 0.175, 2.6, 0], wallColor);
    k.box([2 * HW + 0.6, 0.14, 0.5], [-0.2, h, -HD - 0.175], capColor);
    k.box([0.5, 0.14, 2 * HD + 0.6], [-HW - 0.175, h, 0], capColor);
    for (const x of [-HW, -1.7, 1.7, HW])
      k.box([0.5, 2.1, 0.35], [x, sill, -HD - 0.175], wallColor);
    for (const z of [-HD, -0.6, 2.2])
      k.box([0.35, 2.1, 0.5], [-HW - 0.175, sill, z], wallColor);
    k.glass([2 * HW, 2.1, 0.04], [0, sill, -HD - 0.1], 0.14);
    k.glass([0.04, 2.1, 2 * HD], [-HW - 0.1, sill, 0], 0.14);
    for (const x of [-3.3, 0, 3.3])
      k.box([0.06, 2.1, 0.1], [x, sill, -HD - 0.1], C.white);
    k.box([0.5, 0.2, 2 * HD], [-HW + 0.25, FLOOR, 0], C.petrolDark);
    kerb(k, [0.3, 2 * HD + 0.6], [HW + 0.15, 0], 0.35, { z: 0, w: 2.4 });
    kerb(k, [2 * HW + 0.6, 0.3], [0.15, HD + 0.15], 0.35);
    doorFrame(k, HW + 0.15, 0, 2.9);
    furnish(k, { kitchen: false });
    k.box([0.8, 0.9, 3.0], [-4.45, FLOOR, 1.2], C.wood, { solid: true });
    // Behind the windows: more garden, distant houses, a hill of trees.
    k.tree(-3.4, -5.4, true);
    k.tree(1.1, -5.6, false);
    k.tree(4.7, -5.1, true);
    k.tree(-7.0, -2.8, false);
    k.tree(-7.5, 2.4, true);
    k.tree(-6.0, -6.6, true);
    k.tree(7.6, -7.0, false);
    k.bush(-1.2, -4.8);
    k.bush(2.8, -4.7);
    k.bush(-5.9, 0.5);
    k.flowers({ x: 0, z: -4.9, w: 11, d: 1.5 }, 34, 21);
    k.flowers({ x: -6.2, z: 0.5, w: 1.6, d: 7 }, 24, 22);
    k.flowers({ x: 0, z: 5.6, w: 12, d: 2 }, 30, 23);
    k.path([P(8, 0), P(HW + 0.9, 0)], 1.8);
    for (const [x, z, r] of [
      [-16, -9.2, Math.PI],
      [-9, -11.6, Math.PI],
    ] as const) {
      const w = k.at(x, z);
      const g = buildHouse({
        titleKey: 'x',
        index: 90,
        angle: 0,
        x: w.x,
        z: w.z,
        width: 3.2,
        depth: 2.8,
        rotationY: r,
        door: { x: w.x, z: w.z + 1.4 },
        approach: { x: w.x, z: w.z + 2.4 },
      });
      k.world.add(g);
    }
    k.tree(-12.5, -6.5, true);
    k.tree(-19, -3.5, false);
    k.tree(-14, -13, true);
    // A tree in the doorway view and a far signpost-like pole.
    k.tree(11.2, 3.4, true);
  },
};

/** 5 Own idea: low garden walls, a gate, a tree and beds inside; grass and the path grow in. */
export const garden5: GardenSpec = {
  room: { w: 10, d: 7 },
  clear: { x: 0, z: 0, w: 10.4, d: 7.4 },
  start: P(7.5, 0),
  build(k) {
    // Walls like a garden wall: 1.0 high on all four sides, gate in the east.
    const wh = 1.0;
    kerb(k, [0.3, 2 * HD + 0.3], [-HW - 0.15, 0], wh);
    kerb(k, [2 * HW + 0.6, 0.3], [0, -HD - 0.15], wh);
    kerb(k, [2 * HW + 0.6, 0.3], [0, HD + 0.15], wh);
    kerb(k, [0.3, 2 * HD + 0.3], [HW + 0.15, 0], wh, { z: 0, w: 2.2 });
    // Gate pillars with a pergola over the room: posts at the corners, beams on top.
    for (const [x, z] of [
      [-HW, -HD],
      [HW, -HD],
      [HW, HD],
      [-HW, HD],
      [0, -HD],
      [0, HD],
    ] as const)
      k.box([0.22, 2.7, 0.22], [x, 0, z], C.white);
    for (const z of [-HD, HD])
      k.box([2 * HW + 0.3, 0.14, 0.2], [0, 2.7, z], C.white);
    for (const x of [-HW, 0, HW])
      k.box([0.2, 0.14, 2 * HD + 0.3], [x, 2.7, 0], C.white);
    for (const x of [-3.7, -2.5, -1.2, 1.2, 2.5, 3.7])
      k.box([0.12, 0.1, 2 * HD + 0.3], [x, 2.82, 0], C.wood);
    // Climbing plants on posts and wall tops.
    for (const [x, z] of [
      [-HW, -HD],
      [0, -HD],
      [-HW, 1.5],
      [HW, -HD],
      [-HW, HD],
    ] as const) {
      k.ball(0.5, [x, 1.2, z], PARK.bush, { squash: 0.9 });
      k.ball(0.4, [x, 2.3, z], PARK.treeRound);
    }
    for (let x = -HW + 0.8; x < HW; x += 1.4)
      k.ball(0.3, [x, wh + 0.1, -HD - 0.15], PARK.bush, { squash: 0.6 });
    for (let z = -HD + 0.8; z < HD; z += 1.4)
      k.ball(0.3, [-HW - 0.15, wh + 0.1, z], PARK.treeRound, { squash: 0.6 });
    // Inside: grass west with flowers and a tree that grows through the pergola, tiles east.
    k.tiles({ x: 1.5, z: 0, w: 7, d: 7 }, FLOOR);
    k.tree(-3.4, -2.2, true);
    k.flowers({ x: -3.0, z: 0.0, w: 4, d: 6.4 }, 50, 31);
    k.bush(-4.4, 2.9);
    // The path continues across the tiles to the sofa.
    k.flat(8, 1.6, 3.6, 0, PARK.path, FLOOR + 0.012);
    furnish(k, { kitchen: false });
    k.box([0.8, 0.95, 2.4], [-4.45, FLOOR, 0.9], C.white, { solid: true });
    k.box([0.95, 0.07, 2.6], [-4.45, 0.95 + FLOOR, 0.9], C.wood);
    k.path([P(9.5, 0), P(HW + 0.5, 0)], 1.8);
    for (const [x, z] of [
      [6.5, 2.6],
      [6.5, -2.6],
    ] as const)
      plant(k, x, z, 1.1);
    k.bush(-2, 4.2);
    k.bush(2, 4.3);
    k.bush(6.0, 4.4);
    k.flowers({ x: 0, z: 4.9, w: 12, d: 1.5 }, 40, 32);
    k.flowers({ x: 6.3, z: 0, w: 1.2, d: 9 }, 18, 33);
    k.tree(-1, -5.8, false);
    k.tree(6.5, -5.8, true);
    k.tree(-6.8, 3.6, true);
    k.bench(2.2, 5.5, Math.PI);
  },
};
