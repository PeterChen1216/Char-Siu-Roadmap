/**
 * Recipe Lab · Table 13: state machine tests (node --test, no dependencies). Kitchen spec A.4,
 * A.5, G.2.
 * Node strips the TypeScript types (type stripping is on by default from Node 22.18 / 23.6),
 * so lab-state.ts is imported directly.
 *
 * Covers the pure reducer (every action, incl. the pass and sendOut), the load rules
 * (initialFromUrl, ownFor), Back / Forward (restoreFromHistory, readSnapshot), the address bar
 * (queryFor), how each action touches history (historyModeFor), the input blocks and skip
 * windows, and RichText's spoken runs. The last block replays a whole game through a small
 * history simulator that uses these functions the way RecipeLab does, and checks the Back /
 * Forward / reload results the kitchen spec A.5 promises.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  ALL_STEPS,
  INITIAL_STATE,
  LAB_MOTION,
  LINE_STEPS,
  RichText,
  blockMsFor,
  fieldOfStep,
  historyModeFor,
  initialFromUrl,
  labReducer,
  ownFor,
  phaseOf,
  placeOf,
  queryFor,
  readSnapshot,
  restoreFromHistory,
  selectionFor,
  settleBack,
  skipWindowFor,
  snapshotOf,
  stepAfter,
} from '../src/components/lab/lab-state.ts';
import { parse, serialize } from '../src/components/lab/lab-url.ts';

const ORDER = { cut: 'belly', red: 'nanru', marinate: 'overnight', method: 'oven-roast', glaze: 'glossy' };
const at = (step, extra = {}) => ({ ...INITIAL_STATE, step, ...extra });
const done = (step, extra = {}) => at(step, { answers: { ...ORDER }, draft: { ...ORDER }, ...extra });
const write = (answers) => ({ type: 'write', answers });
const snap = (step, extra = {}) => ({ lab: 1, step, editing: null, own: true, order: 0, from: null, ...extra });

describe('steps, phases and places', () => {
  test('the five lines are the kitchen phase; the pass has its own', () => {
    for (const step of LINE_STEPS) {
      assert.equal(phaseOf(step), 'kitchen');
      assert.equal(placeOf(step), 'kitchen');
    }
    assert.equal(phaseOf('pass'), 'pass');
    assert.equal(placeOf('pass'), 'kitchen');
    assert.equal(fieldOfStep('pass'), null);
  });
  test('door, seat, share table, read-back, serve and bill are at the table', () => {
    for (const step of ['door', 'seat', 'shareTable', 'readback', 'serve', 'bill']) {
      assert.equal(placeOf(step), 'table');
      assert.equal(phaseOf(step), step);
    }
  });
  test('ALL_STEPS lists every step once, the pass included', () => {
    assert.equal(new Set(ALL_STEPS).size, ALL_STEPS.length);
    assert.ok(ALL_STEPS.includes('pass'));
    assert.equal(ALL_STEPS.length, 12);
  });
  test('stepAfter: the next line; after line 5 the pass when complete, else the first gap', () => {
    assert.equal(stepAfter('cut', { cut: 'belly' }), 'line2');
    assert.equal(stepAfter('glaze', ORDER), 'pass');
    assert.equal(stepAfter('glaze', { cut: 'belly', glaze: 'none' }), 'line2');
  });
});

describe('labReducer', () => {
  test('enter and start move door → seat → line 1 only from their own step', () => {
    assert.equal(labReducer(at('door'), { type: 'enter' }).step, 'seat');
    const seat = at('seat');
    assert.equal(labReducer(seat, { type: 'enter' }), seat);
    assert.equal(labReducer(seat, { type: 'start' }).step, 'line1');
    const line2 = at('line2');
    assert.equal(labReducer(line2, { type: 'start' }), line2);
  });

  test('orderMine: share table → a fresh slip at line 1 with a new order id', () => {
    const share = at('shareTable', { friend: { ...ORDER }, order: 2 });
    const next = labReducer(share, { type: 'orderMine' });
    assert.equal(next.step, 'line1');
    assert.equal(next.friend, null);
    assert.deepEqual(next.answers, {});
    assert.equal(next.order, 3);
    assert.equal(labReducer(at('seat'), { type: 'orderMine' }).step, 'seat');
  });

  test('select keeps a valid pick in the draft and clears its error; an unknown value changes nothing', () => {
    const s = at('line1', { error: 'cut' });
    const next = labReducer(s, { type: 'select', field: 'cut', value: 'collar' });
    assert.equal(next.draft.cut, 'collar');
    assert.equal(next.error, null);
    assert.equal(labReducer(s, { type: 'select', field: 'cut', value: 'ribs' }), s);
  });

  test('write with nothing picked shows "Pick one first" and stays', () => {
    const next = labReducer(at('line2', { answers: { cut: 'belly' } }), write({ cut: 'belly' }));
    assert.equal(next.step, 'line2');
    assert.equal(next.error, 'red');
  });

  test('write moves to the next line and records what was written', () => {
    const next = labReducer(at('line1'), write({ cut: 'collar' }));
    assert.equal(next.step, 'line2');
    assert.deepEqual(next.answers, { cut: 'collar' });
    assert.equal(next.justWritten, 'cut');
  });

  test('the line-5 write goes to the pass, not straight to the read-back', () => {
    const { glaze, ...four } = ORDER;
    const next = labReducer(at('line5', { answers: four }), write(ORDER));
    assert.equal(next.step, 'pass');
    assert.equal(next.answers.glaze, glaze);
  });

  test('the line-5 write with an earlier line missing goes to that line', () => {
    const next = labReducer(at('line5', { answers: { cut: 'belly' } }), write({ cut: 'belly', glaze: 'none' }));
    assert.equal(next.step, 'line2');
  });

  test('a write while editing returns where the edit came from, never through the pass', () => {
    for (const returnTo of ['readback', 'bill']) {
      const s = done('line5', { editing: { field: 'glaze', returnTo } });
      const next = labReducer(s, write({ ...ORDER, glaze: 'charred' }));
      assert.equal(next.step, returnTo);
      assert.equal(next.editing, null);
      assert.equal(next.answers.glaze, 'charred');
    }
    const fromLine = at('line1', { answers: { cut: 'belly', red: 'nanru' }, editing: { field: 'cut', returnTo: 'line3' } });
    assert.equal(labReducer(fromLine, write({ cut: 'collar', red: 'nanru' })).step, 'line3');
  });

  test('previous walks back a line; line 1 goes to the seat; elsewhere it does nothing', () => {
    assert.equal(labReducer(at('line3'), { type: 'previous' }).step, 'line2');
    assert.equal(labReducer(at('line1'), { type: 'previous' }).step, 'seat');
    const readback = done('readback');
    assert.equal(labReducer(readback, { type: 'previous' }), readback);
    const pass = done('pass');
    assert.equal(labReducer(pass, { type: 'previous' }), pass);
  });

  test("Don't change returns where the edit came from and drops the abandoned pick", () => {
    const s = done('line1', { draft: { ...ORDER, cut: 'tenderloin' }, editing: { field: 'cut', returnTo: 'bill' } });
    const next = labReducer(s, { type: 'previous' });
    assert.equal(next.step, 'bill');
    assert.equal(next.editing, null);
    assert.equal(next.draft.cut, 'belly');
    assert.equal(selectionFor(labReducer(next, { type: 'editLine', field: 'cut' }), 'cut'), 'belly');
  });

  test('editLine opens one line from the read-back, the bill or a line, never from the pass, serve or seat', () => {
    const fromBill = labReducer(done('bill'), { type: 'editLine', field: 'red' });
    assert.equal(fromBill.step, 'line2');
    assert.deepEqual(fromBill.editing, { field: 'red', returnTo: 'bill' });
    const fromLine = labReducer(at('line3', { answers: { cut: 'belly', red: 'nanru' } }), { type: 'editLine', field: 'cut' });
    assert.deepEqual(fromLine.editing, { field: 'cut', returnTo: 'line3' });
    for (const step of ['pass', 'serve']) {
      const s = done(step);
      assert.equal(labReducer(s, { type: 'editLine', field: 'cut' }), s);
    }
    const seat = at('seat');
    assert.equal(labReducer(seat, { type: 'editLine', field: 'cut' }), seat);
  });

  test('editLine on the open line does nothing; on the return line it closes the edit', () => {
    const open = at('line1', { answers: { cut: 'belly', red: 'nanru' }, editing: { field: 'cut', returnTo: 'line3' } });
    assert.equal(labReducer(open, { type: 'editLine', field: 'cut' }), open);
    const closed = labReducer(open, { type: 'editLine', field: 'marinate' });
    assert.equal(closed.step, 'line3');
    assert.equal(closed.editing, null);
  });

  test('switching rows while an edit is open drops the first pick', () => {
    const s = done('line1', { draft: { ...ORDER, cut: 'collar' }, editing: { field: 'cut', returnTo: 'readback' } });
    const next = labReducer(s, { type: 'editLine', field: 'red' });
    assert.equal(next.step, 'line2');
    assert.deepEqual(next.editing, { field: 'red', returnTo: 'readback' });
    assert.equal(next.draft.cut, 'belly');
  });

  test('sendOut: the pass → the read-back, only from the pass and only with all five lines', () => {
    assert.equal(labReducer(done('pass'), { type: 'sendOut' }).step, 'readback');
    const line5 = done('line5');
    assert.equal(labReducer(line5, { type: 'sendOut' }), line5);
    const partial = at('pass', { answers: { cut: 'belly' } });
    assert.equal(labReducer(partial, { type: 'sendOut' }), partial);
  });

  test('confirm and check: read-back → serve → bill', () => {
    assert.equal(labReducer(done('readback'), { type: 'confirm' }).step, 'serve');
    assert.equal(labReducer(done('serve'), { type: 'check' }).step, 'bill');
    const pass = done('pass');
    assert.equal(labReducer(pass, { type: 'confirm' }), pass);
  });

  test('restart: a fresh slip with no answers and a new order id', () => {
    const next = labReducer(done('bill', { order: 4 }), { type: 'restart', to: 'line1' });
    assert.equal(next.step, 'line1');
    assert.deepEqual(next.answers, {});
    assert.deepEqual(next.draft, {});
    assert.equal(next.order, 5);
  });

  test('dismissNotice clears the notice once', () => {
    const s = at('seat', { notice: 'badLink' });
    const next = labReducer(s, { type: 'dismissNotice' });
    assert.equal(next.notice, null);
    assert.equal(labReducer(next, { type: 'dismissNotice' }), next);
  });
});

describe('load rules (initialFromUrl, ownFor)', () => {
  test('empty → door; invalid → seat with the notice; partial → the first missing line', () => {
    assert.equal(initialFromUrl(parse(''), false).step, 'door');
    const bad = initialFromUrl(parse('?v=1&cut=ribs'), true);
    assert.equal(bad.step, 'seat');
    assert.equal(bad.notice, 'badLink');
    assert.deepEqual(bad.answers, {});
    const partial = initialFromUrl(parse('?v=1&cut=belly&red=nanru'), true);
    assert.equal(partial.step, 'line3');
    assert.deepEqual(partial.answers, { cut: 'belly', red: 'nanru' });
  });

  test("complete + own → read-back or bill by view; complete + not own → the friend's share table", () => {
    const q = serialize(ORDER);
    assert.equal(initialFromUrl(parse(`?${serialize(ORDER, 'readback')}`), true).step, 'readback');
    assert.equal(initialFromUrl(parse(`?${serialize(ORDER, 'bill')}`), true).step, 'bill');
    assert.equal(initialFromUrl(parse(`?${q}`), true).step, 'bill');
    const share = initialFromUrl(parse(`?${serialize(ORDER, 'bill')}`), false);
    assert.equal(share.step, 'shareTable');
    assert.deepEqual(share.friend, ORDER);
    assert.deepEqual(share.answers, {});
  });

  test('old share links keep working (same keys and values, v=1)', () => {
    const s = initialFromUrl(parse('?v=1&cut=collar&red=nanru&marinate=overnight&method=oven-roast&glaze=charred'), false);
    assert.equal(s.step, 'shareTable');
  });

  test('the order id of the loaded entry is kept', () => {
    assert.equal(initialFromUrl(parse('?v=1&cut=belly'), true, 3).order, 3);
    assert.equal(initialFromUrl(parse(''), true).order, 0);
  });

  test("ownFor: the entry's own record wins; without one the session flag needs a view", () => {
    assert.equal(ownFor(snap('shareTable', { own: false }), true, 'bill'), false);
    assert.equal(ownFor(snap('bill'), false, null), true);
    assert.equal(ownFor(null, true, 'bill'), true);
    assert.equal(ownFor(null, true, 'readback'), true);
    // A share link (no view) in a tab that has played.
    assert.equal(ownFor(null, true, null), false);
    assert.equal(ownFor(null, false, 'bill'), false);
  });
});

describe('history entries (snapshotOf, readSnapshot)', () => {
  test('snapshotOf records the step, edit, ownership, order and where it was pushed from', () => {
    assert.deepEqual(snapshotOf(done('pass', { order: 2 }), 'line5'), { lab: 1, step: 'pass', editing: null, own: true, order: 2, from: 'line5' });
    assert.equal(snapshotOf(at('shareTable')).own, false);
    assert.equal(snapshotOf(at('line1')).from, null);
  });

  test('readSnapshot accepts the pass and reads entries from before the kitchen change (order 0, from null)', () => {
    assert.deepEqual(readSnapshot({ lab: 1, step: 'bill', editing: null, own: true }), snap('bill'));
    assert.equal(readSnapshot({ lab: 1, step: 'pass', own: true }).step, 'pass');
  });

  test('readSnapshot rejects what is not ours and cleans what it cannot read', () => {
    assert.equal(readSnapshot(null), null);
    assert.equal(readSnapshot('bill'), null);
    assert.equal(readSnapshot({ lab: 2, step: 'bill' }), null);
    assert.equal(readSnapshot({ lab: 1, step: 'question' }), null);
    const messy = readSnapshot({ lab: 1, step: 'line2', own: 1, order: -1, from: 'kitchen', editing: { field: 'red', returnTo: 'serve' } });
    assert.deepEqual(messy, snap('line2'));
    assert.deepEqual(readSnapshot({ lab: 1, step: 'line2', own: true, editing: { field: 'red', returnTo: 'bill' } }).editing, {
      field: 'red',
      returnTo: 'bill',
    });
  });
});

describe('Back / Forward (restoreFromHistory)', () => {
  const url = (answers, view) => parse(`?${serialize(answers, view)}`);

  test('the pass and serve are beats: both reopen as the read-back', () => {
    for (const step of ['pass', 'serve']) {
      assert.equal(restoreFromHistory(snap(step), url(ORDER, 'readback'), true).step, 'readback');
    }
  });

  test('a line whose earlier lines are missing from the URL falls back to the first missing one', () => {
    assert.equal(restoreFromHistory(snap('line4'), url({ cut: 'belly' }), true).step, 'line2');
    assert.equal(restoreFromHistory(snap('line2'), url({ cut: 'belly' }), true).step, 'line2');
  });

  test('a line entry with all five lines in the URL is never clamped (a gap link)', () => {
    for (const step of ['line2', 'line3', 'line4', 'line5']) assert.equal(restoreFromHistory(snap(step), url(ORDER), true).step, step);
  });

  test('a read-back or bill entry without all five lines falls back to the first missing line', () => {
    assert.equal(restoreFromHistory(snap('bill'), url({ cut: 'belly' }), true).step, 'line2');
  });

  test("the share table restores the friend's order", () => {
    const s = restoreFromHistory(snap('shareTable', { own: false }), url(ORDER), false);
    assert.equal(s.step, 'shareTable');
    assert.deepEqual(s.friend, ORDER);
  });

  test('an open edit from the bill is restored with its return step', () => {
    const s = restoreFromHistory(snap('line2', { editing: { field: 'red', returnTo: 'bill' } }), url(ORDER, 'bill'), true);
    assert.equal(s.step, 'line2');
    assert.deepEqual(s.editing, { field: 'red', returnTo: 'bill' });
  });

  test('remembered picks come back only within the same order', () => {
    const current = { draft: { ...ORDER }, order: 1 };
    const same = restoreFromHistory(snap('line1', { order: 1 }), parse(''), true, current);
    assert.equal(selectionFor(same, 'cut'), 'belly');
    const fresh = restoreFromHistory(snap('line1', { order: 2 }), parse(''), true, current);
    assert.equal(selectionFor(fresh, 'cut'), undefined);
    assert.equal(fresh.order, 2);
  });

  test('the URL wins over a remembered pick for every written line', () => {
    const s = restoreFromHistory(snap('bill'), url(ORDER, 'bill'), true, { draft: { ...ORDER, cut: 'collar' }, order: 0 });
    assert.equal(s.draft.cut, 'belly');
  });

  test('without a snapshot the load rules apply, with no notice', () => {
    const s = restoreFromHistory(null, parse('?v=1&cut=ribs'), true);
    assert.equal(s.step, 'seat');
    assert.equal(s.notice, null);
  });
});

describe('a walk back that meets a rewritten entry (settleBack)', () => {
  const line2 = (answers, extra = {}) => at('line2', { answers, draft: { ...answers }, ...extra });

  test('a later line of the same order: walk on, but never past the first entry or BACK_HOPS', () => {
    const want = line2({ cut: 'collar' });
    const later = at('line3', { answers: { cut: 'belly', red: 'nanru' } });
    assert.deepEqual(settleBack(want, later, 0, true), { again: true });
    assert.equal(settleBack(want, later, 0, false).again, false);
    assert.equal(settleBack(want, later, 0, false).state, want);
    assert.equal(settleBack(want, later, 3, true).again, false);
  });

  test('another step than the one meant (the seat where line 1 was): show what was meant and rewrite', () => {
    const want = at('line1', { draft: { cut: 'belly' } });
    const landing = settleBack(want, at('seat'), 0, false);
    assert.equal(landing.state, want);
    assert.equal(landing.rewrite, true);
  });

  test('the line meant with an older answer before it: keep the fix and rewrite the entry', () => {
    const landing = settleBack(line2({ cut: 'collar', red: 'nanru' }), line2({ cut: 'belly' }), 1, true);
    assert.equal(landing.rewrite, true);
    assert.equal(landing.state.step, 'line2');
    assert.deepEqual(landing.state.answers, { cut: 'collar' });
    assert.equal(landing.state.draft.cut, 'collar');
  });

  test('nothing to fix, a table step, or an entry of another order: what the entry holds', () => {
    const same = line2({ cut: 'belly' });
    assert.deepEqual(settleBack(line2({ cut: 'belly', red: 'nanru' }), same, 0, true), { again: false, state: same, rewrite: false });
    const bill = done('bill');
    assert.deepEqual(settleBack(done('bill'), bill, 0, true), { again: false, state: bill, rewrite: false });
    const other = at('line3', { order: 2 });
    assert.deepEqual(settleBack(line2({}), other, 0, true), { again: false, state: other, rewrite: false });
  });
});

describe('the address bar (queryFor)', () => {
  test('the pass, read-back and serve carry view=readback; the bill view=bill', () => {
    for (const step of ['pass', 'readback', 'serve']) assert.equal(queryFor(done(step)), serialize(ORDER, 'readback'));
    assert.equal(queryFor(done('bill')), serialize(ORDER, 'bill'));
  });
  test('a line opened from the bill keeps the bill view; lines show only the written answers', () => {
    assert.equal(queryFor(done('line2', { editing: { field: 'red', returnTo: 'bill' } })), serialize(ORDER, 'bill'));
    assert.equal(queryFor(at('line3', { answers: { cut: 'belly', red: 'nanru' } })), serialize({ cut: 'belly', red: 'nanru' }));
    assert.equal(queryFor(at('line1')), '');
  });
  test("the share table shows the friend's answers without a view", () => {
    assert.equal(queryFor(at('shareTable', { friend: { ...ORDER } })), serialize(ORDER));
  });
});

describe('historyModeFor (kitchen spec A.4 / A.5)', () => {
  const mode = (state, action, current = null) => historyModeFor(action, state, labReducer(state, action), current);

  test('an action that changes nothing never touches history', () => {
    assert.equal(mode(done('serve'), { type: 'confirm' }), null);
  });

  test('write: push; a failed write: nothing; the write closing an edit pushed from read-back / bill: replace', () => {
    assert.equal(mode(at('line1'), write({ cut: 'belly' })), 'push');
    assert.equal(mode(at('line1'), write({})), null);
    assert.equal(mode(done('line2', { editing: { field: 'red', returnTo: 'bill' } }), write({ ...ORDER, red: 'soy' })), 'replace');
    assert.equal(mode(done('line2', { editing: { field: 'red', returnTo: 'readback' } }), write({ ...ORDER, red: 'soy' })), 'replace');
    const lineEdit = at('line1', { answers: { cut: 'belly', red: 'nanru' }, editing: { field: 'cut', returnTo: 'line3' } });
    assert.equal(mode(lineEdit, write({ cut: 'collar', red: 'nanru' })), 'push');
  });

  test('the line-5 write pushes the entry the pass then turns into the read-back', () => {
    const { glaze, ...four } = ORDER;
    assert.equal(mode(at('line5', { answers: four }), write(ORDER)), 'push');
    assert.equal(mode(done('pass'), { type: 'sendOut' }), 'replace');
  });

  test('previous: back when the entry before is that line, else replace', () => {
    const s = at('line3', { answers: { cut: 'belly', red: 'nanru' } });
    assert.equal(mode(s, { type: 'previous' }, snap('line3', { from: 'line2' })), 'back');
    assert.equal(mode(s, { type: 'previous' }, snap('line3', { from: null })), 'replace');
    assert.equal(mode(s, { type: 'previous' }, snap('line4', { from: 'line3' })), 'replace');
    assert.equal(mode(s, { type: 'previous' }, null), 'replace');
    assert.equal(mode(at('line1'), { type: 'previous' }, snap('line1', { from: 'seat' })), 'replace');
    // the same line again (a fix written from the rail slip / strip pushed it): walk back too
    assert.equal(mode(s, { type: 'previous' }, snap('line3', { from: 'line3' })), 'back');
  });

  test("Don't change: back out of a pushed edit; nothing for an edit opened from the rail slip / strip", () => {
    const fromBill = done('line1', { editing: { field: 'cut', returnTo: 'bill' } });
    assert.equal(mode(fromBill, { type: 'previous' }, snap('line1', { editing: { field: 'cut', returnTo: 'bill' } })), 'back');
    assert.equal(mode(fromBill, { type: 'previous' }, snap('bill')), 'replace');
    const fromLine = at('line1', { answers: { cut: 'belly', red: 'nanru' }, editing: { field: 'cut', returnTo: 'line3' } });
    assert.equal(mode(fromLine, { type: 'previous' }, snap('line3')), null);
  });

  test('editLine: push from the read-back / bill; replace while an edit is open; nothing line → line', () => {
    assert.equal(mode(done('bill'), { type: 'editLine', field: 'cut' }), 'push');
    assert.equal(mode(done('readback'), { type: 'editLine', field: 'cut' }), 'push');
    assert.equal(mode(done('line1', { editing: { field: 'cut', returnTo: 'bill' } }), { type: 'editLine', field: 'red' }), 'replace');
    assert.equal(mode(at('line3', { answers: { cut: 'belly', red: 'nanru' } }), { type: 'editLine', field: 'cut' }), null);
  });

  test('confirm pushes, check replaces (Back from serve or the bill is the read-back)', () => {
    assert.equal(mode(done('readback'), { type: 'confirm' }), 'push');
    assert.equal(mode(done('serve'), { type: 'check' }), 'replace');
  });

  test('enter and start replace; restart and orderMine push; select and dismissNotice never touch history', () => {
    assert.equal(mode(at('door'), { type: 'enter' }), 'replace');
    assert.equal(mode(at('seat'), { type: 'start' }), 'replace');
    assert.equal(mode(done('bill'), { type: 'restart', to: 'line1' }), 'push');
    assert.equal(mode(at('shareTable', { friend: { ...ORDER } }), { type: 'orderMine' }), 'push');
    assert.equal(mode(at('line1'), { type: 'select', field: 'cut', value: 'belly' }), null);
    assert.equal(mode(at('seat', { notice: 'badLink' }), { type: 'dismissNotice' }), null);
  });
});

describe('input blocks and skip windows', () => {
  test('blocks per step, never above 450 ms', () => {
    const expected = { door: 0, seat: 200, shareTable: 200, line1: 200, line5: 200, pass: 450, readback: 200, serve: 350, bill: 350 };
    for (const [step, ms] of Object.entries(expected)) assert.equal(blockMsFor(step, false), ms, step);
    for (const step of ALL_STEPS) assert.ok(blockMsFor(step, false) <= LAB_MOTION.blockMax);
  });
  test('reduced motion still blocks 150 ms on every step but the door', () => {
    for (const step of ALL_STEPS) assert.equal(blockMsFor(step, true), step === 'door' ? 0 : 150, step);
  });
  test('a skip still counts in the last moment of the pass', () => {
    assert.equal(skipWindowFor('pass'), LAB_MOTION.passTotal + 100);
    assert.equal(skipWindowFor('pass'), 1750);
    assert.equal(skipWindowFor('readback'), 1600);
  });
  test('the pass beat lasts 1650 ms, 200 ms under reduced motion', () => {
    assert.equal(LAB_MOTION.passTotal, 1650);
    assert.equal(LAB_MOTION.passReduced, 200);
  });
});

describe('RichText', () => {
  test('a lang run gets its lang; a spoken run is aria-hidden with visually hidden words', () => {
    const html = renderToStaticMarkup(
      createElement(RichText, { text: [{ text: '×', sr: 'The cross mark' }, ' is a cross. ', { text: '例牌', lang: 'zh-HK' }] }),
    );
    assert.match(html, /<span aria-hidden="true">×<\/span><span class="sr-only">The cross mark<\/span>/);
    assert.match(html, /<span lang="zh-HK">例牌<\/span>/);
  });
});

/**
 * A small session history driven the way RecipeLab drives the real one: act() applies the
 * reducer, asks historyModeFor (with the current entry's snapshot), and pushes / replaces /
 * goes back; back() and forward() restore an entry like onPopState; reload() loads like the
 * island's first effect. Only pure lab-state functions are exercised.
 */
