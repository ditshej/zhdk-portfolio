/** Shared input actions. Rooms read actions, never keys. */
export type Action =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'interact'
  | 'cancel'
  | 'glasses';

const KEY_MAP: Readonly<Record<string, Action>> = {
  KeyW: 'moveUp',
  ArrowUp: 'moveUp',
  KeyS: 'moveDown',
  ArrowDown: 'moveDown',
  KeyA: 'moveLeft',
  ArrowLeft: 'moveLeft',
  KeyD: 'moveRight',
  ArrowRight: 'moveRight',
  KeyE: 'interact',
  Enter: 'interact',
  Space: 'interact',
  KeyC: 'cancel',
  Escape: 'cancel',
  KeyG: 'glasses',
};

/** Maps a `KeyboardEvent.code` to an action, or null if the key is unbound. */
export function actionForKey(code: string): Action | null {
  return KEY_MAP[code] ?? null;
}

/** A point on the floor plane (world x/z). */
export interface Point {
  x: number;
  z: number;
}

/** What a room sees each frame. */
export interface ActionState {
  /** Movement axes in -1..1. x: right is +1. y: up (away from the viewer) is +1. */
  readonly move: { readonly x: number; readonly y: number };
  /** True for the one frame after interact was pressed. */
  readonly interact: boolean;
  /** True for the one frame after cancel was pressed. */
  readonly cancel: boolean;
  /** True for the one frame after the glasses key was pressed. */
  readonly glasses: boolean;
  /** Last clicked/tapped floor point, until it is consumed by the room or cancelled. */
  readonly target: Point | null;
  /** Id of the object that was tapped last (e.g. `house:2`), until it is consumed or cancelled. */
  readonly pick: string | null;
}

/** Tracks held actions and one-shot presses; the DOM layer feeds it. */
export class ActionTracker {
  private held = new Set<Action>();
  private interactPressed = false;
  private cancelPressed = false;
  private glassesPressed = false;
  private target: Point | null = null;
  private pick: string | null = null;

  keyDown(code: string): Action | null {
    const action = actionForKey(code);
    if (!action) return null;
    if (action === 'interact') this.interactPressed = true;
    else if (action === 'cancel') this.cancelPressed = true;
    else if (action === 'glasses') this.glassesPressed = true;
    else this.held.add(action);
    return action;
  }

  keyUp(code: string): void {
    const action = actionForKey(code);
    if (action) this.held.delete(action);
  }

  /** Holds or releases a movement action from an on-screen button; interact presses once. */
  hold(action: Action, on: boolean): void {
    // Interact is a one-shot press (as the key is); the others cannot be held.
    if (action === 'interact') {
      if (on) this.interactPressed = true;
      return;
    }
    if (action === 'cancel' || action === 'glasses') return;
    if (on) this.held.add(action);
    else this.held.delete(action);
  }

  /** Releases all held actions, e.g. when the window loses focus. */
  releaseAll(): void {
    this.held.clear();
  }

  /** `pick` is the id of a tapped object; a new tap on the ground (no pick) replaces it. */
  setTarget(point: Point | null, pick: string | null = null): void {
    this.target = point;
    this.pick = point ? pick : null;
  }

  /** Selects an object by id without a floor point (e.g. from the projects list). */
  setPick(pick: string): void {
    this.target = null;
    this.pick = pick;
  }

  /** Snapshot for one frame. Clears the one-shot presses. Cancel also clears the target. */
  poll(): ActionState {
    const h = this.held;
    const state: ActionState = {
      move: {
        x: (h.has('moveRight') ? 1 : 0) - (h.has('moveLeft') ? 1 : 0),
        y: (h.has('moveUp') ? 1 : 0) - (h.has('moveDown') ? 1 : 0),
      },
      interact: this.interactPressed,
      cancel: this.cancelPressed,
      glasses: this.glassesPressed,
      target: this.cancelPressed ? null : this.target,
      pick: this.cancelPressed ? null : this.pick,
    };
    if (this.cancelPressed) {
      this.target = null;
      this.pick = null;
    }
    this.interactPressed = false;
    this.cancelPressed = false;
    this.glassesPressed = false;
    return state;
  }

  /** A cancel that did not come from a key (e.g. a tap on the text box). */
  pressCancel(): void {
    this.cancelPressed = true;
  }

  /** An interact that did not come from a key (e.g. a tap on the text box). */
  pressInteract(): void {
    this.interactPressed = true;
  }

  /** Called by a room when it reached the target. */
  clearTarget(): void {
    this.target = null;
    this.pick = null;
  }
}
