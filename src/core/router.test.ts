import { describe, expect, it } from 'vitest';
import { hashForRoom, roomIdFromHash } from './router';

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
});
