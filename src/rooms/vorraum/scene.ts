import {
  AmbientLight,
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  InstancedMesh,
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
import type { Point } from '../../core/actions';
import {
  BRANCH_PATH_WIDTH,
  FLOWER_RADIUS,
  MAIN_PATH_WIDTH,
  type Circle,
  type Flower,
  type House,
  type ParkLayout,
} from '../../core/garden';
import { PARK } from './palette';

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
  flower: 0.05,
} as const;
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

const houseName = (index: number) => `house-${index}`;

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
    g.add(strip);
  });
  return g;
}

/**
 * Trees are single groups with shared geometry and shared materials, so each
 * one can be hidden or faded on its own (give it its own material copies first).
 */
function tree(p: Point, round: boolean): Group {
  const g = new Group();
  const trunk = new Mesh(
    shared(
      `trunk:${round}`,
      () => new CylinderGeometry(0.18, 0.24, round ? 1.4 : 1.2, 8),
    ),
    lambert(PARK.trunk),
  );
  trunk.position.y = round ? 0.7 : 0.6;
  const crown = new Mesh(
    shared(`crown:${round}`, () =>
      round ? new SphereGeometry(1.1, 12, 8) : new ConeGeometry(1.0, 2.4, 8),
    ),
    lambert(round ? PARK.treeRound : PARK.treeCone),
  );
  crown.position.y = round ? 2.1 : 2.3;
  g.add(trunk, crown);
  g.position.set(p.x, 0, p.z);
  g.name = 'tree';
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

function bench(p: Point, rotationY: number): Group {
  const g = new Group();
  g.add(
    box(1.6, 0.12, 0.5, PARK.benchSeat, 0, 0.45, 0),
    box(1.6, 0.5, 0.1, PARK.benchSeat, 0, 0.8, -0.25),
    box(0.1, 0.45, 0.4, PARK.benchLeg, -0.65, 0.22, 0),
    box(0.1, 0.45, 0.4, PARK.benchLeg, 0.65, 0.22, 0),
  );
  g.position.set(p.x, 0, p.z);
  g.rotation.y = rotationY;
  return g;
}

function hill(h: Circle): Mesh {
  const m = new Mesh(new SphereGeometry(h.r, 28, 14), lambert(PARK.hill));
  m.scale.y = 0.38;
  m.position.set(h.x, 0, h.z);
  return m;
}

function flowerMeshes(flowers: readonly Flower[]): InstancedMesh[] {
  return SPECIES.map((s, i) => {
    const mine = flowers.filter((f) => f.species === i);
    const mesh = new InstancedMesh(
      flat(new CircleGeometry(FLOWER_RADIUS, s.sides)),
      new MeshBasicMaterial({ color: s.color }),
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

/** Builds the park: lights, ground, paths, pond, hills, flowers, trees, benches, bushes, houses, glass door. */
export function buildPark(layout: ParkLayout): Group {
  const { plan } = layout;
  materials.clear();
  geometries.clear();
  const root = new Group();
  root.add(new AmbientLight(PARK.light, 1.6), sun());

  root.add(disc(45, PARK.grassDark, { x: 0, z: 0 }, Y.outer));
  root.add(disc(plan.radius + 0.5, PARK.grass, { x: 0, z: 0 }, Y.grass));
  root.add(pathLine(layout.mainPath, MAIN_PATH_WIDTH));
  for (const b of layout.branches) root.add(pathLine(b, BRANCH_PATH_WIDTH));
  root.add(
    disc(plan.pond.r + 0.35, PARK.pondRim, plan.pond, Y.pondRim),
    disc(plan.pond.r, PARK.pondWater, plan.pond, Y.pondWater),
  );
  for (const h of plan.hills) root.add(hill(h));
  root.add(...flowerMeshes(layout.flowers));
  for (const t of layout.trees) root.add(tree(t, t.round));
  for (const b of plan.benches) root.add(bench(b.at, b.rotationY));
  root.add(bushes(layout.bushes));
  for (const h of layout.houses) root.add(buildHouse(h));
  root.add(buildGate(layout));
  return root;
}

function buildHouse(h: House): Group {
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
  knob.position.set(0.3, 0.85, -0.12);
  door.add(frame, leaf, knob);
  const house = new Group();
  house.name = houseName(h.index);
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
export function setHouseOpacity(
  root: Object3D,
  index: number,
  opacity: number,
): void {
  const house = root.getObjectByName(houseName(index));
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

function sun(): DirectionalLight {
  const light = new DirectionalLight(PARK.light, 1.2);
  light.position.set(-4, 10, 6);
  return light;
}

/** Releases geometries and materials of everything in the group. */
export function disposeTree(root: Object3D): void {
  const geos = new Set<BufferGeometry>();
  const mats = new Set<Material>();
  root.traverse((o) => {
    if (o instanceof Mesh || o instanceof InstancedMesh) {
      geos.add(o.geometry);
      for (const m of ([] as Material[]).concat(o.material)) mats.add(m);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}
