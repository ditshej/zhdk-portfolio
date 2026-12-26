import type { de } from './de';

/** Every key that exists in the German file (the source of truth). */
export type TranslationKey = keyof typeof de;

/** A complete message file. A missing or extra key is a type error. */
export type Messages = Record<TranslationKey, string>;

export type Locale = 'de' | 'en';
