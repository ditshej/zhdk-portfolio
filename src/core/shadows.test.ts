import { describe, expect, it } from 'vitest';
import {
  loadShadows,
  resolveShadows,
  saveShadows,
  shouldAskShadows,
  storedShadows,
  SHADOWS_KEY,
} from './shadows';

const memory = (initial?: string) => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SHADOWS_KEY, initial);
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('resolveShadows', () => {
  it('defaults to on without touch and off with touch', () => {
    expect(resolveShadows(null, false)).toBe(true);
    expect(resolveShadows(undefined, true)).toBe(false);
  });
  it('a stored choice wins over the default', () => {
    expect(resolveShadows('on', true)).toBe(true);
    expect(resolveShadows('off', false)).toBe(false);
  });
  it('ignores unknown stored values', () => {
    expect(resolveShadows('maybe', false)).toBe(true);
    expect(resolveShadows('maybe', true)).toBe(false);
  });
});

describe('load and save', () => {
  it('round-trips the choice', () => {
    const s = memory();
    saveShadows(s, false);
    expect(loadShadows(s, false)).toBe(false);
    saveShadows(s, true);
    expect(loadShadows(s, true)).toBe(true);
  });
  it('survives missing or throwing storage', () => {
    expect(loadShadows(undefined, false)).toBe(true);
    const bad = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadShadows(bad, true)).toBe(false);
    expect(() => saveShadows(bad, true)).not.toThrow();
  });
});

describe('shouldAskShadows', () => {
  it('asks only on touch without a stored choice', () => {
    expect(shouldAskShadows(null, true)).toBe(true);
    expect(shouldAskShadows(undefined, true)).toBe(true);
    expect(shouldAskShadows('junk', true)).toBe(true);
    expect(shouldAskShadows('on', true)).toBe(false);
    expect(shouldAskShadows('off', true)).toBe(false);
    expect(shouldAskShadows(null, false)).toBe(false);
  });
  it('reads the stored value and survives broken storage', () => {
    expect(storedShadows(memory('off'))).toBe('off');
    expect(storedShadows(memory())).toBeNull();
    expect(storedShadows(undefined)).toBeNull();
    expect(
      storedShadows({
        getItem: () => {
          throw new Error('private mode');
        },
      }),
    ).toBeNull();
  });
});
