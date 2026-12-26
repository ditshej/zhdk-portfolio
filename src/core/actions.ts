/** Shared input actions. Rooms read actions, never keys. */
export type Action =
  'moveUp' | 'moveDown' | 'moveLeft' | 'moveRight' | 'interact' | 'cancel';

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
  /** Last clicked/tapped floor point, until it is consumed by the room or cancelled. */
  readonly target: Point | null;
}

/** Tracks held actions and one-shot presses; the DOM layer feeds it. */
export class ActionTracker {
  private held = new Set<Action>();
  private interactPressed = false;
  private cancelPressed = false;
  private target: Point | null = null;

  keyDown(code: string): Action | null {
    const action = actionForKey(code);
    if (!action) return null;
    if (action === 'interact') this.interactPressed = true;
    else if (action === 'cancel') this.cancelPressed = true;
    else this.held.add(action);
    return action;
  }

  keyUp(code: string): void {
    const action = actionForKey(code);
    if (action) this.held.delete(action);
  }

  /** Releases all held actions, e.g. when the window loses focus. */
  releaseAll(): void {
    this.held.clear();
  }

  setTarget(point: Point | null): void {
    this.target = point;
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
      target: this.cancelPressed ? null : this.target,
    };
    if (this.cancelPressed) this.target = null;
    this.interactPressed = false;
    this.cancelPressed = false;
    return state;
  }

  /** Called by a room when it reached the target. */
  clearTarget(): void {
    this.target = null;
  }
}
