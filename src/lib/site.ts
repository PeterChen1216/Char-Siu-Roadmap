/**
 * Site-wide navigation data shared by Nav and Footer.
 * Labels follow Peter's Figma instances (Home frame 41:2: nav 62:1215, footer 62:1408), plus
 * "Recipe Lab" (/lab/) right after "Recipes" in both, added in code on 2026-12-02 at Peter's
 * request. Also from 2026-12-02: the top nav drops "Stops" (the map and the name board are the two
 * ways in; the stop pages and the footer link stay) and ends with "About". The Figma nav and footer
 * do not show these changes yet (Peter updates them himself). Three labels were put into sentence
 * case and corrected in code on 2026-12-04 ("Immigrant stories", "Creator team", "Corrections");
 * the Figma instances still show the old wording.
 */

import { localizePath, type Locale } from '../i18n/locale';

/**
 * Prefix a root-relative path with Astro's base URL (works if `base` is ever set). A page path also
 * takes the current page's locale prefix (/map/ -> /yue/map/ on a Cantonese page); assets do not.
 */
export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${localizePath(p)}`;
}

/** withBase() for a given locale (the language switcher links to the other languages). */
export function withBaseFor(path: string, locale: Locale): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${localizePath(p, locale)}`;
}

/** Public issue tracker: name suggestions and corrections go here (no form, no personal data on the site). */
export const ISSUES_URL = 'https://github.com/PeterChen1216/Char-Siu-Roadmap/issues';

export interface NavLink {
  label: string;
  href: string;
}

/** Global nav, left to right. */
export const navLinks: NavLink[] = [
  { label: 'Map', href: '/map/' },
  { label: 'Names', href: '/names/' },
  { label: 'Recipes', href: '/recipes/' },
  { label: 'Recipe Lab', href: '/lab/' },
  { label: 'Immigrant stories', href: '/stories/' },
  { label: 'About', href: '/about/' },
];

/** Footer link columns. */
export const footerColumns: { heading: string; links: NavLink[] }[] = [
  {
    heading: 'Explore',
    links: [
      { label: 'Map', href: '/map/' },
      { label: 'Stops', href: '/stops/' },
      { label: 'Name board', href: '/names/' },
      { label: 'Recipes', href: '/recipes/' },
      { label: 'Recipe Lab', href: '/lab/' },
      { label: 'How to make your Char Siu', href: '/recipes/original-char-siu/' },
    ],
  },
  {
    heading: 'About',
    links: [
      { label: 'Creator team', href: '/about/#team' },
      { label: 'Sources & credits', href: '/about/#sources' },
      { label: 'Corrections', href: '/about/#corrections' },
    ],
  },
];

/**
 * Which nav href is the current page? Returns the matching href or null.
 * The longest matching href wins, so a more specific link would beat "Recipes" on its own page;
 * "Recipe Lab" (/lab/) never matches a /recipes/ page or the reverse. Any ?query or #hash on the
 * input is ignored (so /lab/?v=1&… is Recipe Lab), and hash links in the nav never match.
 */
export function currentNavHref(pathname: string): string | null {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const bare = pathname.split(/[?#]/)[0] || '/';
  let path = bare.startsWith(base) ? bare.slice(base.length) || '/' : bare;
  if (!path.endsWith('/')) path += '/';
  const candidates = navLinks
    .map((l) => l.href)
    .filter((href) => !href.includes('#') && path.startsWith(href))
    .sort((a, b) => b.length - a.length);
  return candidates[0] ?? null;
}
