import type { Point } from '../../core/actions';
import { fromShore, type Obstacle, type Spot } from '../../core/leviathan';

/** Where the walker starts (on the island, looking to the sea) and the hut behind it. */
export const START: Point = fromShore(-14, 0);
export const START_HEADING = Math.PI / 4;
export const HUT: Point = fromShore(-22, 0);
/** The door of the hut faces the sea; walking into it leads back to the entrance garden. */
export const HUT_DOOR: Point = fromShore(-20.6, 0);
export const HUT_DOOR_RADIUS = 0.9;
export const EXIT_ROOM = 'entrance';

const o = (u: number, v: number, r: number): Obstacle => ({
  ...fromShore(u, v),
  r,
});

/** Trees and rocks: the walker cannot pass them and the camera does not look through them. */
export const TREES: readonly Obstacle[] = [
  o(-8, -10, 0.5),
  o(-12, 9, 0.5),
  o(-6, 14, 0.5),
  o(-15, -6, 0.5),
  o(-24, 12, 0.5),
  o(-27, -9, 0.5),
  o(-10, -16, 0.5),
  o(-30, 3, 0.5),
  o(-4, 22, 0.5),
  o(-16, 17, 0.5),
];

export const ROCKS: readonly Obstacle[] = [
  o(-8, 5.5, 0.9),
  o(-3, -7, 1.1),
  o(-1, 12, 0.8),
  o(0.5, -14, 1),
  o(10, 5, 1.3),
  o(18, -12, 1.5),
  o(14, 16, 1.2),
];

/** Radius of a tree crown (the walker only bumps into the trunk, the camera must also avoid the crown). */
export const CROWN_RADIUS = 1.1;

export const OBSTACLES: readonly Obstacle[] = [...TREES, ...ROCKS];

/** The hut is not a wall for the walker (its door is the way out), but the camera must not look into it. */
export const CAMERA_ONLY: readonly Obstacle[] = [
  { ...HUT, r: 2.2 },
  ...TREES.map((t) => ({ ...t, r: CROWN_RADIUS })),
];

/** Placeholder spots: near one, E opens a card (texts `leviathan.spot.<id>.title/text`). */
export interface LeviathanSpot extends Spot {
  /** Accent colour of the card (CSS). */
  color: string;
}

export const SPOTS: readonly LeviathanSpot[] = [
  { id: 'island', ...fromShore(-10, -3), reach: 2.5, color: '#e8b04a' },
  { id: 'sea', ...fromShore(10, 0), reach: 3, color: '#4aa3c8' },
];
