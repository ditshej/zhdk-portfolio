import type { en } from './en';

/** Every key that exists in the English file (the source of truth). */
export type TranslationKey = keyof typeof en;

/** A complete message file. A missing or extra key is a type error. */
export type Messages = Record<TranslationKey, string>;

export type Locale = 'de' | 'en';
