/** localStorage key of the shadow switch. */
export const SHADOWS_KEY = 'zhdk-portfolio.shadows';

/**
 * Whether real shadows are on: a stored choice wins; without one, shadows are
 * on for devices without touch and off for touch devices (`(pointer: coarse)`).
 */
export function resolveShadows(
  stored: string | null | undefined,
  coarsePointer: boolean,
): boolean {
  if (stored === 'on') return true;
  if (stored === 'off') return false;
  return !coarsePointer;
}

/** Reads the stored choice (storage may be missing or throw, e.g. private mode). */
export function loadShadows(
  storage: Pick<Storage, 'getItem'> | undefined,
  coarsePointer: boolean,
): boolean {
  try {
    return resolveShadows(storage?.getItem(SHADOWS_KEY), coarsePointer);
  } catch {
    return resolveShadows(null, coarsePointer);
  }
}

/** Stores the choice; failures are ignored (the switch still works for this visit). */
export function saveShadows(
  storage: Pick<Storage, 'setItem'> | undefined,
  on: boolean,
): void {
  try {
    storage?.setItem(SHADOWS_KEY, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
}

/**
 * Whether to ask once whether shadows should be on: only on a touch device
 * (where they start off) and only while no choice is stored.
 */
export function shouldAskShadows(
  stored: string | null | undefined,
  coarsePointer: boolean,
): boolean {
  return coarsePointer && stored !== 'on' && stored !== 'off';
}

/** Reads the stored value (null when missing or when storage throws). */
export function storedShadows(
  storage: Pick<Storage, 'getItem'> | undefined,
): string | null {
  try {
    return storage?.getItem(SHADOWS_KEY) ?? null;
  } catch {
    return null;
  }
}
