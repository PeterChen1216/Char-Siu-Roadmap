/**
 * Shared helpers for the stop pages (/stops/, /stops/<id>/) and the Name board
 * (/names/). Everything here reads the teammates' stop YAML as-is; nothing is
 * written back to the content collection.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { getLocale, type Locale } from '../../i18n/locale';
import { t } from '../../i18n/ui';

export type Stop = CollectionEntry<'stops'>;
export type Recipe = CollectionEntry<'recipes'>;
export type Route = Stop['data']['route'];
export type Status = Stop['data']['status'];

/**
 * Lay a translation over English data: objects field by field, lists item by item, text replaced.
 * Anything the translation leaves out (or sets to null) stays English. Never mutates either side.
 */
export function overlay<T>(base: T, tr: unknown): T {
  if (tr === undefined || tr === null) return base;
  if (Array.isArray(base)) {
    if (!Array.isArray(tr)) return base;
    return base.map((item, i) => overlay(item, tr[i])) as T;
  }
  if (base && typeof base === 'object') {
    if (typeof tr !== 'object' || Array.isArray(tr)) return base;
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const [k, v] of Object.entries(tr as Record<string, unknown>)) {
      out[k] = k in out ? overlay(out[k], v) : v;
    }
    return out as T;
  }
  return (typeof tr === typeof base || base === undefined ? tr : base) as T;
}

/** The translation entries for one locale, keyed "stops/<id>" or "recipes/<id>". */
async function translationsFor(locale: Locale): Promise<Map<string, unknown>> {
  if (locale === 'en') return new Map();
  const all = await getCollection('translations');
  const prefix = `${locale}/`;
  return new Map(all.filter((e) => e.id.startsWith(prefix)).map((e) => [e.id.slice(prefix.length), e.data]));
}

/** An entry with its translation for the page's locale laid over it; `en` keeps the English data. */
function localize<E extends { id: string; data: unknown }>(entry: E, kind: 'stops' | 'recipes', tr: Map<string, unknown>): E {
  const tr1 = tr.get(`${kind}/${entry.id}`);
  return tr1 ? ({ ...entry, data: overlay(entry.data, tr1), en: entry.data } as E) : entry;
}

/** The English data of a (possibly translated) entry, e.g. the English region name on a bilingual sign. */
export function englishData<E extends { data: unknown }>(entry: E): E['data'] {
  return (entry as E & { en?: E['data'] }).en ?? entry.data;
}

/** Every stop, in roadmap order (the `order` field; origin = 0), in the page's language. */
export async function getOrderedStops(locale: Locale = getLocale()): Promise<Stop[]> {
  const tr = await translationsFor(locale);
  const stops = (await getCollection('stops')).map((s) => localize(s, 'stops', tr));
  return stops.sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));
}

/** Every recipe, in the page's language. */
export async function getRecipes(locale: Locale = getLocale()): Promise<Recipe[]> {
  const tr = await translationsFor(locale);
  return (await getCollection('recipes')).map((r) => localize(r, 'recipes', tr));
}

