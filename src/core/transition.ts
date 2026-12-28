/** Door zoom between the entrance garden and a project room (pure logic, no DOM). */

/** `in`: into the project room (zoom into the door); `out`: back to the garden (zoom out of the door). */
export type TransitionKind = 'in' | 'out';

/** Pairs of rooms that get the door zoom. Everything else switches at once. */
const DOOR_ROOMS: Readonly<Record<string, string>> = {
  entrance: 'leviathan',
};

/** The door zoom for a switch from one room to another, or null for a plain switch. */
export function transitionKind(
  from: string | null,
  to: string | null,
): TransitionKind | null {
  if (!from || !to || from === to) return null;
  if (DOOR_ROOMS[from] === to) return 'in';
  if (DOOR_ROOMS[to] === from) return 'out';
  return null;
}

/** Seconds of the dark-going half and of the clearing half; together about 1 s. */
export const COVER_SECONDS = 0.5;
export const REVEAL_SECONDS = 0.5;
/** Reduced motion: only a short fade, no zoom. */
export const REDUCED_SECONDS = 0.2;
/** Scale of the picture at the end of the zoom (the door fills the screen). */
export const MAX_ZOOM = 8;

/** What the picture looks like at one moment. */
export interface TransitionFrame {
  /** Scale of the picture around the door (1 = normal). */
  zoom: number;
  /** Darkness of the veil: 0 = clear, 1 = black. */
  dark: number;
  /** The first half is over: the room has to be switched now. */
  switched: boolean;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeIn = (t: number): number => t * t * t;
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** Frame of a transition at `elapsed` seconds. */
export function transitionFrame(
  kind: TransitionKind,
  elapsed: number,
  reduced: boolean,
): TransitionFrame {
  const cover = reduced ? REDUCED_SECONDS / 2 : COVER_SECONDS;
  const reveal = reduced ? REDUCED_SECONDS / 2 : REVEAL_SECONDS;
  if (elapsed < cover) {
    const t = clamp01(elapsed / cover);
    return {
      // Going in, the camera flies into the door; going out, the old room only goes dark.
      zoom: reduced || kind === 'out' ? 1 : 1 + (MAX_ZOOM - 1) * easeIn(t),
      dark: t,
      switched: false,
    };
  }
  const t = clamp01((elapsed - cover) / reveal);
  return {
    // Going out, the camera comes out of the door; going in, the new room just clears.
    zoom: reduced || kind === 'in' ? 1 : 1 + (MAX_ZOOM - 1) * (1 - easeOut(t)),
    dark: 1 - t,
    switched: true,
  };
}

/** Total length of a transition in seconds. */
export function transitionSeconds(reduced: boolean): number {
  return reduced ? REDUCED_SECONDS : COVER_SECONDS + REVEAL_SECONDS;
}
