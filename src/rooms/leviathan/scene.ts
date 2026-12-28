import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import type { Obstacle } from '../../core/leviathan';
import { BEACH_HALF, ROOM_RADIUS } from '../../core/leviathan';
import { CROWN_RADIUS, HUT, ROCKS, TREES } from './config';
import { COLORS, SUNNY } from './palette';

const mat = (color: number) => new MeshLambertMaterial({ color });

/** Floor size: far larger than the room, the fog hides the edge. */
const GROUND = 160;
const SEA_LEVEL = -0.3;
const SEA_SEGMENTS = 56;

/** Wave height at a point (shared by the sea and the boat). */
export function waveHeight(x: number, z: number, t: number, amp: number) {
  return (
    amp *
    0.25 *
    (Math.sin(x * 0.45 + t * 1.3) * 0.6 +
      Math.sin(z * 0.6 - t * 1.7 + x * 0.2) * 0.4)
  );
}

export interface World {
  group: Group;
  sun: DirectionalLight;
  hemi: HemisphereLight;
  sea: Mesh;
  seaMaterial: MeshLambertMaterial;
  clouds: { group: Group; materials: MeshLambertMaterial[] };
  /** Moves the waves. `amp` is the wave height of the current mood. */
  animateSea(t: number, amp: number): void;
}

function ground(): Group {
  // The beach runs diagonally: the group is turned so that its x axis points to the sea.
  const g = new Group();
  g.rotation.y = -Math.PI / 4;
  const land = new Mesh(
    new BoxGeometry(GROUND, 0.4, GROUND),
    mat(COLORS.grass),
  );
  land.position.set(-BEACH_HALF - GROUND / 2, -0.2, 0);
  const sand = new Mesh(
    new BoxGeometry(2 * BEACH_HALF + 0.6, 0.4, GROUND),
    mat(COLORS.sand),
  );
  sand.position.set(0.3, -0.2, 0);
  g.add(land, sand);
  return g;
}

function tree(o: Obstacle, i: number): Group {
  const g = new Group();
  const trunk = new Mesh(
    new CylinderGeometry(0.16, 0.22, 1.6, 8),
    mat(COLORS.trunk),
  );
  trunk.position.y = 0.8;
  const crown = new Mesh(
    new SphereGeometry(CROWN_RADIUS, 12, 10),
    mat(i % 2 ? COLORS.leaf : COLORS.leaf2),
  );
  crown.position.y = 2.3;
  g.add(trunk, crown);
  g.position.set(o.x, 0, o.z);
  return g;
}

function rock(o: Obstacle, i: number): Mesh {
  const m = new Mesh(new IcosahedronGeometry(o.r, 0), mat(COLORS.rock));
  m.position.set(o.x, o.r * 0.35 + SEA_LEVEL * 0.2, o.z);
  m.scale.y = 0.8;
  m.rotation.set(i, i * 2, 0);
  return m;
}

/** A small hut at the start; its door faces the sea. */
function hut(): Group {
  const g = new Group();
  const walls = new Mesh(new BoxGeometry(3, 2.1, 2.6), mat(COLORS.hut));
  walls.position.y = 1.05;
  const roof = new Mesh(new ConeGeometry(2.5, 1.3, 4), mat(COLORS.roof));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.75;
  const door = new Mesh(new BoxGeometry(0.9, 1.5, 0.1), mat(COLORS.door));
  door.position.set(0, 0.75, 1.3);
  g.add(walls, roof, door);
  g.position.set(HUT.x, 0, HUT.z);
  // The front (+z) looks towards the sea.
  g.rotation.y = Math.PI / 4;
  g.userData['role'] = 'hut';
  return g;
}

