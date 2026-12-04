/**
 * Recipe Lab · Table 13: copy checks (node --test, no dependencies).
 *
 * The design doc's 禁用字串 list (测试): no 「凍 = T」, "306", "206", the letter X for char siu,
 * 「肥啲定瘦啲」 or any HK$ / dollar amount in copy or alt text. lab-copy.ts holds the rules
 * (BANNED) and every string (allCopyStrings); the option words live in lab-data.ts. When a
 * build exists (dist/lab/index.html), its text and its alt / aria / title / meta values are
 * checked too. The in-browser QA does the same for every step of a played game.
 *
 * The back-kitchen copy (kitchen spec F: KITCHEN, the changed PAGE strings and WHY.cut[0]) and
 * the copy rules of lab-copy.ts (one shop's four kinds of char siu, "counts" not "records", no
 * 「醃 N h」, "the Philippines" mid-sentence, the spoken bill date, no dead copy, the × read as
 * words) are checked below as well.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import * as copy from '../src/components/lab/lab-copy.ts';
import { LAB_FIELDS, LAB_OPTIONS, LAB_FIELD_LABELS } from '../src/components/lab/lab-data.ts';

const {
  BANNED,
  BILL,
  GLAZE,
  KITCHEN,
  MARKS,
  PAGE,
  READBACK,
  READBACK_WORDS,
  SERVE,
  SOURCES,
  WHY,
  WHY_STOP,
  YUE,
  YUE_REVIEWED,
  allCopyStrings,
  assertNoBanned,
  billDate,
  billDateLong,
  findBanned,
  plain,
  regionInSentence,
} = copy;

const BUILT = fileURLToPath(new URL('../dist/lab/index.html', import.meta.url));

/** Every string inside a value (objects, arrays), like lab-copy's own collect(). */
function stringsIn(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => stringsIn(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => stringsIn(v, out));
  return out;
}

const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;

test('BANNED rules catch the doc examples and let the honest strings through', () => {
  for (const bad of ['凍 = T', '凍=T', 'Table 306', 'code 206', 'X = 叉燒', 'X 例牌', 'char siu = X', '肥啲定瘦啲', 'HK$30', '30 dollars', '三十蚊', '港幣']) {
    assert.ok(findBanned(bad).length > 0, `should be banned: ${bad}`);
  }
  for (const ok of ['× is a cross, not the letter X.', 'xá xíu', '凍飲', '01/12/2026', 'Table 13', 'Line 2 of 5']) {
    assert.deepEqual(findBanned(ok), [], `should pass: ${ok}`);
  }
  assert.ok(BANNED.length >= 6);
});

test('every copy string passes the banned list', () => {
  const strings = allCopyStrings();
  assert.ok(strings.length > 300, `expected the whole copy, got ${strings.length} strings`);
  for (const s of strings) assertNoBanned(s, 'lab-copy.ts');
});

test('every option label, short word and Cantonese term passes, and short words fit the slip', () => {
  for (const field of LAB_FIELDS) {
    assertNoBanned(LAB_FIELD_LABELS[field], `LAB_FIELD_LABELS.${field}`);
    for (const option of LAB_OPTIONS[field]) {
      for (const text of [option.label, option.short, option.zh?.text]) if (text) assertNoBanned(text, `${field}=${option.slug}`);
      if (option.short) assert.ok([...option.short].length <= 12, `${field}=${option.slug} short word is longer than 12: ${option.short}`);
    }
  }
});

// ---------------------------------------------------------------------------
// The back kitchen (kitchen spec F)
// ---------------------------------------------------------------------------

/** Kitchen spec F.1, verbatim. */
const KITCHEN_F1 = {
  heading: { en: 'Back kitchen', yue: '後廚' },
  voice: {
    cut: { en: "Table 13's order is in. Board's set.", yue: '十三號枱有單。砧板執好咗。' },
    red: { en: "Pork's on the board. Now the colour.", yue: '肉上咗砧板，跟住上色。' },
    marinate: { en: "Marinade's mixed. How long does it sit?", yue: '醃料整好咗，醃幾耐？' },
    method: { en: 'Stove, oven or roast shop? Your call.', yue: '爐頭、焗爐定買燒味？你話事。' },
    glaze: { en: 'Maltose is warm. Brush it on, or not.', yue: '麥芽糖熱咗，掃唔掃隨你。' },
  },
  editing: { en: 'Changing a line. Write it down when right.', yue: '改一行，啱就寫低。' },
  passReady: { en: "Table 13's char siu is ready.", yue: '十三號枱，叉燒好喇！' },
  passSign: { en: 'THE PASS', yue: '出餐口' },
};

