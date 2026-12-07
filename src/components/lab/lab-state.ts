/**
 * Recipe Lab · Table 13 (/lab/): the game's state machine, URL / history rules and the
 * small render helpers every component shares. The props contracts that use these types are
 * in contracts.md. Kitchen spec: A.4, A.5.
 *
 * Steps (design doc 互动游戏脚本; kitchen spec A.1): order at the table, cook in the back kitchen
 * (後廚), send the plate out through the pass (出餐口), read back and pay at Table 13.
 *
 *   TABLE                       KITCHEN                                                  TABLE
 *   door ─enter─▶ seat ─start─▶ line1 ─write─▶ … line5 ─write─▶ pass ─sendOut─▶ readback ─confirm─▶ serve ─check─▶ bill
 *                                  ▲                            (a beat: RecipeLab sends it out by itself)
 *   shareTable ─orderMine──────────┘
 *   (complete link, not this session)
 *
 *   - previous: line n ▶ line n-1; line1 ▶ seat; while editing it cancels the edit (and drops
 *     the abandoned pick).
 *   - editLine(field): opens only that line (in the kitchen); the next write returns to the step
 *     the edit started from (a line, readback or bill) and the result is recomputed. An edit
 *     never passes through the pass again (kitchen spec 0.3).
 *   - restart(to): a fresh slip (Play again / New order), no answers, a new order id.
 *
 * History (kitchen spec A.5; historyModeFor below): every written line pushes; the line-5
 * write pushes the entry that `sendOut` then turns into the read-back (replace); `confirm`
 * pushes the entry that `check` turns into the bill (replace); an edit opened from the
 * read-back or the bill pushes, and closing it replaces (write) or goes back (Don't change);
 * Previous line walks history back when the entry before is that line (or the same line again,
 * after a fix from the rail slip / strip); settleBack then makes sure the line meant is shown,
 * even when an entry was rewritten since. popstate restores the entry's step;
 * the pass and serve are beats and reopen as the read-back.
 *
 * Load rules: empty ▶ door · partial ▶ first missing line · invalid ▶ fresh order at the seat
 * with one polite notice · complete + this session ▶ readback / bill (by `view`) ·
 * complete + not this session ▶ shareTable. "This session" = the entry's own snapshot when
 * there is one; without one, the sessionStorage marker counts only when the URL carries a
 * session `view` (ownFor), so a share link (no `view`) always opens the share table.
 *
 * Pure apart from the sessionStorage helpers (wrapped in try/catch) and the React
 * createElement helpers at the end. No JSX, no Astro imports, erasable TypeScript only: safe
 * in the island and in node tests (tests/lab-state.test.mjs).
 */
import { createElement, Fragment, type ReactNode } from 'react';
import {
  DEFAULT_GLAZE,
  LAB_FIELDS,
  isComplete,
  isLabValue,
  lineOf,
  type CompleteLabAnswers,
  type LabAnswers,
  type LabField,
  type LabValue,
} from './lab-data.ts';
import { serialize, type LabView, type ParsedLab } from './lab-url.ts';
import { EVIDENCE_LABELS, YUE, type Control, type Evidence, type Rich } from './lab-copy.ts';
import { showEvidence } from '../../lib/evidence.ts';

// ---------------------------------------------------------------------------
// Steps, phases and places
// ---------------------------------------------------------------------------

export const LINE_STEPS = ['line1', 'line2', 'line3', 'line4', 'line5'] as const;
export type LineStep = (typeof LINE_STEPS)[number];

export type LabStep = 'door' | 'seat' | 'shareTable' | LineStep | 'pass' | 'readback' | 'serve' | 'bill';

/**
 * Layout phase: what `data-phase` on `.lab` and `.lab-play` says. All five lines share the
 * "kitchen" phase (they happen at the workbench); the exact step is in `data-step`, the line
 * number in `data-line`. The pass beat has its own phase.
 */
export type LabPhase = 'door' | 'seat' | 'shareTable' | 'kitchen' | 'pass' | 'readback' | 'serve' | 'bill';

