import { describe, expect, it } from 'vitest';
import { RoomRegistry } from './registry';
import type { RoomModule } from './room';

const mod = (id: string): RoomModule => ({
  id,
  titleKey: 'room.test-a.title',
  create: () => ({ mount() {}, update() {}, unmount() {} }),
});

describe('RoomRegistry', () => {
  it('registers and lists rooms in order', () => {
    const r = new RoomRegistry().register(mod('a')).register(mod('b'));
    expect(r.list().map((m) => m.id)).toEqual(['a', 'b']);
    expect(r.has('b')).toBe(true);
    expect(r.has('x')).toBe(false);
  });

  it('resolves a known id', () => {
    const r = new RoomRegistry().register(mod('a')).register(mod('b'));
    expect(r.resolve('b').id).toBe('b');
  });

  it('falls back to the start room for unknown, empty or missing ids', () => {
    const r = new RoomRegistry().register(mod('a')).register(mod('b'));
    expect(r.resolve('nope').id).toBe('a');
    expect(r.resolve('').id).toBe('a');
    expect(r.resolve(null).id).toBe('a');
    expect(r.resolve(undefined).id).toBe('a');
  });

  it('rejects duplicate ids', () => {
    const r = new RoomRegistry().register(mod('a'));
    expect(() => r.register(mod('a'))).toThrow(/already registered/);
  });

  it('throws without rooms', () => {
    expect(() => new RoomRegistry().startRoom).toThrow(/No rooms/);
  });
});
