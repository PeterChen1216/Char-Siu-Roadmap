/**
 * Recipe Lab · Table 13: data layer tests (node --test).
 * The .ts modules are imported directly: Node strips TypeScript types by default from 22.18
 * (23.6 on the 23 line). package.json `engines` asks for ^22.23.4 || >=23.6.0, Astro 7's own
 * floor, which is above that; on an older Node the imports fail with ERR_UNKNOWN_FILE_EXTENSION.
 *
 * Covers the URL round trip and loading rules, the matcher (ties go to the lower route
 * order, `unknown` never scores), the recipe `lab:` blocks, and a REACHABILITY report over
 * all 4 × 5 × 6 × 7 × 4 = 3,360 answer sets. A stop that never wins only logs a warning;
 * it never fails the run (design doc, 匹配算法 and 待定问题 1).
 *
 * The YAML is read with a small reader for the one-line flow style the `lab:` blocks use
 * (see src/content.config.ts), and the reader is cross-checked against the `yaml` package
 * (a dev dependency).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

import {
  LAB_ENUMS,
  LAB_FIELDS,
  LAB_OPTIONS,
  UNKNOWN,
  buildLabStops,
  isComplete,
  normaliseLab,
  toClientStop,
} from '../src/components/lab/lab-data.ts';
import { matchedFields, rank, result, score } from '../src/components/lab/lab-match.ts';
import { V1_ALIASES, parse, serialize } from '../src/components/lab/lab-url.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RECIPES_DIR = path.join(ROOT, 'src/content/recipes');
const STOPS_DIR = path.join(ROOT, 'src/content/stops');

// ---------------------------------------------------------------------------
// Reading our own YAML
// ---------------------------------------------------------------------------

const yamlFiles = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') && !f.startsWith('_'))
    .sort()
    .map((f) => ({ id: f.slice(0, -'.yaml'.length), file: path.join(dir, f), text: readFileSync(path.join(dir, f), 'utf8') }));

const unquote = (s) => {
  const v = s.replace(/\s+#.*$/, '').trim();
  if (/^".*"$/.test(v)) return JSON.parse(v);
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  return v;
};

/** A top-level `key: value` scalar. */
function topScalar(text, key) {
  const m = text.match(new RegExp(`^${key}:[ \\t]*(.+?)[ \\t]*$`, 'm'));
  return m ? unquote(m[1]) : undefined;
}

/** `  child: value` lines under a top-level `key:` block. */
function nestedScalars(text, key) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l === `${key}:`);
  const out = {};
  if (start < 0) return out;
  for (const line of lines.slice(start + 1)) {
    if (!/^\s/.test(line)) break;
    const m = line.match(/^ {2}(\w+):[ \t]*(.+?)[ \t]*$/);
    if (m) out[m[1]] = unquote(m[2]);
  }
  return out;
}

const FIELD_LINE = /^ {2}(cut|red|marinate|method|glaze):[ \t]*(.*?)[ \t]*$/;
const FIELD_OBJECT = /^\{\s*accepts:\s*(unknown|\[[^\]]*\])\s*,\s*why:\s*"((?:[^"\\]|\\.)*)"\s*\}$/;

/** The `lab:` block of a recipe file, as written (bare `unknown` stays a string). */
function readLab(text, file) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^lab:\s*$/.test(l));
  if (start < 0) return undefined;
  const lab = {};
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '' || /^\s*#/.test(line)) continue;
    if (!/^\s/.test(line)) break;
    const m = line.match(FIELD_LINE);
    assert.ok(m, `${file}: lab line is not in the one-line flow style: ${line}`);
    const [, field, value] = m;
    assert.ok(!(field in lab), `${file}: lab.${field} is written twice`);
    if (value === UNKNOWN) {
      lab[field] = UNKNOWN;
      continue;
    }
    const o = value.match(FIELD_OBJECT);
    assert.ok(o, `${file}: lab.${field} must be \`unknown\` or { accepts: [...] | unknown, why: "..." }`);
    const accepts =
      o[1] === UNKNOWN
        ? UNKNOWN
        : o[1]
            .slice(1, -1)
            .split(',')
            .map((s) => unquote(s))
            .filter(Boolean);
    lab[field] = { accepts, why: JSON.parse(`"${o[2]}"`) };
  }
  return lab;
}

const stopFiles = yamlFiles(STOPS_DIR);
const recipeFiles = yamlFiles(RECIPES_DIR);