/** Where a step happens: `data-place` on `.lab`. The door counts as the table. */
export type LabPlace = 'table' | 'kitchen';

/** Where an edit returns to: the step it was opened from. */
export type ReturnStep = LineStep | 'readback' | 'bill';

/** Every step, in play order (shareTable after seat). */
export const ALL_STEPS: readonly LabStep[] = ['door', 'seat', 'shareTable', ...LINE_STEPS, 'pass', 'readback', 'serve', 'bill'];

export function isLineStep(step: LabStep): step is LineStep {
  return (LINE_STEPS as readonly string[]).includes(step);
}

/** line1 … line5 for cut … glaze. */
export function stepOfField(field: LabField): LineStep {
  return LINE_STEPS[lineOf(field) - 1];
}

/** cut … glaze for line1 … line5; null for every other step (the pass included). */
export function fieldOfStep(step: LabStep): LabField | null {
  return isLineStep(step) ? LAB_FIELDS[LINE_STEPS.indexOf(step)] : null;
}

export function phaseOf(step: LabStep): LabPhase {
  return isLineStep(step) ? 'kitchen' : step;
}

/** kitchen for line1–5 and the pass; table for everything else. */
export function placeOf(step: LabStep): LabPlace {
  return isLineStep(step) || step === 'pass' ? 'kitchen' : 'table';
}

