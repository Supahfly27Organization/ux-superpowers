import { createContext, useContext } from 'react';
import ar from '../texts/ar.json' with { type: 'json' };
import en from '../texts/en.json' with { type: 'json' };

export type Language = 'en' | 'ar';
export type Key = keyof typeof en;
const TEXTS: Record<Language, Record<Key, string>> = { en, ar };

export const LanguageContext = createContext<Language>('en');

/** The text for a key, with the values in place of the names in braces. */
export function say(language: Language, key: Key, values: Record<string, string | number> = {}): string {
  return TEXTS[language][key].replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole));
}

/** Dates are shown in the language of the app, with the digits that the desk uses everywhere: 0 to 9. */
export const showDate = (language: Language, iso: string) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

export function useTexts() {
  const language = useContext(LanguageContext);
  return { language, t: (key: Key, values?: Record<string, string | number>) => say(language, key, values), date: (iso: string) => showDate(language, iso) };
}