test('KITCHEN holds exactly the kitchen spec F.1 strings, a voice line for every field and no pass button', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(KITCHEN)), KITCHEN_F1);
  assert.deepEqual(Object.keys(KITCHEN.voice).sort(), [...LAB_FIELDS].sort());
  assert.equal('sendOut' in KITCHEN, false, 'the pass has no button, so there is no KITCHEN.sendOut');
});

test('every KITCHEN string passes the banned list and is in allCopyStrings()', () => {
  const all = new Set(allCopyStrings());
  const kitchen = stringsIn(KITCHEN);
  assert.equal(kitchen.length, 18);
  for (const s of kitchen) {
    assertNoBanned(s, 'KITCHEN');
    assert.ok(all.has(s), `allCopyStrings() is missing ${JSON.stringify(s)}`);
  }
});

test('kitchen voice lines are 8 English words or fewer (kitchen spec B.5)', () => {
  for (const say of [...Object.values(KITCHEN.voice), KITCHEN.editing, KITCHEN.passReady]) {
    assert.ok(words(say.en) <= 8, `${words(say.en)} words: ${say.en}`);
  }
});

test('kitchen copy shows no score, count, fraction, percentage, stars or price', () => {
  for (const s of stringsIn(KITCHEN)) {
    // The only number is the table number 13.
    assert.deepEqual(s.replace(/13|十三/g, '').match(/[0-9０-９]/g), null, `number in ${s}`);
    assert.doesNotMatch(s, /%|★|☆|\bscore\b|\bpoints?\b|\bstars?\b|\/\s*[0-9]|分數|得分/i, s);
  }
});

test('the new Cantonese stays flagged for review and every yue line is Cantonese-only text', () => {
  assert.equal(YUE_REVIEWED, false, 'no native speaker has checked the Cantonese yet (kitchen spec F.3)');
  assert.equal(YUE, 'zh-HK');
  const f3 = ['後廚', '出餐口', '十三號枱有單。砧板執好咗。', '肉上咗砧板，跟住上色。', '醃料整好咗，醃幾耐？', '爐頭、焗爐定買燒味？你話事。', '麥芽糖熱咗，掃唔掃隨你。', '改一行，啱就寫低。', '十三號枱，叉燒好喇！'];
  const yueLines = [KITCHEN.heading, ...Object.values(KITCHEN.voice), KITCHEN.editing, KITCHEN.passReady, KITCHEN.passSign].map((s) => s.yue);
  assert.deepEqual([...yueLines].sort(), [...f3].sort());
  for (const line of yueLines) assert.doesNotMatch(line, /[A-Za-z]/, `Latin letters in a Cantonese line: ${line}`);
  assert.doesNotMatch(allCopyStrings().join('\n'), /拎出去/, '拎出去 was dropped from the spec');
});

test('PAGE description is the page description text', () => {
  assert.equal(
    PAGE.description,
    'Order char siu at our cha chaan teng: the back kitchen cooks your five choices, then the bill names the stop on the map whose char siu you made.',
  );
});

test('the pass reuses SERVE.chop and SERVE.arrive unchanged', () => {
  assert.deepEqual({ ...SERVE.chop }, { en: 'Chop! Chop! Chop!', yue: '斬！斬！斬！' });
  assert.deepEqual({ ...SERVE.arrive }, { en: "Char siu's here!", yue: '叉燒到！' });
});

// ---------------------------------------------------------------------------
// Copy rules in lab-copy.ts
// ---------------------------------------------------------------------------

test('decision 0.19: WHY.cut[0] says only what HK01 says, still Reported + HK01', () => {
  const fact = WHY.cut[0];
  assert.equal(
    plain(fact.text),
    'One Hong Kong roast-meat shop sells four kinds of char siu, 半肥瘦 (half fat, half lean), 爽叉, 肥叉 (fatty) and 瘦叉 (lean), and gives each one a house name of its own.',
  );
  assert.equal(fact.evidence, 'reported');
  assert.deepEqual(fact.sources, [SOURCES.hk01]);
  for (const term of ['半肥瘦', '爽叉', '肥叉', '瘦叉']) {
    assert.ok(fact.text.some((run) => typeof run === 'object' && run.text === term && run.lang === YUE), `${term} is a zh-HK run`);
  }
  assert.doesNotMatch(plain(fact.text), /sort char siu by fat|not the cut|vary from shop/);
  // The four words are the kinds, not the shop's house names:
  // no "house name …:" introducing them, and no house name printed (no new Cantonese terms).
  assert.doesNotMatch(plain(fact.text), /house names?[^.]*:/);
  assert.doesNotMatch(plain(fact.text), /三粒叉|第一刀|一天片|柴皮叉/);
  // The second card fact (MICHELIN 2020) is unchanged.
  assert.equal(WHY.cut[1].evidence, 'reported');
  assert.deepEqual(WHY.cut[1].sources, [SOURCES.michelin2020]);
});

