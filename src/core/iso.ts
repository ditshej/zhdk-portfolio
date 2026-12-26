import type { ActionState } from './actions';

const SQRT1_2 = Math.SQRT1_2;

/**
 * Turns screen-aligned movement (right/up) into a world direction on the floor,
 * for the isometric camera at (+x, +y, +z) looking at the origin.
 * Diagonal input is normalised so it is not faster than straight input.
 */
export function moveToWorld(move: ActionState['move']): {
  x: number;
  z: number;
} {
  const length = Math.hypot(move.x, move.y);
  if (length === 0) return { x: 0, z: 0 };
  const sx = move.x / length;
  const sy = move.y / length;
  // right = (1, 0, -1)/sqrt2, up (away from viewer) = (-1, 0, -1)/sqrt2
  return { x: (sx - sy) * SQRT1_2, z: (-sx - sy) * SQRT1_2 };
}
