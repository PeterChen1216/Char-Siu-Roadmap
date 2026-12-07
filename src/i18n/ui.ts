/**
 * Interface text in three languages. Components write their English text through t():
 *   t('Open the map')            -> 打开地图 on /zh-hans/, 打開地圖 on /yue/
 *   t('{n} sources', { n: 12 })  -> placeholders in {braces}, filled after translating
 * The English text is the key; its translations live in strings.ts. A string missing there
 * shows in English (tests/i18n.test.mjs lists the t() calls that have no translation).
 */
import { getLocale, type Locale } from './locale';
import { STRINGS } from './strings';

export type Vars = Record<string, string | number>;

export function t(en: string, vars?: Vars, locale: Locale = getLocale()): string {
  const s = locale === 'en' ? en : (STRINGS[en]?.[locale] ?? en);
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** The page's <html lang> (and the lang of translated runs). */
export { getLocale };