function session(search = '', flag = false) {
  let own = flag;
  const entries = [{ snapshot: null, search }];
  let index = 0;
  let state;
  /** RecipeLab's backIntent: what a walk back (Previous line / Don't change) meant to show. */
  let intent = null;
  const current = () => entries[index].snapshot;
  const write = (mode, next) => {
    const cur = current();
    const snapshot = snapshotOf(next, mode === 'push' ? (cur?.step ?? null) : (cur?.from ?? null));
    const q = queryFor(next);
    const entry = { snapshot, search: q ? `?${q}` : '' };
    if (mode === 'push') {
      entries.splice(index + 1);
      entries.push(entry);
      index += 1;
    } else entries[index] = entry;
  };
  const pop = () => {
    const { snapshot, search: s } = entries[index];
    const parsed = parse(s);
    const restored = restoreFromHistory(snapshot, parsed, ownFor(snapshot, own, parsed.view), { draft: state.draft, order: state.order });
    const meant = intent;
    intent = null;
    if (!meant) {
      state = restored;
      return;
    }
    // onPopState after a walk back: settleBack decides (walk on, or show and maybe rewrite).
    const landing = settleBack(meant.want, restored, meant.hops, snapshot?.from != null);
    if (landing.again) {
      intent = { ...meant, hops: meant.hops + 1 };
      index -= 1;
      pop();
      return;
    }
    state = landing.state;
    if (landing.rewrite) write('replace', state);
  };
  const api = {
    get state() {
      return state;
    },
    get search() {
      return entries[index].search;
    },
    get length() {
      return entries.length;
    },
    get entry() {
      return entries[index].snapshot;
    },
    load() {
      const snapshot = current();
      const parsed = parse(entries[index].search);
      state = initialFromUrl(parsed, ownFor(snapshot, own, parsed.view), snapshot?.order ?? 0);
      write('replace', state);
      return api;
    },
    act(action) {
      const next = labReducer(state, action);
      if (next === state) return api;
      const mode = historyModeFor(action, state, next, current());
      intent = null;
      if (mode === 'back') {
        intent = { want: next, hops: 0 };
        return api.back();
      }
      if (action.type === 'write' && !next.error) own = true;
      state = next;
      if (mode) write(mode, next);
      return api;
    },
    pick(field, value) {
      return api.act({ type: 'select', field, value });
    },
    writeLine(field, value) {
      api.pick(field, value);
      return api.act({ type: 'write', answers: { ...state.answers, [field]: value } });
    },
    back() {
      index -= 1;
      pop();
      return api;
    },
    forward() {
      index += 1;
      pop();
      return api;
    },
    reload() {
      return api.load();
    },
    /** sessionStorage blocked or cleared: the session flag reads false. */
    forgetFlag() {
      own = false;
      return api;
    },
  };
  return api.load();
}