const stopEntries = stopFiles.map(({ id, text }) => {
  // The whole localName object, nameLink included, as Astro's loader hands it over.
  const localName = nestedScalars(text, 'localName');
  return {
    id,
    data: {
      order: Number(topScalar(text, 'order')),
      region: topScalar(text, 'region'),
      route: topScalar(text, 'route'),
      localName: { ...localName, script: localName.script ?? '', language: localName.language ?? '' },
    },
  };
});

const recipeEntries = recipeFiles.map(({ id, file, text }) => ({
  id,
  file,
  text,
  data: { stop: { id: topScalar(text, 'stop') }, name: topScalar(text, 'name'), lab: readLab(text, file) },
}));

const labStops = buildLabStops(stopEntries, recipeEntries);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Every complete answer set: 4 × 5 × 6 × 7 × 4 = 3,360. */
function* allAnswers() {
  for (const cut of LAB_ENUMS.cut)
    for (const red of LAB_ENUMS.red)
      for (const marinate of LAB_ENUMS.marinate)
        for (const method of LAB_ENUMS.method)
          for (const glaze of LAB_ENUMS.glaze) yield { cut, red, marinate, method, glaze };
}

const ALL_UNKNOWN = { cut: UNKNOWN, red: UNKNOWN, marinate: UNKNOWN, method: UNKNOWN, glaze: UNKNOWN };
const fake = (id, order, lab) => ({ id, order, lab: normaliseLab({ ...ALL_UNKNOWN, ...lab }) });
const acc = (...values) => ({ accepts: values, why: 'test' });

// ---------------------------------------------------------------------------
// Recipe data
// ---------------------------------------------------------------------------

test('every recipe has a lab block with all five fields, valid slugs and a why', () => {
  assert.ok(recipeEntries.length > 0, 'no recipe YAML found');
  for (const recipe of recipeEntries) {
    const { lab } = recipe.data;
    assert.ok(lab, `${recipe.id}: no lab block`);
    assert.deepEqual(Object.keys(lab).sort(), [...LAB_FIELDS].sort(), `${recipe.id}: lab fields`);
    for (const field of LAB_FIELDS) {
      const value = lab[field];
      if (value === UNKNOWN) continue;
      assert.ok(value.why.trim().length > 0, `${recipe.id}.${field}: empty why`);
      if (value.accepts === UNKNOWN) continue;
      assert.ok(value.accepts.length > 0, `${recipe.id}.${field}: empty accepts`);
      assert.equal(new Set(value.accepts).size, value.accepts.length, `${recipe.id}.${field}: duplicate value`);
      for (const slug of value.accepts) {
        assert.ok(LAB_ENUMS[field].includes(slug), `${recipe.id}.${field}: "${slug}" is not a ${field} slug`);
      }
    }
  }
});

test('lab blocks read the same with a full YAML parser', () => {
  for (const recipe of recipeEntries) {
    const parsed = YAML.parse(recipe.text);
    assert.deepEqual(parsed.lab, recipe.data.lab, `${recipe.id}: the test's reader disagrees with yaml`);
  }
});

test('every origin and migration stop has exactly one lab recipe, numbered by route order like the gallery', () => {
  const all = [...stopEntries].sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));
  // A media stop (Seattle) is about how the dish is passed on, not a recipe of its own, so it is not a table in the game.
  const ordered = all.filter((s) => s.data.route !== 'media');
  assert.equal(labStops.length, ordered.length, 'a stop is missing from the game');
  labStops.forEach((stop, i) => {
    assert.equal(stop.id, ordered[i].id);
    assert.equal(stop.no, String(all.indexOf(ordered[i])).padStart(2, '0'));
    assert.equal(stop.recipeHref, `/recipes/${stop.recipeId}/`);
    assert.equal(stop.storyHref, `/stops/${stop.id}/`);
  });
  assert.equal(ordered[0].data.route, 'origin', 'the origin stop should be NO. 00');
  for (const stop of ordered) {
    const recipes = recipeEntries.filter((r) => r.data.stop.id === stop.id && r.data.lab);
    assert.equal(recipes.length, 1, `${stop.id}: ${recipes.length} lab recipes`);
  }
});

