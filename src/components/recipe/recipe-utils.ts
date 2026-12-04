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

/**
 * A recipe's `serves` value split into a label and a value. Bun recipes give a
 * yield ("Makes 12 large buns") instead of a head count, so they keep their own verb.
 */
export function servesParts(serves: string): { label: string; value: string } {
  const match = serves.trim().match(/^(makes|yields?)\s+(.+)$/i);
  if (match) return { label: match[1][0].toUpperCase() + match[1].slice(1).toLowerCase(), value: match[2] };
  return { label: 'Serves', value: serves.trim() };
}

/** "Serves 4", "Makes 12 large buns". */
export function servesText(serves: string): string {
  const { label, value } = servesParts(serves);
  return `${label} ${value}`;
}

/** "1 step", "5 steps". */
export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** An `interactiveGame` value that is a real link (URL or site path), not an in-page anchor. */
export function isLink(value: string): boolean {
  return /^(https?:)?\//.test(value);
}

/** Drop a leading "The " so a region reads after "the" ("Visit the Philippines stop"). */
export function regionAfterThe(region: string): string {
  return region.replace(/^The\s+/, '');
}

/** A run of a source note; a bare URL in the note becomes a run with `href`. */
export interface LinkRun {
  text: string;
  href?: string;
}

// The notes cite URLs in brackets: "(https://…);". A URL stops at a space or bracket.
const NOTE_URL = /https?:\/\/[^\s()]+/g;
// The two lead-ins the notes use; each starts a new paragraph.
const NOTE_BREAK = /(?=How the sources were reconciled:|What is local:)/;

/** Split one paragraph into text runs and URL runs. */
function linkRuns(text: string): LinkRun[] {
  const runs: LinkRun[] = [];
  let last = 0;
  for (const match of text.matchAll(NOTE_URL)) {
    // sentence punctuation after a URL stays in the text: "…/manapua/);"
    const href = match[0].replace(/[.,;:]+$/, '');
    if (match.index > last) runs.push({ text: text.slice(last, match.index) });
    runs.push({ text: href, href });
    last = match.index + href.length;
  }
  if (last < text.length) runs.push({ text: text.slice(last) });
  return runs;
}

/**
 * A recipe's `origin.note` as paragraphs of runs: a new paragraph starts at
 * "How the sources were reconciled:" and at "What is local:", and every bare
 * URL is a run with `href`. The text is unchanged: joining every run's text
 * gives back the note.
 */
export function noteParagraphs(note: string): LinkRun[][] {
  return note.split(NOTE_BREAK).filter(Boolean).map(linkRuns);
}
