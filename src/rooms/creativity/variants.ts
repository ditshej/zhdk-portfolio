import { Vector3 } from 'three';
import type { CameraPose } from '../../core/room';
import { RING, type PathShape } from '../../core/sphere';
import type { TranslationKey } from '../../i18n';

/** Radius of the sphere. */
export const RADIUS = 3;

/** One prototype of the sphere room: only camera, path and layout differ. */
export interface Variant {
  id: string;
  titleKey: TranslationKey;
  shape: PathShape;
  /** Distance of the first and last element from the ends of an open path. */
  margin: number;
  /** Unit point on the sphere (local frame) for the path parameter `s`. */
  local(s: number): Vector3;
  /** World direction the ghost walks in (horizontal, unit). */
  forward: Vector3;
  /** Side of the element that faces the camera: sideways, or back toward the walker. */
  itemFront: 'side' | 'back';
  pose: CameraPose;
  /** Path parameter per second. */
  speed: number;
}

/** A great circle through the top: the ring that turns like a wheel. */
function ring(s: number): Vector3 {
  return new Vector3(Math.sin(s), Math.cos(s), 0);
}

const SPIRAL_TURNS = 2.5;
const SPIRAL_LAT = (62 * Math.PI) / 180;
export const SPIRAL: PathShape = {
  loop: false,
  length: SPIRAL_TURNS * Math.PI * 2,
};

/** A spiral from the bottom to the top of the sphere. */
function spiral(s: number): Vector3 {
  const lat = -SPIRAL_LAT + (2 * SPIRAL_LAT * s) / SPIRAL.length;
  return new Vector3(
    Math.cos(lat) * Math.cos(s),
    Math.sin(lat),
    Math.cos(lat) * Math.sin(s),
  );
}

const dir = (deg: number) =>
  new Vector3(
    Math.cos((deg * Math.PI) / 180),
    0,
    -Math.sin((deg * Math.PI) / 180),
  );

export const VARIANTS: readonly Variant[] = [
  {
    id: 'creativity-p1',
    titleKey: 'room.creativity-p1.title',
    shape: RING,
    margin: 0,
    local: ring,
    forward: dir(0),
    itemFront: 'side',
    pose: { position: [0, 0.2, 16], target: [0, 0.2, 0], span: 11.5 },
    speed: 1.1,
  },
  {
    id: 'creativity-p2',
    titleKey: 'room.creativity-p2.title',
    shape: RING,
    margin: 0,
    local: ring,
    forward: new Vector3(0, 0, -1),
    itemFront: 'back',
    pose: { position: [0, 5.2, 8.5], target: [0, 2.7, -2], span: 0, fov: 62 },
    speed: 1.1,
  },
  {
    id: 'creativity-p3',
    titleKey: 'room.creativity-p3.title',
    shape: RING,
    margin: 0,
    local: ring,
    forward: dir(30),
    itemFront: 'side',
    pose: { position: [0, 12, 10], target: [0, 0.6, 0], span: 10.5 },
    speed: 1.1,
  },
  {
    id: 'creativity-p4',
    titleKey: 'room.creativity-p4.title',
    shape: SPIRAL,
    margin: 1.2,
    local: spiral,
    forward: dir(0),
    itemFront: 'side',
    pose: { position: [0, 3.5, 16], target: [0, 0.8, 0], span: 10 },
    speed: 2.2,
  },
  {
    id: 'creativity-p5',
    titleKey: 'room.creativity-p5.title',
    shape: RING,
    margin: 0,
    local: ring,
    forward: dir(45),
    itemFront: 'side',
    pose: { position: [10, 10, 10], target: [0, 0.2, 0], span: 10.5 },
    speed: 1.1,
  },
];
