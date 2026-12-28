import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  SRGBColorSpace,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  InstancedMesh,
  Line,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Point } from '../../core/actions';
import {
  BRANCH_PATH_WIDTH,
  FLOWER_RADIUS,
  HILL_HEIGHT_RATIO,
  MAIN_PATH_WIDTH,
  type Circle,
  type Flower,
  type House,
  type ParkLayout,
} from '../../core/garden';
import { DAY, PARK, SUN, type Look } from './palette';

/**
 * Heights of the flat layers. Every layer lies above the one below it by far
 * more than the depth buffer can mix up, so overlapping flat shapes never flicker.
 */
const Y = {
  outer: -0.02,
  grass: 0,
  pondRim: 0.015,
  path: 0.02,
  pathStrip: 0.022,
  pondWater: 0.03,
  pondRing: 0.035,
  flower: 0.05,
  /** Above every flower (0.05 + 0.0004 per flower of one species) and below the hovering ghost. */
  shadow: 0.12,
} as const;
/** Height of the ghost's shadow; the ghost hovers above it. */
export const SHADOW_Y = Y.shadow;
/** Flowers never overlap; this tiny offset per flower is a second safety net. */
const FLOWER_LIFT = 0.0004;

// Flower species: petal colour and number of petals (circle segments).
const SPECIES = [
  { color: PARK.flowers[0], sides: 5 },
  { color: PARK.flowers[1], sides: 6 },
  { color: PARK.flowers[2], sides: 8 },
  { color: PARK.flowers[3], sides: 7 },
] as const;
export const FLOWER_SPECIES = SPECIES.length;

export const Y_POND_RING = Y.pondRing;
export const houseName = (index: number) => `house-${index}`;
export const treeName = (index: number) => `tree-${index}`;

const materials = new Map<number, MeshLambertMaterial>();
const geometries = new Map<string, BufferGeometry>();

/** Same colour = one material (shared by everything built in one park). */
const lambert = (color: number) => {
  let m = materials.get(color);
  if (!m) {
    m = new MeshLambertMaterial({ color });
    materials.set(color, m);
  }
  return m;
};
/** One geometry per key, built on first use. */
const shared = (key: string, make: () => BufferGeometry) => {
  let g = geometries.get(key);
  if (!g) {
    g = make();
    geometries.set(key, g);
  }
  return g;
};
const flat = (geometry: BufferGeometry) => geometry.rotateX(-Math.PI / 2);

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  rotationY = 0,
  material: MeshLambertMaterial = lambert(color),
): Mesh {
  const m = new Mesh(
    shared(`box:${w}:${h}:${d}`, () => new BoxGeometry(w, h, d)),
    material,
  );
  m.position.set(x, y, z);
  m.rotation.y = rotationY;
  return m;
}

function disc(r: number, color: number, p: Point, y: number): Mesh {
  const m = new Mesh(
    shared(`disc:${r}`, () => flat(new CircleGeometry(r, 40))),
    lambert(color),
  );
  m.position.set(p.x, y, p.z);
  m.userData['flat'] = true;
  return m;
}

/** A path along a polyline: round joints and straight strips (a little higher). */
function pathLine(line: readonly Point[], width: number): Group {
  const g = new Group();
  line.forEach((p, i) => {
    g.add(disc(width / 2, PARK.path, p, Y.path));
    const q = line[i + 1];
    if (!q) return;
    const length = Math.hypot(q.x - p.x, q.z - p.z) + 0.01;
    // Unit-length strip shared by all pieces; scaled along its length.
    const strip = new Mesh(
      shared(`strip:${width}`, () => flat(new PlaneGeometry(width, 1))),
      lambert(PARK.path),
    );
    strip.scale.z = length;
    strip.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
    strip.position.set((p.x + q.x) / 2, Y.pathStrip, (p.z + q.z) / 2);
    strip.userData['flat'] = true;
    g.add(strip);
  });
  return g;
}

/**
 * Trees are single groups with shared geometry and their own materials,
 * so each one can be faded on its own.
 */
function tree(p: Point, round: boolean, index: number): Group {
  const own = (color: number) => new MeshLambertMaterial({ color });
  const g = new Group();
  const trunk = new Mesh(
    shared(
      `trunk:${round}`,
      () => new CylinderGeometry(0.18, 0.24, round ? 1.4 : 1.2, 8),
    ),
    own(PARK.trunk),
  );
  trunk.position.y = round ? 0.7 : 0.6;
  const crown = new Mesh(
    shared(`crown:${round}`, () =>
      round ? new SphereGeometry(1.1, 12, 8) : new ConeGeometry(1.0, 2.4, 8),
    ),
    own(round ? PARK.treeRound : PARK.treeCone),
  );
  crown.position.y = round ? 2.1 : 2.3;
  g.add(trunk, crown);
  g.position.set(p.x, 0, p.z);
  g.name = treeName(index);
  return g;
}

