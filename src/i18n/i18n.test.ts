import { describe, expect, it, vi } from 'vitest';
import {
  FALLBACK_LOCALE,
  STORAGE_KEY,
  createI18n,
  detectLocale,
  messages,
} from './index';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('messages', () => {
  it('has the same keys in EN and DE, all non-empty', () => {
    const de = Object.keys(messages.de).sort();
    const en = Object.keys(messages.en).sort();
    expect(en).toEqual(de);
    for (const locale of ['de', 'en'] as const) {
      for (const value of Object.values(messages[locale]))
        expect(value.length).toBeGreaterThan(0);
    }
  });
});

describe('detectLocale', () => {
  it('uses the first supported browser language', () => {
    expect(detectLocale(['fr-CH', 'en-US', 'de'])).toBe('en');
    expect(detectLocale(['de-CH'])).toBe('de');
  });
  it('falls back to English', () => {
    expect(detectLocale(['fr', 'it'])).toBe(FALLBACK_LOCALE);
    expect(detectLocale([])).toBe('en');
  });
});

describe('createI18n', () => {
  it('starts with the browser language', () => {
    expect(createI18n({ languages: ['en-GB'] }).locale).toBe('en');
  });

  it('prefers the stored choice over the browser language', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'de' });
    expect(createI18n({ storage, languages: ['en'] }).locale).toBe('de');
  });

  it('ignores an invalid stored value', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'xx' });
    expect(createI18n({ storage, languages: ['en'] }).locale).toBe('en');
  });

  it('stores the choice, translates, notifies and sets the language hook', () => {
    const storage = memoryStorage();
    const onLocale = vi.fn();
    const i18n = createI18n({ storage, languages: ['de'], onLocale });
    const listener = vi.fn();
    const off = i18n.subscribe(listener);
    expect(i18n.t('menu.open')).toBe(messages.de['menu.open']);
    i18n.setLocale('en');
    expect(i18n.t('menu.open')).toBe(messages.en['menu.open']);
    expect(storage.getItem(STORAGE_KEY)).toBe('en');
    expect(onLocale).toHaveBeenLastCalledWith('en');
    expect(listener).toHaveBeenCalledWith('en');
    off();
    i18n.setLocale('de');
    expect(listener).toHaveBeenCalledTimes(1);
    // The choice survives a "reload".
    i18n.setLocale('en');
    expect(createI18n({ storage, languages: ['de'] }).locale).toBe('en');
  });

  it('ignores unsupported locales', () => {
    const i18n = createI18n({ languages: ['de'] });
    i18n.setLocale('fr' as never);
    expect(i18n.locale).toBe('de');
  });

  it('survives broken storage', () => {
    const storage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const i18n = createI18n({ storage, languages: ['en'] });
    expect(i18n.locale).toBe('en');
    i18n.setLocale('de');
    expect(i18n.locale).toBe('de');
  });

  it('returns the key for unknown keys', () => {
    expect(createI18n().t('nope' as never)).toBe('nope');
  });
});
