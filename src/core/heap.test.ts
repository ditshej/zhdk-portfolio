import { describe, expect, it } from 'vitest';
import { MinHeap } from './heap';

const drain = <T>(h: MinHeap<T>): T[] => {
  const out: T[] = [];
  while (h.size > 0) out.push(h.pop() as T);
  return out;
};

describe('MinHeap', () => {
  it('is empty at first', () => {
    const h = new MinHeap<string>();
    expect(h.size).toBe(0);
    expect(h.pop()).toBeUndefined();
  });

  it('pops in order of priority', () => {
    const h = new MinHeap<number>();
    for (const p of [5, 1, 4, 2, 3, 0, 9, 7]) h.push(p, p);
    expect(drain(h)).toEqual([0, 1, 2, 3, 4, 5, 7, 9]);
  });

  it('pops equal priorities in insertion order', () => {
    const h = new MinHeap<string>();
    for (const s of ['a', 'b', 'c', 'd', 'e', 'f']) h.push(s, 1);
    h.push('first', 0);
    expect(drain(h)).toEqual(['first', 'a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('keeps working when pushes and pops are mixed', () => {
    const h = new MinHeap<number>();
    h.push(3, 3);
    h.push(1, 1);
    expect(h.pop()).toBe(1);
    h.push(2, 2);
    h.push(0, 0);
    expect(drain(h)).toEqual([0, 2, 3]);
  });

  it('sorts a pseudo-random sequence like Array.sort (lazy deletion: duplicates allowed)', () => {
    const h = new MinHeap<number>();
    let s = 12345;
    const values: number[] = [];
    for (let n = 0; n < 500; n++) {
      s = (s * 1103515245 + 12345) % 2147483648;
      const v = s % 50; // many duplicates
      values.push(v);
      h.push(v, v);
    }
    expect(drain(h)).toEqual(values.sort((a, b) => a - b));
  });
});