/** All bushes in one InstancedMesh. */
function bushes(points: readonly Point[]): InstancedMesh {
  const mesh = new InstancedMesh(
    shared('bush', () => new SphereGeometry(1.14, 10, 6)),
    lambert(PARK.bush),
    Math.max(points.length, 1),
  );
  mesh.count = points.length;
  const m = new Matrix4();
  points.forEach((p, k) => {
    m.compose(
      new Vector3(p.x, 0.67, p.z),
      new Quaternion(),
      new Vector3(1, 0.7, 1),
    );
    mesh.setMatrixAt(k, m);
  });
  return mesh;
}

/** Height of the top of a bench seat (the ghost sits at this height later). */
export const BENCH_SEAT_HEIGHT = 0.46;
const SLAT_GAP = 0.03;
const BACK_TILT = 0.2; // radians, the backrest leans back

interface Part {
  size: [number, number, number];
  at: [number, number, number];
  tiltX?: number;
}

/** Parts of one bench in its own frame (back at -z), split by material. */
function benchParts(): { wood: Part[]; metal: Part[] } {
  const wood: Part[] = [];
  const metal: Part[] = [];
  const slatLength = 1.72;
  const sideX = 0.87;

  // Seat: four slats from the back (-z) to the front.
  const seatSlat = 0.1;
  for (let k = 0; k < 4; k++) {
    wood.push({
      size: [slatLength, 0.04, seatSlat],
      at: [0, BENCH_SEAT_HEIGHT - 0.02, -0.2 + k * (seatSlat + SLAT_GAP)],
    });
  }
  // Backrest: three slats on a line that leans back.
  const backY = BENCH_SEAT_HEIGHT + 0.08;
  const lean = (y: number) => -(y - backY) * Math.tan(BACK_TILT);
  for (let k = 0; k < 3; k++) {
    const y = backY + 0.04 + k * 0.14;
    wood.push({
      size: [slatLength, 0.11, 0.03],
      at: [0, y, -0.26 + lean(y)],
      tiltX: -BACK_TILT,
    });
  }
  for (const side of [-1, 1]) {
    const x = side * sideX;
    // Legs, a rail under the seat, a leaning back post, an armrest and its front post.
    metal.push(
      { size: [0.05, 0.44, 0.05], at: [x, 0.22, 0.22] },
      { size: [0.05, 0.44, 0.05], at: [x, 0.22, -0.2] },
      { size: [0.05, 0.04, 0.52], at: [x, 0.4, 0.01] },
      { size: [0.04, 0.24, 0.04], at: [x, 0.58, 0.22] },
      { size: [0.07, 0.04, 0.56], at: [x, 0.7, -0.02] },
      {
        size: [0.05, 0.56, 0.04],
        at: [x, 0.68, -0.2 + lean(0.68)],
        tiltX: -BACK_TILT,
      },
    );
  }
  return { wood, metal };
}

/** All parts of one material merged into one geometry. */
function mergeParts(parts: readonly Part[]): BufferGeometry {
  const pieces = parts.map((p) => {
    const g = new BoxGeometry(...p.size);
    if (p.tiltX) g.rotateX(p.tiltX);
    return g.translate(...p.at);
  });
  const merged = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  return merged;
}

/**
 * A park bench: slatted seat and backrest with small gaps, a leaning back,
 * and two side frames with legs and an armrest. Two merged geometries (wood,
 * metal) and two materials are shared by all benches.
 */
function bench(p: Point, rotationY: number): Group {
  const g = new Group();
  g.add(
    new Mesh(
      shared('bench:wood', () => mergeParts(benchParts().wood)),
      lambert(PARK.benchSeat),
    ),
    new Mesh(
      shared('bench:metal', () => mergeParts(benchParts().metal)),
      lambert(PARK.benchLeg),
    ),
  );
  g.position.set(p.x, 0, p.z);
  g.rotation.y = rotationY;
  return g;
}

function hill(h: Circle): Mesh {
  const m = new Mesh(new SphereGeometry(h.r, 28, 14), lambert(PARK.hill));
  m.scale.y = HILL_HEIGHT_RATIO;
  m.position.set(h.x, 0, h.z);
  return m;
}

