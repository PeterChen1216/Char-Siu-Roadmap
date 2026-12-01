/**
 * Site-wide navigation data shared by Nav and Footer.
 * Labels follow Peter's Figma instances (Home frame 41:2: nav 62:1215, footer 62:1408).
 */

/** Prefix a root-relative path with Astro's base URL (works if `base` is ever set). */
export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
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
  { label: 'Stops', href: '/stops/' },
  { label: 'Names', href: '/names/' },
  { label: 'Recipes', href: '/recipes/' },
  { label: 'How to make your Char Siu', href: '/recipes/original-char-siu/' },
  { label: 'Immigrants Story', href: '/#three-waves' },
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
      { label: 'How to make your Char Siu', href: '/recipes/original-char-siu/' },
    ],
  },
  {
    heading: 'About',
    links: [
      { label: 'Creator Team', href: '/about/#team' },
      { label: 'Sources & credits', href: '/about/#sources' },
      { label: 'Corrections Submission', href: '/about/#corrections' },
    ],
  },
];

/**
 * Which nav href is the current page? Returns the matching href or null.
 * "How to make your Char Siu" wins over "Recipes" on its own page; hash links never match.
 */
export function currentNavHref(pathname: string): string | null {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  let path = pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname;
  if (!path.endsWith('/')) path += '/';
  const candidates = navLinks
    .map((l) => l.href)
    .filter((href) => !href.includes('#') && path.startsWith(href))
    .sort((a, b) => b.length - a.length);
  return candidates[0] ?? null;
}