/** 1–5 on a line step, else null. */
export function lineNumberOf(step: LabStep): number | null {
  return isLineStep(step) ? LINE_STEPS.indexOf(step) + 1 : null;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface Editing {
  /** The one line that is open for changing. */
  field: LabField;
  /** Where "Write it down" (or "Don't change", which cancels) goes back to. */
  returnTo: ReturnStep;
}

export interface LabState {
  step: LabStep;
  /** Written lines: exactly what the URL holds. */
  answers: LabAnswers;
  /**
   * Current selections that are not written yet, and the remembered value of lines the
   * player walked back from (so a question reopens with its last choice ticked).
   */
  draft: LabAnswers;
  /** Set while one line is open from read-back, the bill or the slip. */
  editing: Editing | null;
  /** shareTable only: the friend's order from the shared link. */
  friend: CompleteLabAnswers | null;
  /** The line showing "Pick one first" (揀咗先), or null. */
  error: LabField | null;
  /** The line the last action wrote (pen animation, the next legend's written note). */
  justWritten: LabField | null;
  /** A notice to show once ("That link had answers we couldn't read …"). */
  notice: 'badLink' | null;
  /**
   * Which slip this is: bumped by every fresh slip (restart, orderMine) and kept in each
   * history entry, so Back / Forward never carries one order's ticks into another.
   */
  order: number;
}

export const INITIAL_STATE: LabState = {
  step: 'door',
  answers: {},
  draft: {},
  editing: null,
  friend: null,
  error: null,
  justWritten: null,
  notice: null,
  order: 0,
};

/**
 * What a question shows as selected: the unwritten selection, else the written answer,
 * else (line 5 only) "no glaze", which is already a valid answer.
 */
export function selectionFor<F extends LabField>(state: LabState, field: F): LabValue<F> | undefined {
  const draft = state.draft[field] as LabValue<F> | undefined;
  if (draft !== undefined) return draft;
  const written = state.answers[field] as LabValue<F> | undefined;
  if (written !== undefined) return written;
  return (field === 'glaze' ? DEFAULT_GLAZE : undefined) as LabValue<F> | undefined;
}

/** The first line without an answer, as a step (line5 when only glaze is missing). */
export function firstMissingStep(answers: LabAnswers): LineStep {
  const missing = LAB_FIELDS.find((field) => answers[field] === undefined) ?? 'cut';
  return stepOfField(missing);
}

/** Where a successful write on `field` goes when no edit is open: the next line, or the pass. */
export function stepAfter(field: LabField, answers: LabAnswers): LabStep {
  const line = lineOf(field);
  if (line < LAB_FIELDS.length) return stepOfField(LAB_FIELDS[line]);
  return isComplete(answers) ? 'pass' : firstMissingStep(answers);
}

/** The step itself if an edit can return to it (a line, read-back or the bill), else null. */
function asReturnStep(step: LabStep): ReturnStep | null {
  return isLineStep(step) || step === 'readback' || step === 'bill' ? step : null;
}

/** True when an edit returns to the table (read-back or bill): that edit has its own history entry. */
function returnsToTable(editing: Editing | null): boolean {
  return editing !== null && !isLineStep(editing.returnTo);
}

/** The pass, read-back, serve and bill need all five lines. */
function needsComplete(step: LabStep): boolean {
  return step === 'pass' || step === 'readback' || step === 'serve' || step === 'bill';
}

/** The draft with `field` set back to its written answer (an abandoned edit). */
function revertDraft(state: LabState, field: LabField): LabAnswers {
  const draft: LabAnswers = { ...state.draft };
  const written = state.answers[field];
  if (written === undefined) delete draft[field];
  else (draft as Record<LabField, string>)[field] = written;
  return draft;
}

export type LabAction =
  /** door ▶ seat ("Come in and sit down", 入嚟坐) */
  | { type: 'enter' }
  /** seat ▶ line1 ("Start the order", 落單) */
  | { type: 'start' }
  /** shareTable ▶ a fresh slip at line1 ("Order for myself", 自己落單) */
  | { type: 'orderMine' }
  /** A card / pill / glaze level was picked (not written yet). */
  | { type: 'select'; field: LabField; value: string }
  /** "Write it down" (寫低): `answers` = parse(new URLSearchParams(new FormData(form))).answers */
  | { type: 'write'; answers: LabAnswers }
  /** "Previous line" (上一行), or "Don't change" while editing */
  | { type: 'previous' }
  /** A written row was pressed (slip, strip, read-back or bill): open only that line. */
  | { type: 'editLine'; field: LabField }
  /** pass ▶ read-back. Dispatched by RecipeLab when the pass beat ends or is skipped; no control sends it. */
  | { type: 'sendOut' }
  /** read-back ▶ serve ("That's right", 啱晒) */
  | { type: 'confirm' }
  /** serve ▶ bill ("Check, please!", 伙記，埋單！) */
  | { type: 'check' }
  /** A fresh slip: Play again (再玩一次) / New order (再落單). */
  | { type: 'restart'; to: 'seat' | 'line1' }
  | { type: 'dismissNotice' };

/** The state machine. Returns the same object when an action does not apply. */
export function labReducer(state: LabState, action: LabAction): LabState {
  switch (action.type) {
    case 'enter':
      return state.step === 'door' ? { ...state, step: 'seat', notice: null } : state;

    case 'start':
      return state.step === 'seat' ? { ...state, step: 'line1', error: null, justWritten: null, notice: null } : state;

    case 'orderMine':
      return state.step === 'shareTable' ? { ...INITIAL_STATE, step: 'line1', order: state.order + 1 } : state;

    case 'select': {
      if (!isLabValue(action.field, action.value)) return state;
      if (state.draft[action.field] === action.value && state.error !== action.field) return state;
      return {
        ...state,
        draft: { ...state.draft, [action.field]: action.value },
        error: state.error === action.field ? null : state.error,
      };
    }

    case 'write': {
      const field = fieldOfStep(state.step);
      if (!field) return state;
      const value = action.answers[field];
      if (!isLabValue(field, value)) return { ...state, error: field };
      const answers: LabAnswers = { ...state.answers, [field]: value };
      const draft: LabAnswers = { ...state.draft, [field]: value };
      // An edit returns where it came from (never through the pass again); otherwise the next
      // line, and after line 5 the pass.
      let step: LabStep = state.editing ? state.editing.returnTo : stepAfter(field, answers);
      if (needsComplete(step) && !isComplete(answers)) step = firstMissingStep(answers);
      return { ...state, step, answers, draft, editing: null, error: null, justWritten: field, notice: null };
    }

    case 'previous': {
      if (state.editing) {
        // "Don't change": back where the edit came from, and the pick made meanwhile is dropped.
        return {
          ...state,
          step: state.editing.returnTo,
          draft: revertDraft(state, state.editing.field),
          editing: null,
          error: null,
          justWritten: null,
        };
      }
      const line = lineNumberOf(state.step);
      if (line === null) return state;
      return { ...state, step: line === 1 ? 'seat' : LINE_STEPS[line - 2], error: null, justWritten: null };
    }

    case 'editLine': {
      const target = stepOfField(action.field);
      // Never from the pass, serve, the seat or the door.
      const from = state.editing?.returnTo ?? asReturnStep(state.step);
      if (!from) return state;
      // Pressing the row of the line that is already open: nothing to do.
      if (target === state.step) return state;
      // Switching rows while an edit is open abandons that edit's pick.
      const draft = state.editing ? revertDraft(state, state.editing.field) : state.draft;
      // Pressing the row of the step the edit would return to closes the edit.
      if (target === from) return { ...state, step: target, draft, editing: null, error: null, justWritten: null };
      return { ...state, step: target, draft, editing: { field: action.field, returnTo: from }, error: null, justWritten: null };
    }

    case 'sendOut':
      return state.step === 'pass' && isComplete(state.answers) ? { ...state, step: 'readback', justWritten: null } : state;

    case 'confirm':
      return state.step === 'readback' && isComplete(state.answers) ? { ...state, step: 'serve', justWritten: null } : state;

    case 'check':
      return state.step === 'serve' && isComplete(state.answers) ? { ...state, step: 'bill', justWritten: null } : state;

    case 'restart':
      return { ...INITIAL_STATE, step: action.to, order: state.order + 1 };

    case 'dismissNotice':
      return state.notice ? { ...state, notice: null } : state;
  }
}

// ---------------------------------------------------------------------------
// Loading and history
// ---------------------------------------------------------------------------

/**
 * State for a page load, from the parsed URL (lab-url.ts parse) and whether it is this
 * session's own order (ownFor). `order` is the loaded entry's order id (0 without one).
 */
export function initialFromUrl(parsed: ParsedLab, own: boolean, order = 0): LabState {
  const base: LabState = { ...INITIAL_STATE, order };
  switch (parsed.status) {
    case 'empty':
      return base;
    case 'invalid':
      // Doc: drop every answer, open a fresh order, say so politely once.
      return { ...base, step: 'seat', notice: 'badLink' };
    case 'partial':
      return { ...base, step: firstMissingStep(parsed.answers), answers: parsed.answers, draft: parsed.answers };
    case 'complete': {
      if (!isComplete(parsed.answers)) return base;
      if (!own) return { ...base, step: 'shareTable', friend: parsed.answers };
      return {
        ...base,
        step: parsed.view === 'readback' ? 'readback' : 'bill',
        answers: parsed.answers,
        draft: parsed.answers,
      };
    }
  }
}

/** What the island keeps in history.state for each entry it creates or replaces. */
export interface HistorySnapshot {
  lab: 1;
  step: LabStep;
  editing: Editing | null;
  /** True for entries of this session's own game (everything except the share table). */
  own: boolean;
  /** The order id of the slip on screen (LabState.order). Entries written before the kitchen change read 0. */
  order: number;
  /**
   * The step of the entry this one was pushed from (Previous line walks back to it when it is
   * the line before). A replace keeps the entry's `from`. null when unknown.
   */
  from: LabStep | null;
}

export function snapshotOf(state: LabState, from: LabStep | null = null): HistorySnapshot {
  return { lab: 1, step: state.step, editing: state.editing, own: state.step !== 'shareTable', order: state.order, from };
}

function isStep(value: unknown): value is LabStep {
  return typeof value === 'string' && (ALL_STEPS as readonly string[]).includes(value);
}

/** history.state, if it is one of ours (entries from before the kitchen change included). */
export function readSnapshot(value: unknown): HistorySnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as { lab?: unknown; step?: unknown; editing?: unknown; own?: unknown; order?: unknown; from?: unknown };
  if (v.lab !== 1 || !isStep(v.step)) return null;
  let editing: Editing | null = null;
  if (v.editing && typeof v.editing === 'object') {
    const e = v.editing as { field?: unknown; returnTo?: unknown };
    const returnTo = isStep(e.returnTo) ? asReturnStep(e.returnTo) : null;
    if ((LAB_FIELDS as readonly unknown[]).includes(e.field) && returnTo) editing = { field: e.field as LabField, returnTo };
  }
  const order = typeof v.order === 'number' && Number.isInteger(v.order) && v.order >= 0 ? v.order : 0;
  return { lab: 1, step: v.step, editing, own: Boolean(v.own), order, from: isStep(v.from) ? v.from : null };
}