function flowerMeshes(
  flowers: readonly Flower[],
  tint: number,
): InstancedMesh[] {
  return SPECIES.map((s, i) => {
    const mine = flowers.filter((f) => f.species === i);
    const mesh = new InstancedMesh(
      flat(new CircleGeometry(FLOWER_RADIUS, s.sides)),
      new MeshBasicMaterial({
        color: new Color(s.color).multiply(new Color(tint)),
      }),
      Math.max(mine.length, 1),
    );
    mesh.count = mine.length;
    const m = new Matrix4();
    mine.forEach((f, k) => {
      m.compose(
        new Vector3(f.x, Y.flower + k * FLOWER_LIFT, f.z),
        new Quaternion(),
        new Vector3(f.scale, 1, f.scale),
      );
      mesh.setMatrixAt(k, m);
    });
    return mesh;
  });
}

/** Outer ground: grass that fades out softly into the page background, so no edge shows. */
const OUTER_RADIUS = 80;
function outerGround(parkRadius: number, look: Look): Mesh {
  const size = 256;
  // No DOM (unit tests): a plain texture-less disc.
  const canvas =
    typeof document === 'undefined' ? null : document.createElement('canvas');
  if (canvas) canvas.width = canvas.height = size;
  const c = canvas?.getContext('2d');
  if (c) {
    const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
    const half = size / 2;
    const grad = c.createRadialGradient(half, half, 0, half, half, half);
    // Solid ground a little beyond the park, then a long fade to the background.
    const solid = (parkRadius + 3) / OUTER_RADIUS;
    grad.addColorStop(0, css(look.ground));
    grad.addColorStop(solid, css(look.ground));
    grad.addColorStop(1, css(look.horizon));
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
  }
  const map = canvas ? new CanvasTexture(canvas) : null;
  if (map) map.colorSpace = SRGBColorSpace;
  const m = new Mesh(
    flat(new CircleGeometry(OUTER_RADIUS, 48)),
    new MeshBasicMaterial(map ? { map } : { color: look.ground }),
  );
  m.position.y = Y.outer;
  return m;
}

/**
 * Builds the park: lights, ground, paths, pond, hills, flowers, trees, benches, bushes, houses, glass door.
 * `look` is the light setting (day by default); `mirrored` flips the handed
 * details (the door knob) of a layout that was mirrored with `mirrorLayout`.
 */
export function buildPark(
  layout: ParkLayout,
  look: Look = DAY,
  mirrored = false,
): Group {
  const { plan } = layout;
  materials.clear();
  geometries.clear();
  const root = new Group();
  root.add(
    new AmbientLight(look.ambient.color, look.ambient.intensity),
    sun(look),
  );

  root.add(outerGround(plan.radius, look));
  root.add(disc(plan.radius + 0.5, PARK.grass, { x: 0, z: 0 }, Y.grass));
  root.add(pathLine(layout.mainPath, MAIN_PATH_WIDTH));
  for (const b of layout.branches) root.add(pathLine(b, BRANCH_PATH_WIDTH));
  root.add(
    disc(plan.pond.r + 0.35, PARK.pondRim, plan.pond, Y.pondRim),
    disc(plan.pond.r, PARK.pondWater, plan.pond, Y.pondWater),
  );
  for (const h of plan.hills) root.add(hill(h));
  root.add(...flowerMeshes(layout.flowers, look.flowerTint));
  layout.trees.forEach((t, i) => root.add(tree(t, t.round, i)));
  for (const b of plan.benches) root.add(bench(b.at, b.rotationY));
  root.add(bushes(layout.bushes));
  for (const h of layout.houses) root.add(buildHouse(h, mirrored));
  root.add(buildGate(layout));
  return root;
}

function buildHouse(h: House, mirrored: boolean): Group {
  // Houses fade one by one, so their materials are not shared.
  const own = (color: number) => new MeshLambertMaterial({ color });
  const wall = box(
    h.width,
    2.6,
    h.depth,
    0,
    h.x,
    1.3,
    h.z,
    h.rotationY,
    own(PARK.houseWall),
  );
  const top = box(
    h.width + 0.2,
    0.2,
    h.depth + 0.2,
    0,
    h.x,
    2.7,
    h.z,
    h.rotationY,
    own(PARK.houseTop),
  );
  const door = new Group();
  door.position.set(h.door.x, 0, h.door.z);
  door.rotation.y = h.rotationY;
  // In the frame of the house, the door wall is at local -z.
  const frame = box(1.3, 1.9, 0.1, 0, 0, 0.95, -0.02, 0, own(PARK.frame));
  const leaf = box(1.0, 1.7, 0.12, 0, 0, 0.85, -0.04, 0, own(PARK.door));
  const knob = new Mesh(
    shared('knob', () => new CylinderGeometry(0.06, 0.06, 0.08, 8)),
    own(PARK.knob),
  );
  knob.rotation.x = Math.PI / 2;
  knob.position.set(mirrored ? -0.3 : 0.3, 0.85, -0.12);
  door.add(frame, leaf, knob);
  const house = new Group();
  house.name = houseName(h.index);
  house.userData['pick'] = `house:${h.index}`;
  house.add(wall, top, door);
  return house;
}

