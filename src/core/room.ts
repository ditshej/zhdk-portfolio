import type { Scene } from 'three';
import type { ActionState } from './actions';
import type { TranslationKey } from '../i18n/types';

/** What the core hands to a room when it is mounted. */
export interface RoomContext {
  scene: Scene;
  /** Tells the core the current target was reached. */
  clearTarget(): void;
}

/** A room is one module in `src/rooms/<id>/`. */
export interface Room {
  mount(ctx: RoomContext): void;
  update(dt: number, actions: ActionState): void;
  unmount(): void;
  /** Read-only state for tests (exposed via `window.__game` in dev/e2e builds). */
  debugState?(): Record<string, unknown>;
}

/** Registry entry. The room instance is created fresh on each visit. */
export interface RoomModule {
  id: string;
  titleKey: TranslationKey;
  create(): Room;
}
