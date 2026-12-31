/** Pure helpers of the book modal: page numbers and swipe detection. */

/** Page index after turning by `delta`, kept inside 0..count-1. */
export function turnPage(index: number, delta: number, count: number): number {
  return Math.max(0, Math.min(count - 1, index + delta));
}

/** Shortest horizontal distance (px) that counts as a swipe. */
export const SWIPE_MIN = 48;

/**
 * Page direction of a finger move: 1 = next (finger moved left), -1 = back, 0 = no swipe
 * (too short, or more vertical than horizontal, e.g. a scroll).
 */
export function swipeDirection(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