test('no copy claims a recipe does not record a choice that it only leaves uncounted', () => {
  assert.equal(BILL.lineStop(null), 'No stop on the map counts this choice.');
  assert.equal(BILL.lineStop('The Philippines'), 'From the Philippines recipe.');
  for (const s of [BILL.lineStop(null), ...WHY_STOP.rules, WHY_STOP.none('Guangdong')]) {
    assert.doesNotMatch(s, /\brecords?\b/, s);
  }
  assert.match(WHY_STOP.rules[0], /answers we noted/);
});

test('the Cantonese read-back never says 「醃 N h」; it is left out for those orders', () => {
  for (const value of ['1h', '4h', '24h', '48h']) {
    assert.equal(READBACK_WORDS.marinate[value].yue, null, value);
    const line = READBACK.waiter({ cut: 'collar', red: 'nanru', marinate: value, method: 'oven-roast', glaze: 'charred' });
    assert.equal(line.yue, null, value);
    assert.match(line.en, /^Table 13! One regular plate of char siu: /);
  }
  assert.equal(READBACK_WORDS.marinate.overnight.yue, '醃過夜');
  assert.equal(READBACK_WORDS.marinate['0h'].yue, '即做');
  assert.equal(
    READBACK.waiter({ cut: 'belly', red: 'nanru', marinate: 'overnight', method: 'oven-roast', glaze: 'charred' }).yue,
    '十三號枱！例牌叉燒一碟：五花腩、南乳、醃過夜、焗爐燒、掃到燶邊！',
  );
  assert.doesNotMatch(allCopyStrings().join('\n'), /醃\s*\d+\s*h/);
});

test('the tie line writes "the Philippines" mid-sentence and leaves printed labels alone', () => {
  assert.equal(regionInSentence('The Philippines'), 'the Philippines');
  assert.equal(regionInSentence('Japan'), 'Japan');
  assert.equal(regionInSentence('06 The Philippines'), '06 The Philippines');
  assert.equal(BILL.sameAnswers(['Hawaiʻi', 'Japan', 'The Philippines']), 'Same answers also match: Hawaiʻi, Japan and the Philippines.');
  assert.equal(BILL.sameAnswers(['05 Japan', '06 The Philippines']), 'Same answers also match: 05 Japan and 06 The Philippines.');
});

test('the spoken bill date is in words; the printed one stays day/month/year', () => {
  const day = new Date(2026, 11, 1);
  assert.equal(billDate(day), '01/12/2026');
  assert.equal(billDateLong(day), '1 December 2026');
  assert.equal(billDateLong(new Date(2027, 0, 31)), '31 January 2027');
  assert.deepEqual(BILL.meta(day), { en: 'Table 13 · Dine in · 1 December 2026', yue: '枱 13 · 堂食 · 01/12/2026' });
  // The old call shape (a printed string) still works while callers move to passing the Date.
  assert.deepEqual(BILL.meta('01/12/2026'), { en: 'Table 13 · Dine in · 01/12/2026', yue: '枱 13 · 堂食 · 01/12/2026' });
});

test('dead copy and helpers are gone', () => {
  const gone = ['STEPS', 'TABLE_YUE', 'DISH_STOP_IDS', 'questionHeading', 'stopName', 'stopNo', 'stopNoLabel'];
  for (const name of gone) assert.equal(name in copy, false, `${name} should not be exported`);
  assert.equal('sceneAlt' in copy.DOOR, false);
  assert.equal('neonAlt' in copy.DOOR, false);
  assert.equal('sceneAlt' in copy.SEAT, false);
  assert.equal('player' in copy.SEAT, false);
  assert.equal('handAlt' in copy.SHARE_TABLE, false);
  assert.equal('tableLine' in READBACK, false);
  assert.equal('sceneAlt' in SERVE, false, 'kitchen spec F.2: SERVE.sceneAlt is deleted');
  assert.equal('trayAlt' in GLAZE, false, 'kitchen spec F.2: GLAZE.trayAlt is deleted (the tray is gone)');
  const all = allCopyStrings().join('\n');
  for (const dead of ['A cleaver chops', 'A warm neon sign', 'old tenement shopfront', 'glass-top table with a wooden edge', "I'd like to order", "waiter's hand points", 'ready for the brush']) {
    assert.ok(!all.includes(dead), `dead string still in the copy: ${dead}`);
  }
});

