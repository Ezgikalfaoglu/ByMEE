/**
 * Sample data in both languages (Ezgi's fix "Turkish sample data", same idea as
 * Eda's task-tools/data/inbox.mock.ts).
 *
 * A sample text is written once as `bi('English', 'Türkçe')`. The mocks keep
 * these { en, tr } pairs and `localize(data, lang)` turns every pair into the
 * text of the app language right before a screen gets the data. Text the user
 * typed (a plain string) stays as it is in both languages.
 */

import type { Lang } from '@/types/common';

/** One sample text in English and Turkish. */
export type Bi = { en: string; tr: string };

export const bi = (en: string, tr: string): Bi => ({ en, tr });

export const isBi = (value: unknown): value is Bi =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === 2 &&
  typeof (value as Bi).en === 'string' &&
  typeof (value as Bi).tr === 'string';

/**
 * The stored form of a type: every free text may be a plain string or an { en, tr } pair.
 * Fixed values ('done', 'booking', …) stay as they are.
 */
export type Raw<T> = T extends string
  ? string extends T
    ? string | Bi
    : T
  : T extends (infer U)[]
    ? Raw<U>[]
    : T extends object
      ? { [K in keyof T]: Raw<T[K]> }
      : T;

/** One text in the app language. */
export const textIn = (value: string | Bi, lang: Lang): string => (typeof value === 'string' ? value : value[lang]);

/** The data with every { en, tr } pair replaced by the text of `lang`. Returns a new object. */
export function localize<T>(value: Raw<T>, lang: Lang): T {
  return walk(value, lang) as T;
}

function walk(value: unknown, lang: Lang): unknown {
  if (isBi(value)) return value[lang];
  if (Array.isArray(value)) return value.map((item) => walk(item, lang));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = walk(item, lang);
    return out;
  }
  return value;
}

/** Every English sample text that differs from its Turkish one (for the "no English left in TR mode" tests). */
export function englishOnly(...values: unknown[]): string[] {
  const found = new Set<string>();
  const visit = (value: unknown) => {
    if (isBi(value)) {
      if (value.en !== value.tr) found.add(value.en);
    } else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  values.forEach(visit);
  return [...found];
}