function clouds(): World['clouds'] {
  const group = new Group();
  const materials: MeshLambertMaterial[] = [];
  // Fixed spots: white ones over the island, dark ones over the sea.
  const spots: [number, number, number, number][] = [
    [-30, 24, -20, 0],
    [-8, 28, 30, 0],
    [-40, 26, 12, 0],
    [14, 20, -12, 1],
    [26, 18, 20, 1],
    [30, 22, -22, 1],
    [6, 19, 30, 1],
    [38, 20, 4, 1],
  ];
  for (const [x, y, z, storm] of spots) {
    const material = mat(storm ? COLORS.cloudStorm : COLORS.cloudSunny);
    materials.push(material);
    const cloud = new Group();
    for (let k = 0; k < 4; k++) {
      const puff = new Mesh(new SphereGeometry(3 + k * 0.4, 10, 8), material);
      puff.position.set(k * 3.4 - 5, (k % 2) * 0.8, 0);
      puff.scale.y = 0.55;
      cloud.add(puff);
    }
    cloud.position.set(x, y, z);
    group.add(cloud);
  }
  return { group, materials };
}

export function buildWorld(): World {
  const group = new Group();
  group.add(ground());

  const seaMaterial = new MeshLambertMaterial({
    color: SUNNY.sea,
    flatShading: true,
  });
  const seaGeometry = new PlaneGeometry(
    GROUND,
    GROUND,
    SEA_SEGMENTS,
    SEA_SEGMENTS,
  ).rotateX(-Math.PI / 2);
  const sea = new Mesh(seaGeometry, seaMaterial);
  sea.position.y = SEA_LEVEL;
  group.add(sea);

  TREES.forEach((t, i) => group.add(tree(t, i)));
  ROCKS.forEach((r, i) => group.add(rock(r, i)));
  group.add(hut());
  const cloudSet = clouds();
  group.add(cloudSet.group);

  const sun = new DirectionalLight(COLORS.sunColor, SUNNY.sun);
  sun.position.set(-4, 10, 6);
  const hemi = new HemisphereLight(
    COLORS.hemiSky,
    COLORS.hemiGround,
    SUNNY.hemi,
  );
  group.add(sun, hemi);

  const positions = seaGeometry.getAttribute('position');
  const base = Float32Array.from(positions.array);
  const animateSea = (t: number, amp: number): void => {
    for (let i = 0; i < positions.count; i++) {
      const x = base[i * 3] ?? 0;
      const z = base[i * 3 + 2] ?? 0;
      // Calm at the beach, rougher further out; stays under the land.
      const d = (x + z) * Math.SQRT1_2;
      const rough = Math.min(1, Math.max(0, (d - BEACH_HALF) / 14));
      positions.setY(i, waveHeight(x, z, t, amp) * rough);
    }
    positions.needsUpdate = true;
  };
  animateSea(0, SUNNY.amp);
  return { group, sun, hemi, sea, seaMaterial, clouds: cloudSet, animateSea };
}

/** A small boat; the walker stands in it. It looks along local +z. */
export function createBoat(): Group {
  const g = new Group();
  const hull = new Mesh(new BoxGeometry(1.5, 0.4, 2.2), mat(COLORS.hull));
  hull.position.y = 0.1;
  const bow = new Mesh(new ConeGeometry(0.75, 1, 4), mat(COLORS.hull));
  bow.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  bow.scale.set(1, 1, 0.38);
  bow.position.set(0, 0.1, 1.6);
  const rim = new Mesh(new BoxGeometry(1.58, 0.08, 2.28), mat(COLORS.rim));
  rim.position.y = 0.34;
  g.add(hull, bow, rim);
  g.userData['role'] = 'boat';
  return g;
}

/** Radius of the visible rim of the room (small stones on the border). */
export function createRim(): Group {
  const g = new Group();
  const stone = mat(COLORS.rock);
  const count = 72;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const m = new Mesh(
      new IcosahedronGeometry(0.55 + (i % 3) * 0.12, 0),
      stone,
    );
    m.position.set(
      Math.cos(a) * (ROOM_RADIUS + 0.5),
      -0.05,
      Math.sin(a) * (ROOM_RADIUS + 0.5),
    );
    m.rotation.set(i, i * 1.3, 0);
    g.add(m);
  }
  return g;
}
