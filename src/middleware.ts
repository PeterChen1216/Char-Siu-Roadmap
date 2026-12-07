/**
 * Sets the page's locale (src/i18n/locale.ts) from its URL before it renders, at build time
 * for every prerendered page.
 */
import { defineMiddleware } from 'astro:middleware';
import { localeFromPath, setLocale } from './i18n/locale';

export const onRequest = defineMiddleware((context, next) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const path = base && context.url.pathname.startsWith(base) ? context.url.pathname.slice(base.length) : context.url.pathname;
  setLocale(localeFromPath(path));
  return next();
});