test('island stops: toClientStop keeps only what the island reads, and the matcher agrees', () => {
  const clients = labStops.map(toClientStop);
  labStops.forEach((record, i) => {
    const client = clients[i];
    assert.deepEqual(Object.keys(client), ['id', 'order', 'no', 'region', 'localName', 'recipeHref', 'lab'], record.id);
    for (const key of ['id', 'order', 'no', 'region', 'recipeHref']) assert.equal(client[key], record[key], `${record.id}.${key}`);
    // buildLabStops copies only the typed localName keys (the YAML also has nameLink) ...
    assert.ok(Object.keys(record.localName).every((k) => ['script', 'latin', 'language'].includes(k)), `${record.id}: localName keys`);
    // ... and the island gets only what lab-copy's dish() fallback reads.
    const { script, latin } = record.localName;
    assert.deepEqual(client.localName, latin === undefined ? { script } : { script, latin }, `${record.id}: client localName`);
    for (const field of LAB_FIELDS) {
      assert.deepEqual(client.lab[field], { accepts: record.lab[field].accepts }, `${record.id}.${field}: accepts only`);
    }
    assert.deepEqual(toClientStop(client), client, `${record.id}: toClientStop twice changes nothing`);
    const json = JSON.stringify(client);
    for (const field of LAB_FIELDS) {
      const why = record.lab[field].why;
      if (why) assert.ok(!json.includes(JSON.stringify(why).slice(1, -1)), `${record.id}.${field}: why reached the island`);
    }
    for (const key of ['why', 'nameLink', 'recipeName', 'recipeId', 'storyHref', 'language']) {
      assert.ok(!json.includes(`"${key}"`), `${record.id}: "${key}" reached the island`);
    }
  });
  for (const answers of allAnswers()) {
    const full = result(answers, labStops);
    const slim = result(answers, clients);
    assert.equal(slim.winner.id, full.winner.id);
    assert.equal(slim.nextTable?.id, full.nextTable?.id);
    assert.deepEqual(slim.tiedWithWinner.map((s) => s.id), full.tiedWithWinner.map((s) => s.id));
    assert.deepEqual(slim.matchedFields, full.matchedFields);
  }
  const size = (v) => Buffer.byteLength(JSON.stringify(v));
  console.log(`island stops JSON: ${size(clients)} bytes (full records: ${size(labStops)} bytes)`);
});

test('option metadata covers every slug once and carries no 待查 terms', () => {
  for (const field of LAB_FIELDS) {
    assert.deepEqual(
      LAB_OPTIONS[field].map((o) => o.slug),
      [...LAB_ENUMS[field]],
      `${field}: options must follow the enum order`,
    );
    for (const option of LAB_OPTIONS[field]) {
      assert.equal(option.field, field);
      assert.ok(option.label.trim(), `${field}=${option.slug}: no English label`);
      if (option.zh) {
        assert.equal(option.zh.lang, 'zh-HK');
        assert.ok(!/待查|\[|\]/.test(option.zh.text), `${field}=${option.slug}: placeholder term`);
      }
    }
  }
  // The design doc marks these terms 待查: English only until checked.
  for (const [field, slug] of [
    ['cut', 'shoulder'],
    ['cut', 'tenderloin'],
    ['method', 'hang-roast'],
  ]) {
    assert.equal(LAB_OPTIONS[field].find((o) => o.slug === slug).zh, undefined, `${field}=${slug} must have no zh`);
  }
});

// ---------------------------------------------------------------------------
// URL
// ---------------------------------------------------------------------------

test('URL: serialize writes v=1 and the five keys in line order', () => {
  const answers = { glaze: 'charred', cut: 'belly', method: 'oven-roast', red: 'nanru', marinate: 'overnight' };
  assert.equal(serialize(answers), 'v=1&cut=belly&red=nanru&marinate=overnight&method=oven-roast&glaze=charred');
  assert.equal(
    serialize(answers, 'bill'),
    'v=1&cut=belly&red=nanru&marinate=overnight&method=oven-roast&glaze=charred&view=bill',
  );
  assert.equal(serialize({ cut: 'collar' }), 'v=1&cut=collar');
  assert.equal(serialize({}), 'v=1');
});

test('URL: every complete answer set round-trips, with and without a view', () => {
  let n = 0;
  for (const answers of allAnswers()) {
    const view = ['readback', 'bill', null][n++ % 3];
    const parsed = parse(`?${serialize(answers, view)}`);
    assert.equal(parsed.status, 'complete');
    assert.deepEqual(parsed.answers, answers);
    assert.equal(parsed.firstMissing, null);
    assert.equal(parsed.view, view);
    assert.ok(isComplete(parsed.answers));
  }
  assert.equal(n, 3360);
});