/** The glass door in the gap of the bush ring. */
function buildGate(layout: ParkLayout): Group {
  const gate = new Group();
  gate.position.set(layout.gate.at.x, 0, layout.gate.at.z);
  gate.rotation.y = layout.gate.rotationY;
  const half = 1.5;
  const glass = new Mesh(
    new PlaneGeometry(half * 2, 2.2),
    new MeshBasicMaterial({
      color: PARK.glass,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      // The gate faces inward, away from the iso camera; render both sides.
      side: DoubleSide,
    }),
  );
  glass.position.y = 1.1;
  gate.add(
    glass,
    box(0.14, 2.3, 0.14, PARK.frame, -half, 1.15, 0),
    box(0.14, 2.3, 0.14, PARK.frame, half, 1.15, 0),
    box(half * 2 + 0.14, 0.14, 0.14, PARK.frame, 0, 2.3, 0),
  );
  return gate;
}

/** Fades one house (all its meshes) between invisible (0) and solid (1). */
export const setHouseOpacity = (
  root: Object3D,
  index: number,
  opacity: number,
) => setOpacity(root, houseName(index), opacity);

/** Fades one tree (trunk and crown) between invisible (0) and solid (1). */
export const setTreeOpacity = (
  root: Object3D,
  index: number,
  opacity: number,
) => setOpacity(root, treeName(index), opacity);

function setOpacity(root: Object3D, name: string, opacity: number): void {
  const house = root.getObjectByName(name);
  if (!house) return;
  const solid = opacity >= 0.999;
  house.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of ([] as Material[]).concat(o.material)) {
      const wasSolid = !m.transparent;
      m.opacity = solid ? 1 : opacity;
      m.transparent = !solid;
      m.depthWrite = solid;
      if (wasSolid === m.transparent) m.needsUpdate = true;
    }
  });
}

/** A soft, flat shadow disc for the ghost (radius 0.55, fades out at the rim). */
export function createShadow(): Mesh {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    const grad = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(31, 92, 99, 0.45)');
    grad.addColorStop(1, 'rgba(31, 92, 99, 0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
  }
  const shadow = new Mesh(
    flat(new CircleGeometry(0.55, 24)),
    new MeshBasicMaterial({
      map: new CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.position.y = SHADOW_Y;
  shadow.name = 'shadow';
  return shadow;
}

/** The sun with a tight, static shadow camera (shadows are off until `setSunShadows`). */
export function sun(look: Look = DAY): DirectionalLight {
  const light = new DirectionalLight(look.key.color, look.key.intensity);
  const [dx = 0, dy = 1, dz = 0] = look.key.direction;
  light.position.set(dx, dy, dz).setLength(SUN.distance);
  const r = SUN.shadowRadius;
  const cam = light.shadow.camera;
  cam.left = -r;
  cam.right = r;
  cam.top = r;
  cam.bottom = -r;
  cam.near = SUN.near;
  cam.far = SUN.far;
  light.shadow.mapSize.set(SUN.mapSize, SUN.mapSize);
  light.shadow.bias = SUN.bias;
  light.shadow.normalBias = SUN.normalBias;
  light.shadow.intensity = SUN.shadowStrength;
  light.name = 'sun';
  return light;
}

/** Switches the sun's shadow on or off. */
export function setSunShadows(root: Object3D, on: boolean): void {
  const light = root.getObjectByName('sun');
  if (light instanceof DirectionalLight) light.castShadow = on;
}

/**
 * Marks what throws and what takes shadows. Everything lit takes them; flat
 * layers (ground, paths, pond) do not throw any, so they cannot shadow each other.
 * The ghost's soft disc and the flowers (unlit) are left alone.
 */
export function applyShadowFlags(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    if (!(o.material instanceof MeshLambertMaterial)) return;
    o.receiveShadow = true;
    o.castShadow = o.userData['flat'] !== true;
  });
}

/** Releases geometries and materials of everything in the group. */
export function disposeTree(root: Object3D): void {
  const geos = new Set<BufferGeometry>();
  const mats = new Set<Material>();
  root.traverse((o) => {
    if (o instanceof Mesh || o instanceof InstancedMesh || o instanceof Line) {
      geos.add(o.geometry);
      for (const m of ([] as Material[]).concat(o.material)) {
        mats.add(m);
        if (m instanceof MeshBasicMaterial) m.map?.dispose();
      }
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}
