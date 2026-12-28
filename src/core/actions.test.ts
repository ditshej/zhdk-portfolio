import { describe, expect, it } from 'vitest';
import { ActionTracker, actionForKey } from './actions';

describe('actionForKey', () => {
  it.each([
    ['KeyW', 'moveUp'],
    ['ArrowUp', 'moveUp'],
    ['KeyS', 'moveDown'],
    ['ArrowDown', 'moveDown'],
    ['KeyA', 'moveLeft'],
    ['ArrowLeft', 'moveLeft'],
    ['KeyD', 'moveRight'],
    ['ArrowRight', 'moveRight'],
    ['KeyE', 'interact'],
    ['Enter', 'interact'],
    ['Space', 'interact'],
    ['KeyC', 'cancel'],
    ['Escape', 'cancel'],
  ])('%s -> %s', (code, action) => {
    expect(actionForKey(code)).toBe(action);
  });

  it('returns null for unbound keys', () => {
    expect(actionForKey('KeyZ')).toBeNull();
    expect(actionForKey('')).toBeNull();
  });
});

describe('ActionTracker', () => {
  it('reports held movement and releases it', () => {
    const t = new ActionTracker();
    t.keyDown('KeyD');
    t.keyDown('ArrowUp');
    expect(t.poll().move).toEqual({ x: 1, y: 1 });
    t.keyUp('KeyD');
    expect(t.poll().move).toEqual({ x: 0, y: 1 });
  });

  it('cancels opposite directions', () => {
    const t = new ActionTracker();
    t.keyDown('KeyA');
    t.keyDown('KeyD');
    expect(t.poll().move.x).toBe(0);
    t.keyDown('KeyS');
    t.keyDown('KeyW');
    expect(t.poll().move.y).toBe(0);
  });

  it('interact and cancel last one frame', () => {
    const t = new ActionTracker();
    expect(t.keyDown('Space')).toBe('interact');
    expect(t.poll().interact).toBe(true);
    expect(t.poll().interact).toBe(false);
    t.keyDown('Escape');
    expect(t.poll().cancel).toBe(true);
    expect(t.poll().cancel).toBe(false);
  });

  it('ignores unbound keys', () => {
    const t = new ActionTracker();
    expect(t.keyDown('KeyZ')).toBeNull();
    t.keyUp('KeyZ');
    expect(t.poll().move).toEqual({ x: 0, y: 0 });
  });

  it('keeps the target until cancel or clearTarget', () => {
    const t = new ActionTracker();
    t.setTarget({ x: 1, z: 2 });
    expect(t.poll().target).toEqual({ x: 1, z: 2 });
    expect(t.poll().target).toEqual({ x: 1, z: 2 });
    t.keyDown('KeyC');
    expect(t.poll().target).toBeNull();
    expect(t.poll().target).toBeNull();
    t.setTarget({ x: 3, z: 4 });
    t.clearTarget();
    expect(t.poll().target).toBeNull();
  });

  it('releaseAll stops movement', () => {
    const t = new ActionTracker();
    t.keyDown('KeyD');
    t.releaseAll();
    expect(t.poll().move.x).toBe(0);
  });
});

describe('ActionTracker pick', () => {
  it('keeps the pick with the target; a ground tap, cancel and clearTarget drop it', () => {
    const t = new ActionTracker();
    t.setTarget({ x: 1, z: 2 }, 'house:3');
    expect(t.poll().pick).toBe('house:3');
    t.setTarget({ x: 5, z: 6 });
    expect(t.poll().pick).toBeNull();
    t.setTarget({ x: 1, z: 2 }, 'house:1');
    t.keyDown('KeyC');
    expect(t.poll().pick).toBeNull();
    t.setTarget({ x: 1, z: 2 }, 'house:1');
    t.clearTarget();
    expect(t.poll().pick).toBeNull();
  });
});

describe('glasses action', () => {
  it('G is a one-shot press and cannot be held', () => {
    const t = new ActionTracker();
    expect(actionForKey('KeyG')).toBe('glasses');
    t.keyDown('KeyG');
    expect(t.poll().glasses).toBe(true);
    expect(t.poll().glasses).toBe(false);
    t.hold('glasses', true);
    expect(t.poll().move).toEqual({ x: 0, y: 0 });
  });
});

describe('on-screen interact', () => {
  it('a button press is a one-shot interact, a release does nothing', () => {
    const t = new ActionTracker();
    t.hold('interact', true);
    expect(t.poll().interact).toBe(true);
    t.hold('interact', false);
    expect(t.poll().interact).toBe(false);
  });
});