/**
 * Is the order on screen this session's own? The entry's own record wins when there is one
 * (a share-table entry says own: false even after the player wrote a line in this tab). An
 * entry the game did not write is this session's only when the tab's marker is set AND the URL
 * carries a session `view`: the game's own URLs for a complete order always have one, and a
 * share link never does, so a friend's link opened in a tab that has played is still theirs.
 */
export function ownFor(snapshot: HistorySnapshot | null, flag: boolean, view: LabView | null): boolean {
  return snapshot ? snapshot.own : flag && view !== null;
}

/** What the island had on screen when a popstate arrives (restoreFromHistory's memory). */
export interface Remembered {
  draft: LabAnswers;
  order: number;
}

/**
 * State for a Back / Forward (popstate). The URL decides the answers; the snapshot decides
 * the step. The current draft is remembered (so a reopened question shows its tick) only when
 * the entry belongs to the same order: a fresh slip never comes back pre-ticked.
 */
export function restoreFromHistory(
  snapshot: HistorySnapshot | null,
  parsed: ParsedLab,
  own: boolean,
  current: Remembered = { draft: {}, order: 0 },
): LabState {
  if (!snapshot) return { ...initialFromUrl(parsed, own, current.order), notice: null };
  const order = snapshot.order;
  const answers = parsed.status === 'invalid' ? {} : parsed.answers;
  const memory = order === current.order ? current.draft : {};
  const draft: LabAnswers = { ...memory, ...answers };
  const base: LabState = { ...INITIAL_STATE, order };
  // The pass and serve are passing beats, never a resting place: they reopen as the read-back.
  const step: LabStep = snapshot.step === 'serve' || snapshot.step === 'pass' ? 'readback' : snapshot.step;

  if (step === 'shareTable') {
    return isComplete(answers) ? { ...base, step, friend: answers } : { ...initialFromUrl(parsed, own, order), notice: null };
  }
  if (needsComplete(step)) {
    return isComplete(answers) ? { ...base, step, answers, draft } : { ...base, step: firstMissingStep(answers), answers, draft };
  }
  if (isLineStep(step)) {
    const back = snapshot.editing?.returnTo;
    const editing = back && (isLineStep(back) || isComplete(answers)) ? snapshot.editing : null;
    // Never show a line whose earlier lines are missing from the URL. A complete URL has no gap
    // (a link with a missing middle line, once that line is written, keeps every later entry
    // complete), so nothing is clamped then.
    const missing = firstMissingStep(answers);
    const safe = !editing && !isComplete(answers) && LINE_STEPS.indexOf(missing) < LINE_STEPS.indexOf(step) ? missing : step;
    return { ...base, step: safe, answers, draft, editing: safe === step ? editing : null };
  }
  return { ...base, step, answers, draft };
}

