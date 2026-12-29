import type { Circle } from '../../core/disc';

/** Radius of the round stone room (world units, centre at the origin). */
export const ROOM_RADIUS = 12;
/** Radius of the ghost (its body); the ring around it is only drawn. */
export const GHOST_RADIUS = 0.45;
/** The room the passage leads to. */
export const RESET_EXIT_ROOM = 'entrance';

/** Where the ghost stands on arrival: just inside the passage, looking into the room. */
export const RESET_START = { x: 0, z: -(ROOM_RADIUS - 2.4) } as const;

/** A named place: position and radius, no text yet. */
export type Spot = Circle;

const polar = (angleDeg: number, r: number): { x: number; z: number } => ({
  x: Math.cos((angleDeg * Math.PI) / 180) * r,
  z: Math.sin((angleDeg * Math.PI) / 180) * r,
});

/** Angle of the passage on the floor plane (x right, z down on screen): top of the picture. */
export const PASSAGE_ANGLE = -90;
/** Half width of the passage in world units (a cart is about 3.2 wide). */
export const PASSAGE_HALF_WIDTH = 1.7;

/** Torch places in equal angles (45°), none on the passage; the missing one has no torch. */
export const TORCH_COUNT = 8;
export const TORCH_OFFSET_DEG = 22.5;
export const TORCH_RING = ROOM_RADIUS - 0.9;
export const MISSING_TORCH_INDEX = 5;

export interface TorchPlace {
  index: number;
  x: number;
  z: number;
  angle: number;
  /** False: the place is empty. */
  present: boolean;
}

export const TORCHES: readonly TorchPlace[] = Array.from(
  { length: TORCH_COUNT },
  (_, index) => {
    const angle = TORCH_OFFSET_DEG + (360 / TORCH_COUNT) * index;
    return {
      index,
      angle,
      ...polar(angle, TORCH_RING),
      present: index !== MISSING_TORCH_INDEX,
    };
  },
);

const missing = TORCHES[MISSING_TORCH_INDEX] as TorchPlace;

/** The three companions near the middle: obstacles. Positions are the middle of the figure. */
export const ALDIR: Spot = { x: -2.2, z: 0.6, r: 0.5 };
export const DWARF: Spot = { x: 2.1, z: -0.5, r: 0.7 };
export const HALFLING: Spot = { x: 0.2, z: 2.3, r: 0.45 };

/** Named places. The shaft sits high in the wall, left of the passage as seen from inside. */
export const RESET_SPOTS = {
  aldir: ALDIR,
  dwarf: DWARF,
  halfling: HALFLING,
  missingTorch: { x: missing.x, z: missing.z, r: 0.6 },
  shaft: { ...polar(PASSAGE_ANGLE - 45, ROOM_RADIUS - 1.2), r: 1 },
  passage: {
    ...polar(PASSAGE_ANGLE, ROOM_RADIUS - 0.5),
    r: PASSAGE_HALF_WIDTH,
  },
} as const satisfies Record<string, Spot>;

/** The companions as obstacles. */
export const COMPANIONS: readonly Spot[] = [ALDIR, DWARF, HALFLING];

/** True when the ghost stands deep enough in the opening of the wall to leave through the passage. */
export function inPassage(p: { x: number; z: number }): boolean {
  return (
    p.z <= -(ROOM_RADIUS - 1.6) && Math.abs(p.x) <= PASSAGE_HALF_WIDTH - 0.3
  );
}
