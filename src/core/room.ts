import type { Scene } from 'three';
import type { Action, ActionState, Point } from './actions';
import type { TranslationKey } from '../i18n/types';

/**
 * A fixed camera of its own (rooms with a sphere). Without a pose the room uses the
 * isometric follow camera. `span` is the visible world size along the shorter screen
 * side (orthographic); with `fov` (degrees, along the shorter side) the camera is a perspective one.
 */
export interface CameraPose {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  span: number;
  fov?: number;
  /**
   * `position` and `target` are offsets from the camera focus (`setCameraFocus`), so the
   * camera follows the room's own focus instead of standing still.
   */
  follow?: boolean;
  /** Up direction of the camera (needed when it looks straight down). */
  up?: readonly [number, number, number];
}

/** The large card of a coloured spot: all texts are already translated. */
export interface CardView {
  /** Accent colour (CSS). */
  color: string;
  title: string;
  text: string;
  closeLabel: string;
  /** A link that opens in a new tab. */
  link?: { href: string; label: string };
}

/** What the core hands to a room when it is mounted. */
export interface RoomContext {
  scene: Scene;
  /** Tells the core the current target was reached. */
  clearTarget(): void;
  /** Where the camera looks. `snap` jumps there instead of following smoothly. */
  setCameraFocus(point: Point, snap?: boolean): void;
  /** Round bounds of the floor (radius around the origin): the camera stays inside, up to a narrow edge. */
  setCameraBounds(radius: number | null): void;
  /** Floor points (a house at the ghost's door) that must stay in view, even past the bounds; null clears them. */
  setCameraKeep(points: readonly Point[] | null): void;
  /** Sets a camera of its own; null returns to the isometric follow camera. */
  setCameraPose(pose: CameraPose | null): void;
  /** Holds or releases a movement action (on-screen buttons). */
  holdAction(action: Action, on: boolean): void;
  /** Sets the scene background colour; null keeps the page colour. */
  setBackground(color: number | null): void;
  /** Covers the picture with a dark veil: 0 = clear, 1 = black. The core clears it when a room is left. */
  setFade(level: number): void;
  /** Visible world size (width, height) of a camera with an own pose, for rooms that clamp their own focus. */
  cameraView(): { width: number; height: number };
  /** Translates a key into the active language. */
  text(key: TranslationKey): string;
  /** Calls `listener` after each language change; returns the function that stops it. */
  onLocale(listener: () => void): () => void;
  /** Room the visitor came from (null on a direct load); lets a room place the walker at the door. */
  arrivedFrom: string | null;
  /** Place named in the URL (`#/<room>/<place>`), or null. A room that knows it puts the walker there; unknown ones are ignored. */
  place: string | null;
  /** Leaves for another room (changes the URL hash). */
  goTo(roomId: string): void;
  /** Shows the text box at the bottom of the handheld picture with this text, or hides it with null. */
  setDialog(text: string | null): void;
  /** Shows the large card over the handheld picture, or hides it with null. */
  setCard(card: CardView | null): void;
  /**
   * Opens the book `id` (from `content/<id>/`) on page 1 as a large modal; the walker stands still
   * while it is open. `theme` picks its look (`data-theme`, default `default`). False for an
   * unknown book. The core closes it on a room switch.
   */
  openBook(id: string, theme?: string): boolean;
  /** Shows a short notice made of these keys (joined by the menu), or hides it with null. */
  setNotice(keys: readonly TranslationKey[] | null): void;
}

/** A room is one module in `src/rooms/<id>/`. */
export interface Room {
  mount(ctx: RoomContext): void;
  update(dt: number, actions: ActionState): void;
  unmount(): void;
  /** Real shadows on or off (called after mount and on every change). */
  setShadows?(on: boolean): void;
  /** Entries of the projects list: a pick id (`house:<n>`) and the title key. */
  projects?(): readonly { pick: string; titleKey: TranslationKey }[];
  /** World point of the door that leads to this room (for the door zoom), or null. */
  doorPoint?(roomId: string): Point | null;
  /** Test hook: moves the walker to a point (dev/e2e builds only). */
  teleport?(point: Point): void;
  /** Read-only state for tests (exposed via `window.__game` in dev/e2e builds). */
  debugState?(): Record<string, unknown>;
}

/** Registry entry. The room instance is created fresh on each visit. */
export interface RoomModule {
  id: string;
  titleKey: TranslationKey;
  create(): Room;
  /** Handheld picture (160×144 game pixels, whole-number scale, calm border) instead of the full window. */
  pixelView?: boolean;
  /** `false`: the room has no shadows, so the shadow question is not asked there. Default: asked. */
  shadows?: boolean;
  /** Own hint texts for the bottom line (desktop / touch) instead of the entrance ones. */
  hintKey?: TranslationKey;
  hintTouchKey?: TranslationKey;
  /** Menu entry that leads out of the room: target room id and label key. */
  exitTo?: { room: string; labelKey: TranslationKey };
}