/** How many more entries a walk back (Previous line) may step over to reach its line. */
export const BACK_HOPS = 3;

/** settleBack's answer: walk one more entry back, or show `state` (rewriting the entry if asked). */
export type BackLanding = { again: true } | { again: false; state: LabState; rewrite: boolean };

/**
 * The popstate that follows a walk back (historyModeFor 'back': Previous line, Don't change).
 * `want` is what the action meant (labReducer's result), `restored` the entry that came up
 * (restoreFromHistory), `hops` the extra entries already stepped over, and `canGoBack` whether
 * that entry was pushed from another of the game's entries (its snapshot has a `from`).
 * An entry can differ from what Previous line expects when it was rewritten after the entry on
 * screen was pushed: Previous line on line 1 turns line 1's entry into the seat,
 * and a fix written from the rail slip / strip pushes a second entry for the same line.
 *   - A later line of the same order (the line again, before its fix): walk on, at most BACK_HOPS
 *     more, and never past the game's first entry.
 *   - Another step than the one meant (a rewritten entry): show `want` and rewrite the entry.
 *   - The line meant, with older answers for the lines before it (a fix made from the slip since):
 *     keep the fix, and rewrite the entry so Back and reload stay on this line with it.
 *   - Otherwise (or an entry of another order, never rewritten): what the entry holds.
 */
