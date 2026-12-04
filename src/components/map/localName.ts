/**
 * Split a stop's local name into runs and tag each non-Latin run with the
 * right `lang`, so the :lang() font rules pick Chiron Sung HK / Noto Serif SC
 * / Noto Serif JP. Shared by the map island (React) and Astro pages.
 *
 *   nameRuns('BBQ pork · 叉燒', 'English / Cantonese')
 *   -> [{ text: 'BBQ pork · ' }, { text: '叉燒', lang: 'zh-HK' }]
 */
export interface NameRun {
  text: string;
  lang?: string;
}

// Han, kana, CJK punctuation and full-width forms (e.g. （） in 叉燒（港式燒臘）)
const CJK = /[　-〿぀-ヿㇰ-ㇿ㐀-䶿一-鿿豈-﫿＀-￯]+/g;
const KANA = /[぀-ヿㇰ-ㇿ]/;
// Characters that only exist in Simplified Chinese (enough for food names).
const SIMPLIFIED_ONLY = /[烧腊广东门见们这说时国过来对发会经还进动开关长问间听现实学业为产鸡鸭猪饭面汤]/;

/** lang tag for a Han/kana run, from the characters and the stated language. */
export function cjkLang(run: string, language = ''): string {
  if (KANA.test(run) || /japanese/i.test(language)) return 'ja';
  if (SIMPLIFIED_ONLY.test(run)) return 'zh-Hans';
  if (/mandarin/i.test(language)) return 'zh-Hant';
  return 'zh-HK';
}

/** lang tag for a name written only in Latin letters (Xá xíu, Siopao, Manapua). */
function latinLang(language: string): string | undefined {
  const first = language.split('/')[0].trim().toLowerCase();
  if (first.startsWith('vietnamese')) return 'vi';
  if (first.startsWith('filipino') || first.startsWith('tagalog')) return 'fil';
  if (first.startsWith('hawaiian')) return 'haw';
  return undefined;
}

export function nameRuns(script: string, language = ''): NameRun[] {
  const runs: NameRun[] = [];
  let last = 0;
  for (const match of script.matchAll(CJK)) {
    const start = match.index ?? 0;
    if (start > last) runs.push({ text: script.slice(last, start) });
    runs.push({ text: match[0], lang: cjkLang(match[0], language) });
    last = start + match[0].length;
  }
  if (last < script.length) runs.push({ text: script.slice(last) });
  if (runs.length === 1 && !runs[0].lang) runs[0].lang = latinLang(language);
  return runs;
}
