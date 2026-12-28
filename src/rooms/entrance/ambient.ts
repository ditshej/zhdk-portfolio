import {
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  type Object3D,
} from 'three';
import type { Circle, ParkLayout } from '../../core/garden';
import { PARK } from './palette';
import { treeName, Y_POND_RING } from './scene';

const RINGS = 3;
const RING_PERIOD = 6; // seconds for a ring to grow from the middle to the shore
const BUTTERFLIES = 3;
const SWAY = 0.025; // radians
const FLAP = 16; // wing beats in radians per second

/** True when the visitor asked the system for less motion. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

export interface Ambient {
  group: Group;
  /** Moves rings, tree crowns and butterflies; `time` in seconds. */
  update(time: number): void;
  /** Switches all three on or off (off = still and hidden). */
  setEnabled(on: boolean): void;
  readonly enabled: boolean;
}

/**
 * Small ambient motion: slow rings on the pond, swaying trees and a few
 * butterflies above the flowers. Geometry is shared; the whole thing costs a
 * handful of draw calls and moves only transforms.
 */
export function createAmbient(
  layout: ParkLayout,
  garden: Object3D,
  options: { butterflies?: boolean; ringColor?: number } = {},
): Ambient {
  const { butterflies = true, ringColor = PARK.pondRing } = options;
  const group = new Group();
  const pond: Circle = layout.plan.pond;
  // Looked up once: a name search walks the whole scene.
  const crowns = layout.trees.map((_, i) =>
    garden.getObjectByName(treeName(i)),
  );

  const ringGeometry = new RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: RINGS }, () => {
    const mesh = new Mesh(
      ringGeometry,
      new MeshBasicMaterial({
        color: ringColor,
        transparent: true,
        depthWrite: false,
      }),
    );
    mesh.position.set(pond.x, Y_POND_RING, pond.z);
    return mesh;
  });

  const wingGeometry = new PlaneGeometry(0.22, 0.16).rotateX(-Math.PI / 2);
  wingGeometry.translate(0.11, 0, 0);
  const flowers = layout.flowers;
  const flyers = Array.from(
    { length: butterflies ? BUTTERFLIES : 0 },
    (_, k) => {
      const centre = flowers[
        Math.floor((flowers.length * (k + 0.5)) / BUTTERFLIES)
      ] ?? { x: 0, z: 0 };
      const material = new MeshBasicMaterial({
        color: PARK.flowers[(k + 1) % PARK.flowers.length] as number,
        side: DoubleSide,
      });
      const body = new Group();
      const left = new Mesh(wingGeometry, material);
      const right = new Mesh(wingGeometry, material);
      right.scale.x = -1;
      body.add(left, right);
      return { body, left, right, centre, phase: k * 2.1 };
    },
  );

  group.add(...rings, ...flyers.map((f) => f.body));
  let enabled = false;

  const update = (time: number) => {
    if (!enabled) return;
    rings.forEach((ring, k) => {
      const t = (time / RING_PERIOD + k / RINGS) % 1;
      const r = pond.r * (0.2 + 0.75 * t);
      ring.scale.set(r, 1, r);
      ring.material.opacity = 0.55 * (1 - t);
    });
    layout.trees.forEach((t, i) => {
      const tree = crowns[i];
      if (!tree) return;
      tree.rotation.z = SWAY * Math.sin(time * 0.9 + t.x * 0.7);
      tree.rotation.x = SWAY * 0.6 * Math.sin(time * 0.7 + t.z * 0.5);
    });
    flyers.forEach((f) => {
      const a = time * 0.5 + f.phase;
      const x = f.centre.x + Math.cos(a) * 1.4;
      const z = f.centre.z + Math.sin(a * 2) * 0.9;
      const beat = Math.sin(time * FLAP + f.phase);
      f.body.position.set(x, 0.9 + 0.25 * Math.sin(a * 3), z);
      f.body.rotation.y = Math.atan2(-Math.sin(a) * 1.4, Math.cos(2 * a) * 1.8);
      f.left.rotation.z = 0.2 + 0.7 * beat;
      f.right.rotation.z = -(0.2 + 0.7 * beat);
    });
  };

  return {
    group,
    update,
    get enabled() {
      return enabled;
    },
    setEnabled(on) {
      enabled = on;
      group.visible = on;
      if (!on) {
        crowns.forEach((tree) => tree?.rotation.set(0, 0, 0));
      }
    },
  };
}
