import { Vector3 } from 'three';
import type { CameraPose } from '../../core/room';
import type { PathShape } from '../../core/sphere';

/** Radius of the sphere. */
export const RADIUS = 3;

/** Path, camera and layout of the sphere room (the same for every style). */
export interface Variant {
  shape: PathShape;
  /** Distance of the first and last element from the ends of an open path. */
  margin: number;
  /** Unit point on the sphere (local frame) for the path parameter `s`. */
  local(s: number): Vector3;
  /** World direction the ghost walks in (horizontal, unit). */
  forward: Vector3;
  pose: CameraPose;
  /** Path parameter per second. */
  speed: number;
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

/** The spiral room: walk along it with A/D, the sphere turns under the ghost. */
export const SPIRAL_VARIANT: Variant = {
  shape: SPIRAL,
  margin: 1.2,
  local: spiral,
  forward: new Vector3(1, 0, 0),
  pose: { position: [0, 3.5, 16], target: [0, 0.8, 0], span: 10 },
  speed: 2.2,
};
