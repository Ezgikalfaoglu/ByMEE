import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getAppLanguage, setAppLanguage } from '@/storage/settings';
import type { Lang } from '@/types/common';
import en from './en.json';
import tr from './tr.json';

/**
 * BM-006: EN/TR text files and the language switch hook.
 *
 * - The app is in English by default and fully supports Turkish.
 * - Every screen text comes from en.json / tr.json. Use the same key in both files.
 * - Keys are dotted paths, e.g. t('tabs.home'). Values can have {x} placeholders: t('task.title', { name: 'Antalya trip' }).
 * - A missing Turkish text falls back to English; a missing key shows the key itself, so it is easy to spot.
 */

export const DEFAULT_LANG: Lang = 'en';

type Dictionary = { [key: string]: string | Dictionary };

export const dictionaries: Record<Lang, Dictionary> = { en, tr };

/** Every dotted key in a dictionary, e.g. ["tabs.home", "tabs.tasks", ...]. */
export function flattenKeys(dict: Dictionary, prefix = ''): string[] {
  return Object.entries(dict).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : flattenKeys(value, `${prefix}${key}.`),
  );
}

function lookup(dict: Dictionary, key: string): string | undefined {
  let node: string | Dictionary | undefined = dict;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export type TranslateParams = Record<string, string | number>;

export function translate(lang: Lang, key: string, params?: TranslateParams): string {
  const text = lookup(dictionaries[lang], key) ?? lookup(dictionaries[DEFAULT_LANG], key) ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

type I18nContextValue = {
  lang: Lang;
  /** Changes the language at once and saves it on the phone. */
  setLanguage: (lang: Lang) => Promise<void>;
  t: (key: string, params?: TranslateParams) => string;
  /** False until the saved language is read, so the first screen does not flash in the wrong language. */
  ready: boolean;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children, initialLang }: { children: ReactNode; initialLang?: Lang }) {
  const [lang, setLang] = useState<Lang>(initialLang ?? DEFAULT_LANG);
  const [ready, setReady] = useState(initialLang !== undefined);

  useEffect(() => {
    if (initialLang !== undefined) return;
    let active = true;
    getAppLanguage().then((saved) => {
      if (!active) return;
      if (saved) setLang(saved);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [initialLang]);

  const setLanguage = useCallback(async (next: Lang) => {
    setLang(next);
    await setAppLanguage(next);
  }, []);

  const t = useCallback((key: string, params?: TranslateParams) => translate(lang, key, params), [lang]);

  const value = useMemo(() => ({ lang, setLanguage, t, ready }), [lang, setLanguage, t, ready]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Use in every screen: const { t, lang, setLanguage } = useI18n(); */
export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>.');
  return value;
}
