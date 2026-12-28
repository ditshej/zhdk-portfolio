import { describe, expect, it } from 'vitest';
import {
  approachTile,
  talkerInFront,
  tileInFront,
  type Talker,
} from './interact';

const bar: Talker = {
  id: 'barkeeper',
  tiles: [
    { c: 8, r: 2 },
    { c: 9, r: 2 },
  ],
};
const player: Talker = { id: 'p1', tiles: [{ c: 4, r: 5 }] };
const all = [bar, player];

describe('tileInFront', () => {
  it('is the neighbour tile in the facing direction, wherever the walker stands in its tile', () => {
    for (const x of [3.3, 3.5, 3.7]) {
      expect(tileInFront({ x, z: 5.5 }, 'right')).toEqual({ c: 4, r: 5 });
      expect(tileInFront({ x: 5 + (x - 3), z: 5.5 }, 'left')).toEqual({
        c: 4,
        r: 5,
      });
    }
    expect(tileInFront({ x: 4.5, z: 6.5 }, 'up')).toEqual({ c: 4, r: 5 });
    expect(tileInFront({ x: 4.5, z: 4.5 }, 'down')).toEqual({ c: 4, r: 5 });
  });
});

describe('talkerInFront', () => {
  it('finds the person the walker looks at', () => {
    expect(talkerInFront(all, { x: 3.5, z: 5.5 }, 'right')).toBe(player);
    expect(talkerInFront(all, { x: 9.5, z: 3.5 }, 'up')).toBe(bar);
  });
  it('finds nothing when looking away or when someone is further off', () => {
    expect(talkerInFront(all, { x: 3.5, z: 5.5 }, 'left')).toBeNull();
    expect(talkerInFront(all, { x: 3.5, z: 5.5 }, 'up')).toBeNull();
    expect(talkerInFront(all, { x: 2.5, z: 5.5 }, 'right')).toBeNull();
    expect(talkerInFront([], { x: 3.5, z: 5.5 }, 'right')).toBeNull();
  });
});

describe('approachTile', () => {
  const free = (t: { c: number; r: number }) =>
    !(t.c === 3 && t.r === 5) && t.c >= 1 && t.c <= 12;
  it('picks the free neighbour nearest to the walker, looking at the person', () => {
    const a = approachTile(player, free, { c: 4, r: 8 });
    expect(a).toEqual({ tile: { c: 4, r: 6 }, facing: 'up' });
    const b = approachTile(player, free, { c: 4, r: 1 });
    expect(b).toEqual({ tile: { c: 4, r: 4 }, facing: 'down' });
  });
  it('is null when every neighbour is blocked', () => {
    expect(approachTile(player, () => false, { c: 1, r: 1 })).toBeNull();
  });
});