/** Two-digit catalogue number from a stop's position in roadmap order ("00" = origin). */
export function catalogueNo(index: number): string {
  return String(index).padStart(2, '0');
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

const NUMBER_WORDS_ZH = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

/** "eight" for 8 (八 on the Chinese pages), digits from 13 up (for copy such as "Nine stops, three waves"). */
export function numberWord(n: number, locale: Locale = getLocale()): string {
  return (locale === 'en' ? NUMBER_WORDS[n] : NUMBER_WORDS_ZH[n]) ?? String(n);
}

/** Catalogue numbers of the given stop ids, in roadmap order; ids not in the collection are skipped. */
export function catalogueNos(stops: Stop[], ids: string[]): string[] {
  return stops.flatMap((stop, i) => (ids.includes(stop.id) ? [catalogueNo(i)] : []));
}

/** Short route names for kickers and badges. */
export const ROUTE_LABELS: Record<Route, string> = {
  get origin() {
    return t('Origin');
  },
  get migration() {
    return t('Migration');
  },
  get media() {
    return t('Media');
  },
};

/** One-line meaning of each route, for the fact strip. */
export const ROUTE_NOTES: Record<Route, string> = {
  get origin() {
    return t('Origin: where char siu begins, the dish every other stop is compared with');
  },
  get migration() {
    return t('Migration: carried here by people who moved');
  },
  get media() {
    return t('Media: spread by film, TV and the internet');
  },
};

/** Status badge text for stops that are not final yet. */
export const STATUS_LABELS: Record<Exclude<Status, 'final'>, string> = {
  get todo() {
    return t('Research in progress');
  },
  get draft() {
    return t('Draft — research in progress');
  },
  get review() {
    return t('In review — research in progress');
  },
};

/** Short status for cards. */
export const STATUS_SHORT: Record<Exclude<Status, 'final'>, string> = {
  get todo() {
    return t('In progress');
  },
  get draft() {
    return t('Draft');
  },
  get review() {
    return t('In review');
  },
};

/**
 * Region names in Traditional Chinese for the street-sign location label
 * (Sign/Street sign 58:5842). The YAML has no Chinese place name, so these
 * standard exonyms live here, keyed by stop id. A stop missing from this list
 * simply gets an English-only sign.
 */
const REGION_ZH: Record<string, string> = {
  guangdong: '廣東',
  'hong-kong': '香港',
  hawaii: '夏威夷',
  japan: '日本',
  malaysia: '馬來西亞',
  'north-america': '北美',
  philippines: '菲律賓',
  taiwan: '台灣',
  vietnam: '越南',
  seattle: '西雅圖',
};

/** The Chinese name next to the English one; none on the Chinese pages, where the region name is already Chinese. */
export function regionZh(stopId: string): string | undefined {
  return getLocale() === 'en' ? REGION_ZH[stopId] : undefined;
}

/** Every Chinese region name, for the Chiron Hei HK `text=` font subset in Base.astro. */
export function allRegionZh(): string[] {
  return Object.values(REGION_ZH);
}

/**
 * BCP 47 tag for a `localName.language` value:
 * Japanese -> ja, Thai -> th, Vietnamese -> vi, Tagalog/Filipino -> fil,
 * Mandarin -> zh-Hant (Taiwan, Traditional characters), Chinese/Cantonese -> zh-HK,
 * Hawaiian/English/Pidgin -> en. Mixed values such as "English / Cantonese" resolve
 * to the Latin-script language; scriptRuns() then tags the Han part separately.
 */
export function langFromLanguage(language: string): string | undefined {
  const l = language.toLowerCase();
  if (l.includes('japanese')) return 'ja';
  if (l.includes('thai')) return 'th';
  if (l.includes('vietnamese')) return 'vi';
  if (l.includes('tagalog') || l.includes('filipino')) return 'fil';
  const latin = /(hawaiian|english|pidgin)/.test(l);
  if (!latin && l.includes('mandarin')) return 'zh-Hant';
  if (!latin && /(cantonese|chinese)/.test(l)) return 'zh-HK';
  if (latin) return 'en';
  return undefined;
}

export interface ScriptRun {
  text: string;
  lang?: string;
}

const KANA = /[\u3040-\u30ff\u31f0-\u31ff]/u;
const THAI = /[\u0e00-\u0e7f]/u;
const HAN_CHAR = '[\\p{Script=Han}\\u3000-\\u303f\\uff00-\\uffef]';
const HAN_SPLIT = new RegExp(`(${HAN_CHAR}+)`, 'u');
const HAN_TEST = new RegExp(HAN_CHAR, 'u');
/** Characters that only exist in Simplified Chinese (enough for our names). */
const SIMPLIFIED_ONLY = /[烧腊东广鸡鸭猪汤饭肠]/u;

/**
 * Split a local name into runs that each carry the right `lang`, so the :lang()
 * font rules pick Chiron Sung HK / Noto Serif SC / Noto Serif JP per run.
 * "BBQ pork · 叉燒" (English / Cantonese) -> [en "BBQ pork · ", zh-HK "叉燒"].
 */
export function scriptRuns(rawScript: string, language: string): ScriptRun[] {
  const script = glueSeparators(rawScript);
  const base = langFromLanguage(language);
  if (KANA.test(script)) return [{ text: script, lang: 'ja' }];
  if (THAI.test(script)) return [{ text: script, lang: 'th' }];

  const latinLang = base && !base.startsWith('zh') ? base : undefined;
  return script
    .split(HAN_SPLIT)
    .filter(Boolean)
    .map((text) => {
      if (HAN_TEST.test(text)) {
        const lang = SIMPLIFIED_ONLY.test(text) ? 'zh-Hans' : base === 'zh-Hant' ? 'zh-Hant' : 'zh-HK';
        return { text, lang };
      }
      // separators such as " · " need no language of their own
      if (!/\p{L}/u.test(text)) return { text };
      // a short Latin phrase ("BBQ pork", "char siew") stays on one line
      const words = text.match(/\p{L}+/gu) ?? [];
      const glued = words.length <= 3 ? text.replace(/(\p{L})\s+(?=\p{L})/gu, '$1\u00a0') : text;
      return { text: glued, lang: latinLang };
    });
}

const CJK_SPLIT = /([\p{Script=Han}\u3040-\u30ff\u31f0-\u31ff\u3000-\u303f\uff00-\uffef]+)/u;
const CJK_TEST = /[\p{Script=Han}\u3040-\u30ff\u31f0-\u31ff]/u;

/**
 * Split English prose into runs and tag only the CJK ones, for teammates' text
 * such as "“Hong Kong-style siu mei” (港式燒臘) shops": kana -> ja, Simplified-only
 * characters -> zh-Hans, other Han -> zh-HK (the project's tag for Cantonese and
 * Traditional). Latin runs stay untagged and inherit the page's English.
 */
export function proseRuns(text: string): ScriptRun[] {
  if (!CJK_TEST.test(text)) return [{ text }];
  return text
    .split(CJK_SPLIT)
    .filter(Boolean)
    .map((part) => {
      if (!CJK_TEST.test(part)) return { text: part };
      if (KANA.test(part)) return { text: part, lang: 'ja' };
      return { text: part, lang: SIMPLIFIED_ONLY.test(part) ? 'zh-Hans' : 'zh-HK' };
    });
}

/** Keep a " · " separator on the line of the word before it (no line starting with "·"). */
export function glueSeparators(text: string): string {
  return text.replace(/ \u00b7 /g, '\u00a0\u00b7 ');
}

/**
 * Rough width, in em, of the longest piece of a name that cannot wrap when it is
 * set with `word-break: keep-all` (pieces end at spaces and before an opening
 * bracket). CJK and fullwidth characters count 1em, Latin capitals 0.75em, other
 * Latin 0.6em (bold serif). Used as `--fit-ems` so a big headword shrinks to fit its box
 * (font-size: min(<size>, 100cqi / --fit-ems)) instead of breaking mid-word.
 */
export function fitEms(text: string): number {
  const pieces = scriptRuns(text, '')
    .map((run) => run.text)
    .join('')
    .split(/ +|(?=[\uff08(])/u)
    .filter(Boolean);
  const width = (piece: string) =>
    [...piece].reduce((sum, ch) => {
      if (/[\p{Script=Han}\u3040-\u30ff\u3000-\u303f\uff00-\uffef]/u.test(ch)) return sum + 1;
      if (/[A-Z]/.test(ch)) return sum + 0.75;
      if (/[\s\u00a0\u00b7]/u.test(ch)) return sum + 0.3;
      return sum + 0.6;
    }, 0);
  return Math.max(1, ...pieces.map(width));
}

/** The previous and next stop in roadmap order (undefined at the ends). */
export function neighbours<T>(list: T[], index: number): { prev?: T; next?: T } {
  return { prev: index > 0 ? list[index - 1] : undefined, next: index < list.length - 1 ? list[index + 1] : undefined };
}