export function settleBack(want: LabState, restored: LabState, hops: number, canGoBack: boolean): BackLanding {
  if (restored.order !== want.order) return { again: false, state: restored, rewrite: false };
  const wantLine = isLineStep(want.step) ? LINE_STEPS.indexOf(want.step) : -1;
  if (wantLine >= 0 && isLineStep(restored.step) && LINE_STEPS.indexOf(restored.step) > wantLine && hops < BACK_HOPS && canGoBack) {
    return { again: true };
  }
  if (restored.step !== want.step) return { again: false, state: want, rewrite: true };
  if (wantLine < 0) return { again: false, state: restored, rewrite: false };
  const fix: LabAnswers = {};
  for (const f of LAB_FIELDS.slice(0, wantLine)) {
    const value = want.answers[f];
    if (value !== undefined && value !== restored.answers[f]) (fix as Record<LabField, string>)[f] = value;
  }
  if (Object.keys(fix).length === 0) return { again: false, state: restored, rewrite: false };
  return {
    again: false,
    state: { ...restored, answers: { ...restored.answers, ...fix }, draft: { ...restored.draft, ...fix } },
    rewrite: true,
  };
}

/** The query string (no "?") the address bar shows for a state. */
export function queryFor(state: LabState): string {
  const anyAnswer = LAB_FIELDS.some((field) => state.answers[field] !== undefined);
  // A line opened from the read-back or the bill keeps that screen's view.
  if (state.editing && !isLineStep(state.editing.returnTo)) {
    return serialize(state.answers, state.editing.returnTo === 'bill' ? 'bill' : 'readback');
  }
  switch (state.step) {
    case 'shareTable':
      return state.friend ? serialize(state.friend) : '';
    case 'pass':
    case 'readback':
    case 'serve':
      return serialize(state.answers, 'readback');
    case 'bill':
      return serialize(state.answers, 'bill');
    default:
      return anyAnswer ? serialize(state.answers) : '';
  }
}

