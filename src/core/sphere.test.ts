import { describe, expect, test } from 'vitest';
import {
  RING,
  TAU,
  elementAt,
  itemAction,
  layoutItems,
  nearestElement,
  normalizePath,
  pathDelta,
  shorterDirection,
  spreadPositions,
  stepPath,
  stepToward,
  tapOutcome,
  type PathShape,
} from './sphere';

const OPEN: PathShape = { loop: false, length: 10 };

describe('normalizePath', () => {
  test('wraps a ring', () => {
    expect(normalizePath(TAU + 1, RING)).toBeCloseTo(1);
    expect(normalizePath(-1, RING)).toBeCloseTo(TAU - 1);
  });
  test('clamps an open path', () => {
    expect(normalizePath(-3, OPEN)).toBe(0);
    expect(normalizePath(12, OPEN)).toBe(10);
  });
});

describe('pathDelta and shorterDirection', () => {
  test('goes the short way around a ring', () => {
    expect(pathDelta(0.1, TAU - 0.1, RING)).toBeCloseTo(-0.2);
    expect(shorterDirection(0.1, TAU - 0.1, RING)).toBe(-1);
    expect(shorterDirection(TAU - 0.1, 0.1, RING)).toBe(1);
  });
  test('half a turn goes forward both ways', () => {
    expect(shorterDirection(0, Math.PI, RING)).toBe(1);
    expect(shorterDirection(Math.PI, 0, RING)).toBe(1);
  });
  test('goes the direct way on an open path', () => {
    expect(shorterDirection(1, 9, OPEN)).toBe(1);
    expect(shorterDirection(9, 1, OPEN)).toBe(-1);
  });
  test('0 when there already', () => {
    expect(shorterDirection(2, 2, RING)).toBe(0);
  });
});

describe('stepPath', () => {
  test('turns with the held direction', () => {
    expect(stepPath(0, 1, 2, 0.5, RING)).toBeCloseTo(1);
    expect(stepPath(0, -1, 2, 0.5, RING)).toBeCloseTo(TAU - 1);
    expect(stepPath(1, 0, 2, 0.5, RING)).toBe(1);
  });
  test('stops at the ends of an open path', () => {
    expect(stepPath(9.5, 1, 2, 1, OPEN)).toBe(10);
    expect(stepPath(0.5, -1, 2, 1, OPEN)).toBe(0);
  });
});

describe('stepToward', () => {
  test('walks the short way and arrives without overshooting', () => {
    let s = 0.2;
    const target = TAU - 0.2;
    let arrived = false;
    for (let i = 0; i < 100 && !arrived; i++) {
      ({ s, arrived } = stepToward(s, target, 1, 0.05, RING));
    }
    expect(arrived).toBe(true);
    expect(s).toBeCloseTo(target);
  });
  test('reports arrival at once when there', () => {
    expect(stepToward(3, 3, 1, 0.1, OPEN)).toEqual({ s: 3, arrived: true });
  });
});

describe('nearestElement and elementAt', () => {
  const positions = [0, 2, 4];
  test('finds the closest, also across the wrap', () => {
    expect(nearestElement(1.8, positions, RING)?.index).toBe(1);
    expect(nearestElement(TAU - 0.1, positions, RING)?.index).toBe(0);
  });
  test('null without elements', () => {
    expect(nearestElement(0, [], RING)).toBeNull();
  });
  test('elementAt needs to be within reach', () => {
    expect(elementAt(2.1, positions, RING, 0.3)).toBe(1);
    expect(elementAt(3, positions, RING, 0.3)).toBeNull();
  });
});

describe('layout', () => {
  test('a ring spreads evenly over a full turn', () => {
    const p = spreadPositions(4, RING);
    expect(p).toEqual([0, TAU / 4, TAU / 2, (TAU * 3) / 4]);
  });
  test('an open path spreads from end to end with a margin', () => {
    expect(spreadPositions(3, OPEN, 1)).toEqual([1, 5, 9]);
  });
  test('six items: a door at each end, four panels between', () => {
    const items = layoutItems(RING);
    expect(items.map((i) => i.id)).toEqual([
      'door',
      'item1',
      'item2',
      'item3',
      'item4',
      'exit',
    ]);
    expect(items[0]).toMatchObject({ kind: 'door', s: 0 });
    expect(items.filter((i) => i.kind === 'door')).toHaveLength(2);
    expect(items.at(-1)).toMatchObject({ id: 'exit', kind: 'door' });
  });
});

describe('tapOutcome', () => {
  test('opens when at the element, walks otherwise', () => {
    expect(tapOutcome(1, 1.1, RING, 0.3)).toBe('open');
    expect(tapOutcome(1, 3, RING, 0.3)).toBe('walk');
  });
});

describe('itemAction', () => {
  test('both doors lead to the entrance, panels open', () => {
    const items = layoutItems({ loop: false, length: 10 }, 1);
    const actions = items.map((i) => itemAction(i));
    expect(actions[0]).toEqual({ kind: 'room', room: 'entrance' });
    expect(actions[actions.length - 1]).toEqual({
      kind: 'room',
      room: 'entrance',
    });
    expect(actions.filter((a) => a.kind === 'panel')).toHaveLength(4);
  });
});
