import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  AmbientLight,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import {
  BED_RADIUS,
  PATH_WIDTH,
  RING_INNER,
  RING_OUTER,
  scatterBed,
  scatterFlowers,
  type Flower,
  type GardenLayout,
  type House,
} from '../../core/garden';
import type { Point } from '../../core/actions';

export const SAND = 0xf0e0c8;
export const GRASS = 0xbfe3cc;
export const HEDGE = 0x6fb593;
// Flower species: petal colour and number of petals (circle segments).
export const SPECIES = [
  { color: 0xffc2b4, sides: 5 },
  { color: 0xffd59a, sides: 6 },
  { color: 0xb6d8f0, sides: 8 },
  { color: 0xf5a3a3, sides: 7 },
] as const;

const houseName = (index: number) => `house-${index}`;

export const lambert = (color: number) => new MeshLambertMaterial({ color });
export const flat = (geometry: BufferGeometry) =>
  geometry.rotateX(-Math.PI / 2);

export function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  rotationY = 0,
): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d), lambert(color));
  m.position.set(x, y, z);
  m.rotation.y = rotationY;
  return m;
}

export function flowerMeshes(flowers: Flower[], y: number): InstancedMesh[] {
  return SPECIES.map((s, i) => {
    const mine = flowers.filter((f) => f.species === i);
    const mesh = new InstancedMesh(
      flat(new CircleGeometry(0.16, s.sides)),
      new MeshBasicMaterial({ color: s.color }),
      Math.max(mine.length, 1),
    );
    mesh.count = mine.length;
    const m = new Matrix4();
    mine.forEach((f, k) => {
      m.compose(
        new Vector3(f.x, y, f.z),
        new Quaternion(),
        new Vector3(f.scale, 1, f.scale),
      );
      mesh.setMatrixAt(k, m);
    });
    return mesh;
  });
}

/** Builds everything that stands in the garden (lights, ground, paths, flowers, hedge, houses, glass door). */
export function buildGarden(layout: GardenLayout, seed: number): Group {
  const root = new Group();
  const add = (...o: Object3D[]) => root.add(...o);

  add(new AmbientLight(0xffffff, 1.6), sun());
  const ground = new Mesh(
    flat(new CircleGeometry(layout.hedgeRadius, 64)),
    lambert(GRASS),
  );
  add(ground);

  // Ring path around the bed, and the paths to the houses and the entrance.
  const ring = new Mesh(
    flat(new CircleGeometry(RING_OUTER, 48)),
    lambert(SAND),
  );
  ring.position.y = 0.01;
  add(ring);
  for (const p of layout.paths) {
    const len = p.to - p.from + 0.2;
    const mid = (p.from + p.to) / 2;
    const path = new Mesh(
      flat(new PlaneGeometry(PATH_WIDTH, len)),
      lambert(SAND),
    );
    path.rotation.set(0, Math.PI / 2 - p.angle, 0);
    path.position.set(Math.cos(p.angle) * mid, 0.02, Math.sin(p.angle) * mid);
    // The plane lies along its local z axis after the rotation above.
    add(path);
  }

  // Round flower bed in the middle (inside the ring path).
  const inner = new Mesh(
    flat(new CircleGeometry(RING_INNER, 48)),
    lambert(GRASS),
  );
  inner.position.y = 0.03;
  const rim = new Mesh(
    new CylinderGeometry(BED_RADIUS, BED_RADIUS, 0.3, 40),
    lambert(0xff9f8f),
  );
  rim.position.y = 0.15;
  const soil = new Mesh(
    flat(new CircleGeometry(BED_RADIUS - 0.12, 40)),
    lambert(0xdcb48c),
  );
  soil.position.y = 0.31;
  add(
    inner,
    rim,
    soil,
    ...flowerMeshes(scatterBed(seed, 28, SPECIES.length), 0.33),
  );

  add(...flowerMeshes(scatterFlowers(layout, seed, 170, SPECIES.length), 0.05));

  for (const piece of layout.hedge) {
    add(
      box(
        piece.length,
        0.55,
        0.6,
        HEDGE,
        piece.x,
        0.275,
        piece.z,
        piece.rotationY,
      ),
    );
  }

  for (const h of layout.houses) add(buildHouse(h));

  add(buildGate(layout.entrance.gate, layout.entrance.rotationY));
  return root;
}

/** One house with its door (named `house-<index>` so it can fade). */
export function buildHouse(h: House): Group {
  const wall = box(h.width, 2.6, h.depth, 0xb6d8f0, h.x, 1.3, h.z, h.rotationY);
  const top = box(
    h.width + 0.2,
    0.2,
    h.depth + 0.2,
    0xdcecf8,
    h.x,
    2.7,
    h.z,
    h.rotationY,
  );
  const door = new Group();
  door.position.set(h.door.x, 0, h.door.z);
  door.rotation.y = h.rotationY;
  // In the frame of the house, the door wall is at local -z.
  const frame = box(1.3, 1.9, 0.1, 0xffffff, 0, 0.95, -0.02);
  const leaf = box(1.0, 1.7, 0.12, 0x2e7d82, 0, 0.85, -0.04);
  const knob = new Mesh(
    new CylinderGeometry(0.06, 0.06, 0.08, 8),
    lambert(0xd8b24a),
  );
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0.3, 0.85, -0.12);
  door.add(frame, leaf, knob);
  const house = new Group();
  house.name = houseName(h.index);
  house.add(wall, top, door);
  return house;
}

/** The glass door in a gap; `width` is the clear width between the posts. */
export function buildGate(
  at: Point,
  rotationY: number,
  width = PATH_WIDTH + 0.5,
): Group {
  const gate = new Group();
  gate.position.set(at.x, 0, at.z);
  gate.rotation.y = rotationY;
  const half = width / 2;
  const glass = new Mesh(
    new PlaneGeometry(half * 2, 2.2),
    new MeshBasicMaterial({
      color: 0xdcecf8,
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
    box(0.14, 2.3, 0.14, 0xffffff, -half, 1.15, 0),
    box(0.14, 2.3, 0.14, 0xffffff, half, 1.15, 0),
    box(half * 2 + 0.14, 0.14, 0.14, 0xffffff, 0, 2.3, 0),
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

export function sun(): DirectionalLight {
  const light = new DirectionalLight(0xffffff, 1.2);
  light.position.set(-4, 10, 6);
  return light;
}

/** Releases geometries and materials of everything in the group. */
export function disposeTree(root: Object3D): void {
  root.traverse((o) => {
    if (o instanceof Mesh || o instanceof InstancedMesh) {
      o.geometry.dispose();
      for (const m of ([] as Material[]).concat(o.material)) m.dispose();
    }
  });
}
