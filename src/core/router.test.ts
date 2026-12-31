import { describe, expect, it } from 'vitest';
import { hashForRoom, placeFromHash, roomIdFromHash } from './router';

describe('router', () => {
  it('reads the room id from the hash', () => {
    expect(roomIdFromHash('#/test-b')).toBe('test-b');
    expect(roomIdFromHash('#test-b')).toBe('test-b');
  });

  it('returns null for empty or broken hashes', () => {
    expect(roomIdFromHash('')).toBeNull();
    expect(roomIdFromHash('#')).toBeNull();
    expect(roomIdFromHash('#/')).toBeNull();
    expect(roomIdFromHash('#/%E0%A4%A')).toBeNull();
  });

  it('round-trips ids', () => {
    expect(roomIdFromHash(hashForRoom('test-a'))).toBe('test-a');
    expect(hashForRoom('a b')).toBe('#/a%20b');
  });

  it('reads the place after the room id', () => {
    expect(placeFromHash('#/leviathan/shaman')).toBe('shaman');
    expect(roomIdFromHash('#/leviathan/shaman')).toBe('leviathan');
    expect(placeFromHash('#leviathan/shaman')).toBe('shaman');
    expect(placeFromHash('#/leviathan/shaman?x=1')).toBe('shaman');
    expect(placeFromHash('#/leviathan/a%20b')).toBe('a b');
  });

  it('has no place without one or with a broken one', () => {
    expect(placeFromHash('')).toBeNull();
    expect(placeFromHash('#/leviathan')).toBeNull();
    expect(placeFromHash('#/leviathan/')).toBeNull();
    expect(placeFromHash('#/leviathan/%E0%A4%A')).toBeNull();
  });

  it('builds a hash with a place', () => {
    expect(hashForRoom('leviathan', 'shaman')).toBe('#/leviathan/shaman');
    expect(hashForRoom('leviathan', null)).toBe('#/leviathan');
    expect(placeFromHash(hashForRoom('a', 'b c'))).toBe('b c');
  });
});