test('URL: parse accepts a leading "?", URLSearchParams, any key order, case and spaces', () => {
  const expected = { cut: 'collar', red: 'soy', marinate: '0h', method: 'braise', glaze: 'none' };
  for (const search of [
    '?v=1&cut=collar&red=soy&marinate=0h&method=braise&glaze=none',
    'glaze=none&method=braise&marinate=0h&red=soy&cut=collar&v=1',
    new URLSearchParams('v=1&cut=collar&red=soy&marinate=0h&method=braise&glaze=none'),
    '?v=1&cut=%20Collar%20&red=SOY&marinate=0H&method=Braise&glaze=none',
    '?cut=collar&red=soy&marinate=0h&method=braise&glaze=none', // no v: read as v=1
  ]) {
    const parsed = parse(search);
    assert.equal(parsed.status, 'complete', String(search));
    assert.deepEqual(parsed.answers, expected);
  }
});

test('URL: invalid values are dropped and give "invalid" (fresh order)', () => {
  for (const [search, key] of [
    ['?v=1&cut=collar&red=ketchup', 'red'],
    ['?v=1&cut=collar&red=nanru&marinate=overnight&method=oven-roast&glaze=sparkly', 'glaze'],
    ['?v=1&cut=', 'cut'],
    ['?v=1&cut=unknown', 'cut'], // `unknown` is a data value, never an answer
    ['?v=1&cut=collar&cut=belly', 'cut'], // conflicting repeats
    ['?v=1&method=oven', 'method'], // not a slug, and no alias yet
    ['?v=1&cut=constructor', 'cut'], // no prototype lookups
    ['?v=2&cut=collar', 'v'], // a version we do not know
    ['?v=1&v=2&cut=collar', 'v'],
  ]) {
    const parsed = parse(search);
    assert.equal(parsed.status, 'invalid', search);
    assert.deepEqual(parsed.answers, {}, `${search}: answers must be dropped`);
    assert.equal(parsed.firstMissing, 'cut');
    assert.equal(parsed.view, null);
    assert.ok(parsed.invalidKeys.includes(key), `${search}: expected ${key} in ${parsed.invalidKeys}`);
  }
});

test('URL: unrelated keys are ignored and identical repeats are fine', () => {
  const parsed = parse('?utm_source=x&fbclid=abc&v=1&cut=belly&cut=belly');
  assert.equal(parsed.status, 'partial');
  assert.deepEqual(parsed.answers, { cut: 'belly' });
});

test('URL: identical repeats of v and view count once; conflicting ones do not', () => {
  const order = 'cut=belly&red=nanru&marinate=overnight&method=oven-roast&glaze=none';
  const answers = { cut: 'belly', red: 'nanru', marinate: 'overnight', method: 'oven-roast', glaze: 'none' };
  for (const search of [`?v=1&v=1&${order}`, `?v=1&${order}&v=%201`, `?v=1&v=1&v=1&${order}`]) {
    const parsed = parse(search);
    assert.equal(parsed.status, 'complete', search);
    assert.deepEqual(parsed.answers, answers, search);
    assert.deepEqual(parsed.invalidKeys, [], search);
  }
  assert.equal(parse('?v=1&v=1&cut=belly').status, 'partial');
  for (const [tail, view] of [
    ['view=readback&view=readback', 'readback'],
    ['view=bill&view=Bill', 'bill'],
    ['view=readback&view=bill', null], // conflicting: ignored, the order itself still loads
    ['view=bill&view=kitchen', null],
  ]) {
    const parsed = parse(`?v=1&${order}&${tail}`);
    assert.equal(parsed.status, 'complete', tail);
    assert.equal(parsed.view, view, tail);
  }
  assert.equal(parse(`?v=1&v=2&${order}`).status, 'invalid', 'different versions stay invalid');
});