test('the × in the marks panel is printed but read as words', () => {
  const [first, second] = MARKS.cross.fact.text;
  assert.equal(typeof first, 'object');
  assert.equal(first.text, '×');
  assert.equal(first.sr, 'This mark');
  assert.ok(!first.sr.includes('×'));
  assert.equal(first.lang, undefined);
  assert.match(second, /^ is a cross, not the letter X\./);
  // plain() is for aria strings, so it gives the words, not the glyph.
  assert.match(plain(MARKS.cross.fact.text), /^This mark is a cross, not the letter X\./);
  assert.doesNotMatch(plain(MARKS.cross.fact.text), /×/);
});

test('a11y (slip "0 h" row, WCAG 2.5.3): a written slip row is named with the words printed on it', () => {
  for (const field of LAB_FIELDS) {
    const fieldWord = copy.FIELD_COPY[field].slip.en.toLowerCase();
    for (const option of LAB_OPTIONS[field]) {
      // What the pen writes on the slip and the strip: OrderSlip's slipWords(field, value).en.
      const shown = option.short ?? copy.spoken(field, option.slug).en;
      const name = READBACK.editRow(field, option.label, shown).label;
      const lower = name.toLowerCase();
      assert.ok(lower.includes(shown.toLowerCase()), `${field}=${option.slug}: "${name}" lacks the slip word "${shown}"`);
      assert.ok(lower.includes(fieldWord), `${field}=${option.slug}: "${name}" lacks the printed field word "${fieldWord}"`);
      assert.ok(lower.includes(option.label.toLowerCase()), `${field}=${option.slug}: "${name}" lost the label`);
      assert.match(name, /^Change .+ \(now: .+\)$/);
      assertNoBanned(name, `editRow ${field}=${option.slug}`);
    }
  }
  // The slip word goes first, the label follows in lower case.
  assert.equal(
    READBACK.editRow('marinate', 'No marinating, cook right away', '0 h').label,
    'Change how long to marinate (now: 0 h, no marinating, cook right away)',
  );
  assert.equal(
    READBACK.editRow('red', 'No red, just soy sauce', 'soy only').label,
    'Change where the red comes from (now: soy only, no red, just soy sauce)',
  );
  assert.equal(
    READBACK.editRow('method', 'Buy roast meat and plate it on rice', 'bought in').label,
    'Change cooking method (now: bought in, buy roast meat and plate it on rice)',
  );
  // A label that already holds the slip word stays as it is.
  assert.equal(READBACK.editRow('cut', 'Pork belly', 'belly').label, 'Change cut (now: Pork belly)');
  assert.equal(READBACK.editRow('marinate', '1 hour', '1 h').label, 'Change how long to marinate (now: 1 hour)');
  // No slip word (the bill's Change list shows this label as its text): the label alone.
  assert.equal(READBACK.editRow('cut', 'Pork belly').label, 'Change cut (now: Pork belly)');
  assert.equal(copy.labelInName('', 'Overnight'), 'Overnight');
  assert.equal(copy.labelInName('overnight', 'Overnight'), 'Overnight');
  // LabOption.label itself is unchanged (kitchen spec F.2).
  assert.equal(LAB_OPTIONS.marinate.find((o) => o.slug === '0h').label, 'No marinating, cook right away');
});

// ---------------------------------------------------------------------------
// The built page
// ---------------------------------------------------------------------------

/** Text nodes plus the attribute values people read (alt, aria-*, title, meta content), from built HTML. */
function readableParts(html) {
  const parts = [];
  for (const m of html.matchAll(/\s(?:alt|aria-label|aria-description|title|placeholder|content)="([^"]*)"/g)) parts.push(m[1]);
  const body = html
    .replace(/<script\b[\s\S]*?<\/script>/g, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/g, ' ')
    .replace(/<template\b[^>]*>/g, ' ')
    .replace(/<[^>]+>/g, '\n');
  parts.push(...body.split('\n').map((s) => s.trim()).filter(Boolean));
  return parts.map((s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
}

test('the built /lab/ page passes the banned list (skipped before a build)', { skip: !existsSync(BUILT) && 'no dist/lab/index.html' }, () => {
  const html = readFileSync(BUILT, 'utf8');
  const parts = readableParts(html);
  assert.ok(parts.some((p) => p.includes('Recipe Lab')), 'the page title is in the HTML');
  for (const part of parts) assertNoBanned(part, 'dist/lab/index.html');
});