function playToBill(s) {
  s.act({ type: 'enter' }).act({ type: 'start' });
  for (const [field, value] of Object.entries(ORDER)) s.writeLine(field, value);
  assert.equal(s.state.step, 'pass');
  return s.act({ type: 'sendOut' }).act({ type: 'confirm' }).act({ type: 'check' });
}

describe('a whole game through history (kitchen spec A.5)', () => {
  test('door → seat → five lines → pass → read-back → serve → bill, one entry per line, read-back and bill', () => {
    const s = playToBill(session());
    assert.equal(s.state.step, 'bill');
    assert.equal(s.search, `?${serialize(ORDER, 'bill')}`);
    // line1 (from start) + one per written line (line2 … line5, the pass/read-back) + serve/bill
    assert.equal(s.length, 7);
  });

  test('Back: bill → read-back → line 5 → line 4 …; the read-back never opens twice', () => {
    const s = playToBill(session());
    assert.equal(s.back().state.step, 'readback');
    assert.equal(s.back().state.step, 'line5');
    assert.equal(s.state.answers.glaze, undefined);
    assert.equal(selectionFor(s.state, 'glaze'), 'glossy');
    assert.equal(s.back().state.step, 'line4');
    assert.equal(s.forward().forward().state.step, 'readback');
  });

  test('Back during the pass lands on line 5; a reload during the pass opens the read-back', () => {
    const s = session().act({ type: 'enter' }).act({ type: 'start' });
    for (const [field, value] of Object.entries(ORDER)) s.writeLine(field, value);
    assert.equal(s.state.step, 'pass');
    assert.equal(s.back().state.step, 'line5');
    const r = session().act({ type: 'enter' }).act({ type: 'start' });
    for (const [field, value] of Object.entries(ORDER)) r.writeLine(field, value);
    assert.equal(r.reload().state.step, 'readback');
  });

  test('Previous line walks history, so browser Back and reload never jump ahead', () => {
    const s = session().act({ type: 'enter' }).act({ type: 'start' });
    s.writeLine('cut', 'belly').writeLine('red', 'nanru').writeLine('marinate', 'overnight');
    assert.equal(s.state.step, 'line4');
    s.act({ type: 'previous' });
    assert.equal(s.state.step, 'line3');
    assert.equal(selectionFor(s.state, 'marinate'), 'overnight');
    s.act({ type: 'previous' });
    assert.equal(s.state.step, 'line2');
    assert.equal(s.search, `?${serialize({ cut: 'belly' })}`);
    assert.equal(s.reload().state.step, 'line2');
    s.act({ type: 'previous' }).act({ type: 'previous' });
    assert.equal(s.state.step, 'seat');
  });

  test('Back → Previous line → Forward → Previous line lands on line 1, not the seat', () => {
    const s = session().act({ type: 'enter' }).act({ type: 'start' }).writeLine('cut', 'belly');
    assert.equal(s.state.step, 'line2');
    assert.equal(s.back().state.step, 'line1');
    s.act({ type: 'previous' });
    assert.equal(s.state.step, 'seat');
    assert.equal(s.forward().state.step, 'line2');
    s.act({ type: 'previous' });
    assert.equal(s.state.step, 'line1');
    assert.equal(s.entry.step, 'line1');
    assert.equal(selectionFor(s.state, 'cut'), 'belly');
    assert.equal(s.forward().state.step, 'line2');
  });

  test('a fix from the rail slip, then Previous line, then Back: line 1 with the fix, never line 3', () => {
    const s = session().act({ type: 'enter' }).act({ type: 'start' });
    s.writeLine('cut', 'belly').writeLine('red', 'nanru');
    assert.equal(s.state.step, 'line3');
    s.act({ type: 'editLine', field: 'cut' }).pick('cut', 'collar').act(write({ cut: 'collar', red: 'nanru' }));
    assert.equal(s.state.step, 'line3');
    assert.equal(s.state.answers.cut, 'collar');
    s.act({ type: 'previous' });
    assert.equal(s.state.step, 'line2');
    assert.equal(s.state.answers.cut, 'collar');
    assert.equal(selectionFor(s.state, 'red'), 'nanru');
    assert.equal(s.search, `?${serialize({ cut: 'collar' })}`);
    assert.equal(s.back().state.step, 'line1');
    assert.equal(selectionFor(s.state, 'cut'), 'collar');
    assert.equal(s.forward().state.step, 'line2');
    assert.equal(s.state.answers.cut, 'collar');
    assert.equal(s.reload().state.step, 'line2');
  });

  test('a link with a missing middle line: Back from line 4 is line 3, Forward line 4', () => {
    const { red, ...gap } = ORDER;
    const s = session(`?${serialize(gap)}`);
    assert.equal(s.state.step, 'line2');
    s.writeLine('red', 'hongqu').writeLine('marinate', 'overnight');
    assert.equal(s.state.step, 'line4');
    assert.equal(s.back().state.step, 'line3');
    assert.equal(s.forward().state.step, 'line4');
    s.act({ type: 'previous' });
    assert.equal(s.state.step, 'line3');
    // The load rule is unchanged (A.5, K): a complete link of this session reloads as the bill.
    assert.equal(s.reload().state.step, 'bill');
  });

  test("Back from a line opened from the bill returns to the bill; so does Don't change", () => {
    const s = playToBill(session());
    const bills = s.length;
    s.act({ type: 'editLine', field: 'cut' });
    assert.equal(s.state.step, 'line1');
    assert.equal(s.length, bills + 1);
    assert.equal(s.back().state.step, 'bill');
    s.act({ type: 'editLine', field: 'cut' }).pick('cut', 'tenderloin').act({ type: 'previous' });
    assert.equal(s.state.step, 'bill');
    assert.equal(s.state.answers.cut, 'belly');
    assert.equal(selectionFor(s.state, 'cut'), 'belly');
  });

  test('a changed line recomputes the bill; Back from it is the bill before the change (an undo)', () => {
    const s = playToBill(session());
    s.act({ type: 'editLine', field: 'cut' }).writeLine('cut', 'collar');
    assert.equal(s.state.step, 'bill');
    assert.equal(s.state.answers.cut, 'collar');
    assert.equal(s.back().state.step, 'bill');
    assert.equal(s.state.answers.cut, 'belly');
  });

  test('a fresh slip never comes back pre-ticked after Back then Forward', () => {
    const s = playToBill(session());
    s.act({ type: 'restart', to: 'line1' });
    assert.equal(s.state.step, 'line1');
    s.back();
    assert.equal(s.state.step, 'bill');
    s.forward();
    assert.equal(s.state.step, 'line1');
    assert.equal(selectionFor(s.state, 'cut'), undefined);
  });

  test("reloading the friend's share table after starting your own order keeps it the friend's", () => {
    const s = session(`?${serialize(ORDER)}`);
    assert.equal(s.state.step, 'shareTable');
    s.act({ type: 'orderMine' }).writeLine('cut', 'collar');
    s.back().back();
    assert.equal(s.state.step, 'shareTable');
    assert.equal(s.reload().state.step, 'shareTable');
    assert.deepEqual(s.state.friend, ORDER);
  });

  test('a share link in a tab that has played opens the share table', () => {
    const share = session(`?${serialize(ORDER)}`, true).load();
    assert.equal(share.state.step, 'shareTable');
    assert.deepEqual(share.state.friend, ORDER);
    assert.equal(share.entry.own, false);
    assert.equal(session(`?${serialize(ORDER, 'bill')}`, true).load().state.step, 'bill');
  });

  test('your own read-back and bill reload as yours, also with storage blocked', () => {
    const s = playToBill(session()).forgetFlag();
    assert.equal(s.reload().state.step, 'bill');
    s.back();
    assert.equal(s.reload().state.step, 'readback');
  });
});
