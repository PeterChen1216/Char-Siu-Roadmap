/**
 * Helpers shared by the recipe pages (src/pages/recipes/*) and the
 * components in this folder. Pure functions, no Astro imports.
 */

/** A run of text; non-Latin runs carry the lang that picks their font. */
export interface ScriptRun {
  text: string;
  lang?: string;
}

// Han, kana, Thai, CJK punctuation and full-width forms (（）、。 etc.)
const NON_LATIN = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}　-〿ー＀-￯]+)/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const THAI = /\p{Script=Thai}/u;

/**
 * lang for Han text at a stop, from the stop's `localName.language`
 * ("Cantonese", "Japanese", "Mandarin", ...). Defaults to Cantonese (zh-HK).
 */
export function langForLanguage(language?: string): string {
  const l = (language ?? '').toLowerCase();
  if (l.includes('japanese')) return 'ja';
  if (l.includes('thai')) return 'th';
  if (l.includes('mandarin')) return 'zh-Hant'; // Taiwan writes Traditional
  if (l.includes('malay')) return 'zh-Hans'; // Malaysian Chinese writes Simplified
  return 'zh-HK';
}

/**
 * Split mixed text ("Red fermented tofu 南乳") into Latin and non-Latin runs.
 * Kana runs are always `ja` and Thai runs `th`; Han runs get `hanLang`.
 */
export function scriptRuns(text: string, hanLang = 'zh-HK'): ScriptRun[] {
  return text
    .split(NON_LATIN)
    .filter(Boolean)
    .map((part) => {
      if (!NON_LATIN.test(part)) return { text: part };
      if (THAI.test(part)) return { text: part, lang: 'th' };
      if (KANA.test(part)) return { text: part, lang: 'ja' };
      return { text: part, lang: hanLang };
    });
}

/**
 * "叉燒 (caa1 siu1)" -> { script: "叉燒", roman: "caa1 siu1" }.
 * A trailing bracket is treated as a romanization only when it is all Latin.
 */
export function splitLocalName(localName: string): { script: string; roman?: string } {
  const match = localName.match(/^(.*?)\s*[（(]\s*([^()（）]+?)\s*[)）]\s*$/u);
  if (match && match[1] && !NON_LATIN.test(match[2])) return { script: match[1], roman: match[2] };
  return { script: localName };
}

/** Two-digit stop number by roadmap position: Guangdong (order 0) is "00". */
export function stopNumber(stopId: string, stopsInOrder: { id: string }[]): string | undefined {
  const index = stopsInOrder.findIndex((s) => s.id === stopId);
  return index < 0 ? undefined : String(index).padStart(2, '0');
}

/** "1 step", "5 steps". */
export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** An `interactiveGame` value that is a real link (URL or site path), not an in-page anchor. */
export function isLink(value: string): boolean {
  return /^(https?:)?\//.test(value);
}