test('URL: a partial order continues from the first missing line', () => {
  for (const [search, firstMissing, answers] of [
    ['?v=1&cut=belly', 'red', { cut: 'belly' }],
    ['?v=1&cut=belly&red=nanru', 'marinate', { cut: 'belly', red: 'nanru' }],
    ['?v=1&red=nanru&glaze=none', 'cut', { red: 'nanru', glaze: 'none' }],
    [
      '?v=1&cut=belly&red=nanru&marinate=1h&method=bake',
      'glaze',
      { cut: 'belly', red: 'nanru', marinate: '1h', method: 'bake' },
    ],
    ['?v=1&cut=belly&marinate=1h&view=bill', 'red', { cut: 'belly', marinate: '1h' }],
  ]) {
    const parsed = parse(search);
    assert.equal(parsed.status, 'partial', search);
    assert.equal(parsed.firstMissing, firstMissing, search);
    assert.deepEqual(parsed.answers, answers, search);
    assert.equal(parsed.view, null, `${search}: view only applies to a complete order`);
  }
});

test('URL: no answers is "empty"; a bad view is ignored', () => {
  for (const search of ['', '?', '?v=1', '?utm_source=newsletter', '?view=bill', '?v=9']) {
    const parsed = parse(search);
    assert.equal(parsed.status, 'empty', search);
    assert.equal(parsed.firstMissing, 'cut');
  }
  const parsed = parse('?v=1&cut=collar&red=soy&marinate=0h&method=braise&glaze=none&view=kitchen');
  assert.equal(parsed.status, 'complete');
  assert.equal(parsed.view, null);
});

test('URL: the v=1 alias table maps old slugs (empty for now)', () => {
  assert.deepEqual(V1_ALIASES, {});
  const aliases = { method: { 'oven-roasted': 'oven-roast' }, red: { 'red-bean-curd': 'nanru' } };
  const parsed = parse('?v=1&cut=collar&red=Red-Bean-Curd&marinate=1h&method=oven-roasted&glaze=light', aliases);
  assert.equal(parsed.status, 'complete');
  assert.equal(parsed.answers.red, 'nanru');
  assert.equal(parsed.answers.method, 'oven-roast');
  assert.equal(parse('?v=1&method=oven-roasted').status, 'invalid', 'without the alias the old slug is invalid');
});

// ---------------------------------------------------------------------------
// Matcher
// ---------------------------------------------------------------------------

test('match: unknown never scores, and unwritten lines never score', () => {
  const blank = fake('blank', 0, {});
  const unknownAccepts = fake('unknown-accepts', 1, {
    cut: { accepts: UNKNOWN, why: 'test' },
    red: { accepts: UNKNOWN, why: 'test' },
  });
  for (const answers of allAnswers()) {
    assert.equal(score(answers, blank), 0);
    assert.equal(score(answers, unknownAccepts), 0);
  }
  const stop = fake('s', 0, { cut: acc('collar'), red: acc('nanru') });
  assert.equal(score({}, stop), 0);
  assert.equal(score({ cut: 'collar' }, stop), 1);
  assert.equal(score({ red: 'nanru', cut: 'collar', glaze: 'none' }, stop), 2);
});

test('match: a field accepts any value in its list', () => {
  const stop = fake('s', 0, { cut: acc('collar', 'belly', 'shoulder'), method: acc('oven-roast', 'bake') });
  assert.deepEqual(matchedFields({ cut: 'belly', method: 'bake', red: 'soy' }, stop), ['cut', 'method']);
  assert.deepEqual(matchedFields({ cut: 'tenderloin', method: 'braise' }, stop), []);
});

test('match: ties go to the lower route order, for the winner and for the next table', () => {
  const lab = { cut: acc('belly'), red: acc('nanru'), glaze: acc('charred') };
  const late = fake('late', 80, lab);
  const early = fake('early', 10, lab);
  const middle = fake('middle', 40, lab);
  const weaker = fake('weaker', 0, { cut: acc('belly') });
  const answers = { cut: 'belly', red: 'nanru', marinate: '1h', method: 'bake', glaze: 'charred' };

  const r = result(answers, [late, weaker, middle, early]);
  assert.equal(r.winner.id, 'early');
  assert.equal(r.nextTable.id, 'middle');
  assert.deepEqual(
    r.tiedWithWinner.map((s) => s.id),
    ['middle', 'late'],
  );
  assert.deepEqual(r.matchedFields, ['cut', 'red', 'glaze']);

  const ranked = rank(answers, [late, weaker, middle, early]);
  assert.deepEqual(
    ranked.map((e) => [e.stop.id, e.rank]),
    [
      ['early', 1],
      ['middle', 1],
      ['late', 1],
      ['weaker', 4],
    ],
  );
});

