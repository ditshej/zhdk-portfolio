import { describe, expect, it } from 'vitest';
import { swipeDirection, turnPage } from './bookturn';

describe('turnPage', () => {
  it('turns and stays inside the book', () => {
    expect(turnPage(0, 1, 3)).toBe(1);
    expect(turnPage(2, 1, 3)).toBe(2);
    expect(turnPage(0, -1, 3)).toBe(0);
    expect(turnPage(2, -1, 3)).toBe(1);
  });
});

describe('swipeDirection', () => {
  it('left swipe is next, right swipe is back', () => {
    expect(swipeDirection(-80, 5)).toBe(1);
    expect(swipeDirection(80, -5)).toBe(-1);
  });
  it('ignores short and vertical moves', () => {
    expect(swipeDirection(-20, 0)).toBe(0);
    expect(swipeDirection(-60, 80)).toBe(0);
    expect(swipeDirection(0, 0)).toBe(0);
  });
});