/** pathname + query for a state ("/lab/?v=1&cut=belly"). */
export function hrefFor(pathname: string, state: LabState): string {
  const query = queryFor(state);
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * How an action touches history: push a new entry, replace the current one, go `back` one
 * entry instead of applying the action (popstate then restores that entry), or nothing.
 */
export type HistoryMode = 'push' | 'replace' | 'back' | null;

/**
 * How `action` (which turned `prev` into `next`) touches history. `current` is the snapshot of
 * the entry on screen (readSnapshot(history.state)); it decides whether Previous line and
 * Don't change can walk back. Kitchen spec A.4 / A.5.
 */
export function historyModeFor(action: LabAction, prev: LabState, next: LabState, current: HistorySnapshot | null = null): HistoryMode {
  if (next === prev) return null;
  switch (action.type) {
    case 'write':
      // A failed write ("Pick one first") never touches history.
      if (next.error) return null;
      // Closing an edit opened from the read-back / bill rewrites that edit's own entry, so
      // Back from the recomputed bill is the bill before the change (an undo).
      return returnsToTable(prev.editing) ? 'replace' : 'push';

    case 'previous':
      if (prev.editing) {
        // An edit opened from the rail slip / strip never touched history.
        if (!returnsToTable(prev.editing)) return null;
        // "Don't change" on a pushed edit: Back to the read-back / bill it came from.
        return current?.editing ? 'back' : 'replace';
      }
      // Previous line: Back when the entry before is that line, or this same line again (a fix
      // written from the rail slip / strip pushed a second entry for it: popstate walks on to
      // the line meant, settleBack); else record the step on screen.
      return current !== null &&
        isLineStep(next.step) &&
        current.step === prev.step &&
        (current.from === next.step || current.from === prev.step)
        ? 'back'
        : 'replace';

    case 'editLine':
      // Lines opened from the rail slip / strip, and an edit closed by its own return row: no entry.
      if (!returnsToTable(next.editing)) return null;
      return prev.editing ? 'replace' : 'push';

    case 'sendOut':
      return 'replace';
    case 'confirm':
      return 'push';
    case 'check':
      return 'replace';
    case 'enter':
    case 'start':
      return 'replace';
    case 'restart':
    case 'orderMine':
      return 'push';
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// "This session's own game" (sessionStorage marker; no answers are stored)
// ---------------------------------------------------------------------------

/**
 * Key of the marker. The value is only "1": the intro promises the answers are kept only in
 * the link, so the marker says "this tab has written an order", never what it was.
 */
export const OWN_KEY = 'char-siu-atlas:lab:table-13';

export function readOwnFlag(): boolean {
  try {
    return window.sessionStorage.getItem(OWN_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeOwnFlag(): void {
  try {
    window.sessionStorage.setItem(OWN_KEY, '1');
  } catch {
    // Private mode or storage blocked: a reload of this tab then shows the share table. Fine.
  }
}

// ---------------------------------------------------------------------------
// Element ids and motion constants
// ---------------------------------------------------------------------------

/** Ids every question uses, so the island can link errors (aria-describedby) and focus. */
export function labIds(field: LabField) {
  return {
    /** The fieldset's <legend> (tabindex=-1, data-lab-focus). */
    legend: `lab-q-${field}`,
    /** The "Pick one first" message, referenced by aria-describedby on the inputs. */
    error: `lab-q-${field}-error`,
    /** The Why? (點解？) panel. */
    why: `lab-q-${field}-why`,
    /** Keyboard hints (glaze meter, brush). */
    hint: `lab-q-${field}-hint`,
  } as const;
}

/**
 * Motion in milliseconds (design doc 动效与减少动效; design spec (d); kitchen spec H.1). CSS uses
 * the matching custom properties in lab.css; these are for JS (timers between beats, skip
 * windows, input blocks).
 */
export const LAB_MOTION = {
  crossfade: 200,
  brushRepeat: 600,
  press: 400,
  drop: 350,
  reducedFade: 150,
  /** The whole pass beat; RecipeLab sends the plate out (sendOut) when it ends. */
  passTotal: 1650,
  /** The pass beat under reduced motion (one crossfade). */
  passReduced: 200,
  /** Every step but the door blocks at least this long against double activation, reduced motion included. */
  minBlock: 150,
  /** No step blocks input for longer than this. */
  blockMax: 450,
  /** How long after a step change a click or Enter/Space still counts as "skip the animation". */
  skipWindow: 1600,
} as const;

/**
 * How long input is ignored right after entering `step` (never more than LAB_MOTION.blockMax).
 * Under reduced motion every step but the door still blocks LAB_MOTION.minBlock: the block
 * guards against a double activation, not only against motion.
 */
export function blockMsFor(step: LabStep, reducedMotion: boolean): number {
  if (step === 'door') return 0;
  if (reducedMotion) return LAB_MOTION.minBlock;
  const ms: Record<LabPhase, number> = {
    door: 0,
    seat: LAB_MOTION.crossfade,
    shareTable: LAB_MOTION.crossfade,
    kitchen: LAB_MOTION.crossfade,
    pass: LAB_MOTION.blockMax,
    readback: LAB_MOTION.crossfade,
    serve: LAB_MOTION.drop,
    bill: LAB_MOTION.drop,
  };
  return Math.min(ms[phaseOf(step)], LAB_MOTION.blockMax);
}

/** How long after entering `step` a pointer-down or Enter/Space skips its motion. */
export function skipWindowFor(step: LabStep): number {
  // A skip in the last moment of the pass still counts (kitchen spec B.4).
  return step === 'pass' ? LAB_MOTION.passTotal + 100 : LAB_MOTION.skipWindow;
}

// ---------------------------------------------------------------------------
// Shared render helpers (React, no JSX so this file stays a plain .ts module)
// ---------------------------------------------------------------------------

/** Join class names, skipping falsy ones. */
export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

/**
 * Render Rich text (lab-copy.ts): a lang run becomes <span lang>; a spoken run ({ text, sr },
 * e.g. the × mark) prints `text` in an aria-hidden span and gives screen readers `sr` in a
 * visually hidden one, so × is never read "times".
 */
export function RichText({ text }: { text: Rich | string }): ReactNode {
  if (typeof text === 'string') return text;
  return createElement(
    Fragment,
    null,
    ...text.map((run, i) => {
      if (typeof run === 'string') return createElement(Fragment, { key: i }, run);
      const r = run as { readonly text: string; readonly lang?: string; readonly sr?: string };
      if (typeof r.sr === 'string') {
        return createElement(
          Fragment,
          { key: i },
          createElement('span', { lang: r.lang, 'aria-hidden': true }, r.text),
          createElement('span', { className: 'sr-only' }, r.sr),
        );
      }
      return createElement('span', { key: i, lang: r.lang }, r.text);
    }),
  );
}

/**
 * A control's visible label: the English label (the accessible name) and the Cantonese
 * small text in an aria-hidden span (doc 键盘与读屏). Put it inside a .lab-btn.
 * `keepArrow` wraps the Cantonese text and the arrow in one .lab-btn__tail span, so a button
 * that wraps breaks after the English label and never leaves the arrow on a line of its own.
 */
export function ControlLabel({
  control,
  arrow,
  keepArrow,
}: {
  control: Control;
  arrow?: boolean;
  keepArrow?: boolean;
}): ReactNode {
  const yue = control.yue
    ? createElement('span', { className: 'lab-btn__yue', lang: YUE, 'aria-hidden': true }, control.yue)
    : null;
  const mark = arrow ? createElement('span', { className: 'lab-btn__arrow', 'aria-hidden': true }, '→') : null;
  const tail = keepArrow && yue && mark ? [createElement('span', { className: 'lab-btn__tail' }, yue, mark)] : [yue, mark];
  return createElement(
    Fragment,
    null,
    createElement('span', { className: 'lab-btn__label' }, control.label),
    ...tail,
  );
}

const STAMP_DOT: Record<Evidence, string[]> = {
  documented: ['M4 7.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z'],
  reported: ['M7.25 4a3.25 3.25 0 1 1-6.5 0 3.25 3.25 0 0 1 6.5 0Z', 'M4 .75a3.25 3.25 0 0 0 0 6.5V.75Z'],
  story: ['M7.25 4a3.25 3.25 0 1 1-6.5 0 3.25 3.25 0 0 1 6.5 0Z'],
};

/**
 * Evidence stamp for React (same markup and labels as src/components/ui/EvidenceStamp.astro; CSS .lab-stamp in lab.css).
 * Renders nothing for a level hidden in src/lib/evidence.ts (Documented and Reported, for now).
 */
export function LabStamp({ evidence, className }: { evidence: Evidence; className?: string }): ReactNode {
  if (!showEvidence(evidence)) return null;
  const { label, meaning } = EVIDENCE_LABELS[evidence];
  const [ring, fill] = STAMP_DOT[evidence];
  return createElement(
    'span',
    { className: cx('lab-stamp', `lab-stamp--${evidence}`, className), title: meaning },
    createElement(
      'span',
      { className: 'lab-stamp__inner' },
      createElement(
        'svg',
        { className: 'lab-stamp__dot', width: 8, height: 8, viewBox: '0 0 8 8', 'aria-hidden': true, focusable: false },
        evidence === 'documented'
          ? createElement('path', { d: ring, fill: 'currentColor' })
          : createElement('path', { d: ring, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }),
        fill ? createElement('path', { d: fill, fill: 'currentColor' }) : null,
      ),
      createElement('span', { className: 'sr-only' }, 'Evidence: '),
      label,
    ),
  );
}
