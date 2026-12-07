/**
 * Nav and footer font subsets: CHROME_SUBSETS in src/lib/chrome-glyphs.ts (node --test, no dependencies).
 *
 * Base.astro loads a small `text=` face for every Chinese glyph the nav, the language switch and
 * the footer show on every page. A glyph missing from the list still renders (it comes from the
 * full family), but the page then downloads a whole slice of that family again, so every Han
 * character in those three components must be listed. The subset face only takes over when its
 * axes match the full request, so Base.astro must build both requests from the same strings.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { CHROME_SUBSETS } from '../src/lib/chrome-glyphs.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
/** Source without block, line and HTML comments (a `//` right after a colon is a URL, not a comment). */
const stripComments = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

const CHROME_FILES = [
  'src/components/site/Nav.astro',
  'src/components/site/LanguageSwitcher.astro',
  'src/components/site/Footer.astro',
];

test('every Han character in the nav, the language switch and the footer is in a subset', () => {
  const listed = new Set(CHROME_SUBSETS.flatMap((s) => [...s.glyphs]));
  for (const file of CHROME_FILES) {
    const han = new Set(stripComments(read(file)).match(/\p{Script=Han}/gu) ?? []);
    const missing = [...han].filter((c) => !listed.has(c));
    assert.deepEqual(missing, [], `${file}: add these glyphs to CHROME_SUBSETS`);
  }
});

test('no glyph is listed twice within a family', () => {
  for (const { family, glyphs } of CHROME_SUBSETS) {
    assert.equal(new Set(glyphs).size, [...glyphs].length, `${family}: ${glyphs}`);
  }
});

test('Base.astro builds the full and the subset request of each family from the same strings', () => {
  const base = stripComments(read('src/layouts/Base.astro'));
  for (const { family } of CHROME_SUBSETS) {
    // a hard-coded `family=…` entry could carry other axes, and the subset face would no longer match
    assert.ok(!base.includes(`family=${family}`), `Base.astro hard-codes family=${family}`);
    assert.ok(base.includes(`'${family}'`), `the cjk request in Base.astro asks for ${family}`);
  }
  // later @font-face rules are tried first, so the subsets must follow the cjk link (and in <noscript>)
  const cjk = [...base.matchAll(/href=\{cjkFonts\}/g)].map((m) => m.index);
  const chrome = [...base.matchAll(/chromeFonts\.map\(/g)].map((m) => m.index);
  assert.equal(cjk.length, 2, 'the cjk link and its <noscript> copy');
  assert.equal(chrome.length, 2, 'the chrome links and their <noscript> copies');
  cjk.forEach((at, i) => assert.ok(at < chrome[i], 'the chrome links come after the cjk link'));
});
