import { actionForKey, type ActionTracker } from '../core/actions';

/** Binds keyboard events to the tracker. `isBlocked` pauses game input, e.g. while the menu is open. */
export function bindKeyboard(
  tracker: ActionTracker,
  isBlocked: () => boolean,
): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || isBlocked() || e.ctrlKey || e.metaKey || e.altKey)
      return;
    const el = e.target as HTMLElement | null;
    // Enter/Space on a focused button or field belong to that control.
    if (
      (e.code === 'Enter' || e.code === 'Space') &&
      el?.closest('button, a, input, select, textarea')
    )
      return;
    if (!actionForKey(e.code)) return;
    e.preventDefault();
    if (!e.repeat) tracker.keyDown(e.code);
  };
  const onKeyUp = (e: KeyboardEvent) => tracker.keyUp(e.code);
  const onBlur = () => tracker.releaseAll();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}
