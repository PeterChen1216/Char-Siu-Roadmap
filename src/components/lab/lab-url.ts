/**
 * Recipe Lab URL state. Pure functions, no Astro imports.
 *
 * Shape (design doc, 账单与 URL 分享):
 *   /lab/?v=1&cut=…&red=…&marinate=…&method=…&glaze=…
 * plus `view=readback` or `view=bill` while a session moves between screens. A share
 * link is the same URL without `view`: serialize(answers).
 *
 * Loading rules:
 * - no answer keys                      -> 'empty'    (start at the door)
 * - any answer key with an unreadable value, a repeated key with different values,
 *   or a `v` we do not know             -> 'invalid'  (drop everything, fresh order, one polite notice)
 * - some valid answers, none invalid    -> 'partial'  (continue from `firstMissing`)
 * - all five valid                      -> 'complete' (share-table view, or the session's own `view`)
 * Unrelated keys (utm_*, fbclid, …) are ignored. Values are trimmed and lower-cased
 * before checking. A key repeated with the same value (cut=belly&cut=belly, v=1&v=1,
 * view=bill&view=bill) counts once. A `view` that is not readback/bill, or that is repeated
 * with different values, is ignored, and `view` is only returned for a complete order.
 */
import { LAB_FIELDS, isLabValue, type LabAnswers, type LabField, type LabValue } from './lab-data.ts';

/** The URL format version written by serialize(). */
export const URL_VERSION = '1';

export const LAB_VIEWS = ['readback', 'bill'] as const;
export type LabView = (typeof LAB_VIEWS)[number];

/** Old slug -> current slug, per field. */
export type AliasTable = { readonly [F in LabField]?: Readonly<Record<string, LabValue<F>>> };

/**
 * Aliases for v=1 links, so a link shared before an enum slug was renamed keeps working.
 * Empty for now. When a slug in lab-data.ts is renamed, keep the old spelling here, e.g.
 *   method: { 'oven': 'oven-roast' },
 * and never reuse an old slug for a different meaning. Keys are lower-case.
 */
export const V1_ALIASES: AliasTable = {};

export type ParseStatus = 'empty' | 'partial' | 'complete' | 'invalid';

export interface ParsedLab {
  status: ParseStatus;
  /** Valid answers only; always {} when the status is 'invalid' or 'empty'. */
  answers: LabAnswers;
  /** The first line without an answer, or null when all five are there. */
  firstMissing: LabField | null;
  /** The session view, only for a complete order. */
  view: LabView | null;
  /** Query keys that made the link invalid (for debugging; not for display). */
  invalidKeys: string[];
}

function clean(value: string): string {
  return value.trim().toLowerCase();
}

/** The cleaned values of a repeated key, each once, in first-seen order. */
function distinct(values: readonly string[]): string[] {
  return [...new Set(values.map(clean))];
}

function resolve<F extends LabField>(field: F, raw: string, aliases: AliasTable): LabValue<F> | null {
  const value = clean(raw);
  const table = aliases[field] as Readonly<Record<string, LabValue<F>>> | undefined;
  const aliased = table && Object.hasOwn(table, value) ? table[value] : value;
  return isLabValue(field, aliased) ? aliased : null;
}

/** Read the game state from a query string ("?v=1&cut=…" or "v=1&cut=…") or URLSearchParams. */
export function parse(search: string | URLSearchParams, aliases: AliasTable = V1_ALIASES): ParsedLab {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const answers: LabAnswers = {};
  const invalidKeys: string[] = [];
  let present = 0;

  for (const field of LAB_FIELDS) {
    const raw = params.getAll(field);
    if (raw.length === 0) continue;
    present += 1;
    const values = raw.map((r) => resolve(field, r, aliases));
    const first = values[0];
    if (first === null || values.some((v) => v !== first)) {
      invalidKeys.push(field);
      continue;
    }
    (answers as Record<LabField, string>)[field] = first;
  }

  const empty = (status: 'empty' | 'invalid'): ParsedLab => ({
    status,
    answers: {},
    firstMissing: LAB_FIELDS[0],
    view: null,
    invalidKeys,
  });

  if (present === 0) return empty('empty');

  // Identical repeats of `v` and `view` are fine, as they are for the answer keys (a tracker or
  // a paste can double a key): "v=1&v=1" is v=1. Conflicting repeats are not.
  const versions = distinct(params.getAll('v'));
  if (versions.length > 1 || (versions.length === 1 && versions[0] !== URL_VERSION)) invalidKeys.push('v');
  if (invalidKeys.length > 0) return empty('invalid');

  const firstMissing = LAB_FIELDS.find((field) => answers[field] === undefined) ?? null;
  if (firstMissing) return { status: 'partial', answers, firstMissing, view: null, invalidKeys };

  // A view that is unknown or given twice with different values is ignored (never invalid).
  const views = distinct(params.getAll('view'));
  const view = views.length === 1 && (LAB_VIEWS as readonly string[]).includes(views[0]) ? (views[0] as LabView) : null;
  return { status: 'complete', answers, firstMissing: null, view, invalidKeys };
}

/**
 * Query string (no leading "?") for the given answers, in line order, with v=1 first and
 * `view` last. Leave `view` out for a share link. Only written lines are included, so do not
 * pass line 5's default before the player has written it.
 */
export function serialize(answers: LabAnswers, view?: LabView | null): string {
  const params = new URLSearchParams();
  params.set('v', URL_VERSION);
  for (const field of LAB_FIELDS) {
    const value = answers[field];
    if (isLabValue(field, value)) params.set(field, value);
  }
  if (view && (LAB_VIEWS as readonly string[]).includes(view)) params.set('view', view);
  return params.toString();
}
