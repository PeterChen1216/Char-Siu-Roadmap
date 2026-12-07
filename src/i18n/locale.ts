/**
 * The site's three languages and which one the page being built is in.
 *
 * - English lives at the root (/map/), Simplified Chinese under /zh-hans/ and Cantonese
 *   (written Cantonese, Traditional characters) under /yue/. Every page file sits in
 *   src/pages/[...locale]/ and builds once per locale (localeParams()).
 * - src/middleware.ts calls setLocale() from the URL before each page renders. Pages are
 *   prerendered one at a time (astro.config.mjs: build.concurrency 1), so every component
 *   of a page reads the same locale through getLocale(); t(), withBase() and the content
 *   helpers use it without a prop being passed down.
 * - React islands do not share this module state in the browser: their pages pass `locale`
 *   as a prop.
 * - Only the ENABLED_LOCALES are built and linked; the others show as "Coming soon" in the
 *   language switcher, footer and home hero. Set by the ENABLED_LOCALES env variable
 *   (astro.config.mjs): unset, `npm run dev` has every language and `npm run build` English only.
 */
import { ENABLED_LOCALES as ENABLED_SETTING } from 'astro:env/client';

export const LOCALES = ['en', 'zh-hans', 'yue'] as const;
export type Locale = (typeof LOCALES)[number];

/** The languages this build publishes, in LOCALES order. English is always one of them. */
export const ENABLED_LOCALES: readonly Locale[] = enabledFrom(ENABLED_SETTING);

function enabledFrom(setting: string | undefined): Locale[] {
  const raw = (setting ?? (import.meta.env.DEV ? 'all' : 'en')).trim().toLowerCase();
  if (raw === 'all') return [...LOCALES];
  const listed = raw.split(',').map((s) => s.trim());
  return LOCALES.filter((l) => l === 'en' || listed.includes(l));
}

/** Is this language published in this build? */
export function isEnabled(locale: Locale): boolean {
  return ENABLED_LOCALES.includes(locale);
}

export interface LocaleInfo {
  /** URL prefix ('' for English). */
  prefix: string;
  /** BCP 47 tag for <html lang> and lang attributes: picks the :lang() fonts in tokens.css. */
  htmlLang: string;
  /** Short label in the switcher. */
  label: string;
  /** The language's own name. */
  name: string;
  /** The name in English, for screen readers on the English page. */
  englishName: string;
}

export const LOCALE_INFO: Record<Locale, LocaleInfo> = {
  en: { prefix: '', htmlLang: 'en', label: 'EN', name: 'English', englishName: 'English' },
  'zh-hans': { prefix: '/zh-hans', htmlLang: 'zh-Hans', label: '简', name: '简体中文', englishName: 'Simplified Chinese' },
  yue: { prefix: '/yue', htmlLang: 'zh-HK', label: '粵', name: '粵語', englishName: 'Cantonese' },
};

let current: Locale = 'en';

export function setLocale(locale: Locale): void {
  current = locale;
}

/** The locale of the page being rendered. */
export function getLocale(): Locale {
  return current;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** The locale a path (base already removed) belongs to: its first segment, if that is a locale prefix. */
export function localeFromPath(pathname: string): Locale {
  const first = pathname.split('/').filter(Boolean)[0];
  return first && first !== 'en' && isLocale(first) ? first : 'en';
}

/** The path without its locale prefix: /yue/map/ -> /map/. */
export function stripLocale(pathname: string): string {
  const locale = localeFromPath(pathname);
  if (locale === 'en') return pathname;
  const rest = pathname.slice(LOCALE_INFO[locale].prefix.length);
  return rest.startsWith('/') ? rest : `/${rest}`;
}

/** getStaticPaths() entries for a page that exists once per published locale ([...locale] param). */
export function localeParams(): { params: { locale: string | undefined } }[] {
  return ENABLED_LOCALES.map((l) => ({ params: { locale: l === 'en' ? undefined : l } }));
}

/** First path segments that are pages (prefixed by locale); anything else (/media/, /art/, /og-image.png …) is an asset. */
const PAGE_ROOTS = new Set(['', 'map', 'names', 'recipes', 'lab', 'stops', 'stories', 'about']);

/** Is this root-relative path a page (so it takes the locale prefix)? */
export function isPagePath(path: string): boolean {
  if (!path.startsWith('/')) return false;
  const first = path.split(/[/?#]/)[1] ?? '';
  return PAGE_ROOTS.has(first);
}

/** A page path in the given locale: /map/ -> /yue/map/. Assets and other paths come back unchanged. */
export function localizePath(path: string, locale: Locale = current): string {
  if (locale === 'en' || !isPagePath(path)) return path;
  return `${LOCALE_INFO[locale].prefix}${path}`;
}