test('match: without a tie the next table is the best of the rest, ties again to the lower order', () => {
  const winner = fake('winner', 70, { cut: acc('collar'), red: acc('nanru'), glaze: acc('light') });
  const b = fake('b', 60, { cut: acc('collar') });
  const a = fake('a', 20, { glaze: acc('light') });
  const r = result({ cut: 'collar', red: 'nanru', glaze: 'light' }, [winner, b, a]);
  assert.equal(r.winner.id, 'winner');
  assert.deepEqual(r.tiedWithWinner, []);
  assert.equal(r.nextTable.id, 'a');
  assert.equal(result({ cut: 'collar' }, [winner]).nextTable, null);
  assert.throws(() => result({ cut: 'collar' }, []));
});

// ---------------------------------------------------------------------------
// Reachability (report only)
// ---------------------------------------------------------------------------

test('REACHABILITY: every answer set, real recipe data (0 wins only warns)', () => {
  const pad = (s, n) => String(s).padEnd(n);
  const lpad = (s, n) => String(s).padStart(n);
  const pct = (k, total) => `${((100 * k) / total).toFixed(1)}%`;
  const tally = new Map(labStops.map((s) => [s.id, { wins: 0, next: 0, tiedWin: 0 }]));
  let total = 0;
  let tiedResults = 0;
  let top5 = 0;

  for (const answers of allAnswers()) {
    total += 1;
    const r = result(answers, labStops);
    assert.ok(r.matchedFields.length >= 1, 'every answer set should match at least one field somewhere');
    if (r.matchedFields.length === 5) top5 += 1;
    tally.get(r.winner.id).wins += 1;
    if (r.nextTable) tally.get(r.nextTable.id).next += 1;
    if (r.tiedWithWinner.length) tiedResults += 1;
    for (const s of r.tiedWithWinner) tally.get(s.id).tiedWin += 1;
  }
  assert.equal(total, 3360);
  assert.equal(
    [...tally.values()].reduce((sum, t) => sum + t.wins, 0),
    total,
  );

  const lines = [];
  lines.push('');
  lines.push(`REACHABILITY over ${total} answer sets (${labStops.length} stops, ties to the lower route order)`);
  lines.push(
    `${pad('NO.', 4)}${pad('stop', 15)}${lpad('wins', 6)}${lpad('share', 8)}${lpad('next', 7)}${lpad('share', 8)}${lpad('tied', 7)}`,
  );
  for (const s of labStops) {
    const t = tally.get(s.id);
    lines.push(
      `${pad(s.no, 4)}${pad(s.id, 15)}${lpad(t.wins, 6)}${lpad(pct(t.wins, total), 8)}${lpad(t.next, 7)}${lpad(pct(t.next, total), 8)}${lpad(t.tiedWin, 7)}`,
    );
  }
  lines.push('next = how often the stop is "the next table ordered"; tied = how often it ties the winner');
  lines.push(`results with a tie at the top: ${tiedResults} (${pct(tiedResults, total)}); all five lines matched: ${top5}`);

  lines.push('');
  lines.push('Lab fields per stop (accepts; "?" = unknown):');
  for (const s of labStops) {
    const cells = LAB_FIELDS.map((f) => {
      const a = s.lab[f].accepts;
      return `${f}=${a === UNKNOWN ? '?' : a.join('|')}`;
    });
    lines.push(`${s.no} ${pad(s.id, 14)} ${cells.join('  ')}`);
  }

  const never = LAB_FIELDS.flatMap((f) =>
    LAB_ENUMS[f]
      .filter((v) => !labStops.some((s) => s.lab[f].accepts !== UNKNOWN && s.lab[f].accepts.includes(v)))
      .map((v) => `${f}=${v}`),
  );
  lines.push(`Options no stop accepts: ${never.join(', ') || 'none'}`);

  const example = { cut: 'belly', red: 'nanru', marinate: 'overnight', method: 'oven-roast', glaze: 'charred' };
  const ex = result(example, labStops);
  lines.push(
    `Example order (belly, nanru, overnight, oven-roast, charred): winner ${ex.winner.id}, next table ${ex.nextTable?.id}, tied: ${ex.tiedWithWinner.map((s) => s.id).join(', ') || 'none'}`,
  );
  console.log(lines.join('\n'));

  for (const s of labStops) {
    if (tally.get(s.id).wins === 0) {
      console.warn(
        `WARNING: ${s.no} ${s.id} never wins. Do not change the rule or invent data; the bill lists it under "Same answers also match".`,
      );
    }
  }
});
