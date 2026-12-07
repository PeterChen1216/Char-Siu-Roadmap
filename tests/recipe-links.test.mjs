/**
 * Recipe pages: noteParagraphs() in recipe-utils.ts (node --test, no dependencies).
 *
 * The "About this source" block splits a recipe's `origin.note` into paragraphs at
 * "How the sources were reconciled:" and "What is local:", and links every bare URL.
 * The notes cite URLs in brackets followed by punctuation ("…/manapua/);"), so the
 * closing bracket and the punctuation must stay outside the link, and the text must
 * come back unchanged when the runs are joined.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { noteParagraphs } from '../src/components/recipe/recipe-utils.ts';

const joined = (paragraphs) => paragraphs.flat().map((run) => run.text).join('');
const hrefs = (paragraphs) => paragraphs.flat().flatMap((run) => (run.href ? [run.href] : []));

/** noteParagraphs(), checked for the round trip and for link text = href. */
function parse(note) {
  const paragraphs = noteParagraphs(note);
  assert.equal(joined(paragraphs), note, 'joining the runs gives back the note');
  for (const run of paragraphs.flat()) {
    if (run.href) assert.equal(run.text, run.href, 'a link shows its own URL');
  }
  return paragraphs;
}

test('a URL followed by ");" keeps the bracket and semicolon outside the link', () => {
  const note = 'Ono Hawaiian Recipes (https://onohawaiianrecipes.com/recipes/manapua/); next source';
  assert.deepEqual(parse(note), [
    [
      { text: 'Ono Hawaiian Recipes (' },
      { text: 'https://onohawaiianrecipes.com/recipes/manapua/', href: 'https://onohawaiianrecipes.com/recipes/manapua/' },
      { text: '); next source' },
    ],
  ]);
});

test('a URL followed by ")." at the end of the note', () => {
  const note = 'reader recipe (https://hawaii.edu/recipes/snack/manapua.html).';
  const [runs] = parse(note);
  assert.deepEqual(runs.at(-2), {
    text: 'https://hawaii.edu/recipes/snack/manapua.html',
    href: 'https://hawaii.edu/recipes/snack/manapua.html',
  });
  assert.deepEqual(runs.at(-1), { text: ').' });
});

test('a URL followed by "),"', () => {
  const note = '9 Apr 1997 (https://archives.starbulletin.com/1997/04/09/features/request.html), which pairs';
  const paragraphs = parse(note);
  assert.deepEqual(hrefs(paragraphs), ['https://archives.starbulletin.com/1997/04/09/features/request.html']);
  assert.equal(paragraphs[0].at(-1).text, '), which pairs');
});

test('a URL with a "?p=" query keeps the query', () => {
  const paragraphs = parse('Foxy Folksy (https://www.foxyfolksy.com/?p=5430). How the sources were reconciled: x');
  assert.deepEqual(hrefs(paragraphs), ['https://www.foxyfolksy.com/?p=5430']);
});

test('a percent-encoded URL stays whole', () => {
  const url = 'https://www.kyounoryouri.jp/recipe/19848_%E3%83%81%E3%83%A3%E3%83%BC%E3%82%B7%E3%83%A5%E3%83%BC.html';
  assert.deepEqual(hrefs(parse(`みんなのきょうの料理 (${url}).`)), [url]);
});

test('punctuation after a URL with no bracket stays in the text', () => {
  const paragraphs = parse('(TVBS 食尚玩家, https://supertaste.tvbs.com.tw/food/312313). Also see https://example.com/a: done');
  assert.deepEqual(hrefs(paragraphs), ['https://supertaste.tvbs.com.tw/food/312313', 'https://example.com/a']);
});

test('text with no URL is one plain run', () => {
  const note = 'A Guangzhou roast-meat recipe; no links here (or brackets).';
  assert.deepEqual(parse(note), [[{ text: note }]]);
});

test('a note with both lead-ins is three paragraphs', () => {
  const note =
    'Synthesised from: A (https://a.example/one); B (https://b.example/two). ' +
    'How the sources were reconciled: A is the backbone. ' +
    'What is local: a larger bun.';
  const paragraphs = parse(note);
  assert.equal(paragraphs.length, 3);
  assert.ok(paragraphs[0][0].text.startsWith('Synthesised from:'));
  assert.ok(paragraphs[1][0].text.startsWith('How the sources were reconciled:'));
  assert.deepEqual(paragraphs[2], [{ text: 'What is local: a larger bun.' }]);
  assert.deepEqual(hrefs(paragraphs), ['https://a.example/one', 'https://b.example/two']);
});

test('a note with only "What is local:" is two paragraphs', () => {
  const paragraphs = parse('Synthesised from: A (https://a.example/). What is local: mui tau collar.');
  assert.equal(paragraphs.length, 2);
  assert.ok(paragraphs[1][0].text.startsWith('What is local:'));
});

test('a note with neither lead-in stays one paragraph', () => {
  const note =
    'Synthesised from: Made With Lau (https://madewithlau.com/recipes/char-siu-chinese-bbq-pork). ' +
    'Local: this is Chinatown barbecue. How we reconciled them: the marinade follows Made With Lau.';
  const paragraphs = parse(note);
  assert.equal(paragraphs.length, 1);
  assert.deepEqual(hrefs(paragraphs), ['https://madewithlau.com/recipes/char-siu-chinese-bbq-pork']);
});
