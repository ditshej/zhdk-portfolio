import { de } from './de';
import { en } from './en';
import type { Locale, Messages, TranslationKey } from './types';

export type { Locale, Messages, TranslationKey } from './types';

export const LOCALES: readonly Locale[] = ['de', 'en'];
export const FALLBACK_LOCALE: Locale = 'en';
export const STORAGE_KEY = 'zhdk-portfolio.locale';

export const messages: Record<Locale, Messages> = { de, en };

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
  );
}

/** Picks the first browser language we support ("en-US" -> "en"); otherwise English. */
export function detectLocale(languages: readonly string[]): Locale {
  for (const lang of languages) {
    const base = lang.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return FALLBACK_LOCALE;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface I18nOptions {
  storage?: KeyValueStorage | undefined;
  languages?: readonly string[];
  /** Called with the active locale, e.g. to set `<html lang>`. */
  onLocale?: (locale: Locale) => void;
}

export interface I18n {
  readonly locale: Locale;
  setLocale(locale: Locale): void;
  t(key: TranslationKey): string;
  subscribe(listener: (locale: Locale) => void): () => void;
}

function readStored(storage: KeyValueStorage | undefined): Locale | null {
  try {
    const value = storage?.getItem(STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

export function createI18n(options: I18nOptions = {}): I18n {
  const { storage, languages = [], onLocale } = options;
  let locale: Locale = readStored(storage) ?? detectLocale(languages);
  const listeners = new Set<(locale: Locale) => void>();
  onLocale?.(locale);

  return {
    get locale() {
      return locale;
    },
    setLocale(next) {
      if (!isLocale(next)) return;
      locale = next;
      try {
        storage?.setItem(STORAGE_KEY, next);
      } catch {
        // Storage can be blocked (private mode); the choice then lasts for this session only.
      }
      onLocale?.(next);
      listeners.forEach((listener) => listener(next));
    },
    t(key) {
      return messages[locale][key] ?? messages[FALLBACK_LOCALE][key] ?? key;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
