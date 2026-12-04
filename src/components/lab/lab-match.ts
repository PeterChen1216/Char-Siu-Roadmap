/**
 * Recipe Lab matcher. Pure functions, no Astro imports.
 *
 * The rule is fixed (design doc, 匹配算法); do not change it here:
 * - Five fields: cut, red, marinate, method, glaze.
 * - A stop scores one point for each field where the player's answer is in that field's
 *   `accepts` list. `unknown` never scores, and neither does a line the player has not written.
 * - The top score wins; a tie goes to the lower route order.
 * - "The next table ordered" (隔籬枱) is the best stop other than the winner, same tie rule.
 *
 * Scores exist only inside this module and its callers' logic. Never render a score,
 * number, percentage, stars or price: the bill shows words only.
 */
import { LAB_FIELDS, acceptedValues, type LabAnswers, type LabBlock, type LabField } from './lab-data.ts';

/** What the matcher needs from a stop (LabStop satisfies it). */
export interface Matchable {
  id: string;
  /** Route order; the lower one wins a tie. */
  order: number;
  lab: LabBlock;
}

/** Does the player's answer for `field` count for this stop? */
export function fieldMatches(answers: LabAnswers, stop: Matchable, field: LabField): boolean {
  const answer = answers[field];
  if (answer === undefined) return false;
  return (acceptedValues(stop.lab[field]) as readonly string[]).includes(answer);
}

/** The fields that count for this stop, in line order. */
export function matchedFields(answers: LabAnswers, stop: Matchable): LabField[] {
  return LAB_FIELDS.filter((field) => fieldMatches(answers, stop, field));
}

/** Number of fields that count (0–5). Internal: never show it. */
export function score(answers: LabAnswers, stop: Matchable): number {
  return matchedFields(answers, stop).length;
}

export interface RankedStop<T extends Matchable = Matchable> {
  stop: T;
  /** Internal; never render. */
  score: number;
  /** Fields that count for this stop, in line order. */
  matchedFields: LabField[];
  /**
   * 1-based standard competition rank: stops with the same score share a rank
   * (and are listed in route order); the next distinct score skips ahead (1, 1, 3, …).
   */
  rank: number;
}

/** Compare by score (high first), then route order (low first), then id for stability. */
function compare<T extends Matchable>(a: RankedStop<T>, b: RankedStop<T>): number {
  return b.score - a.score || a.stop.order - b.stop.order || a.stop.id.localeCompare(b.stop.id);
}

/** Every stop, best first, with ties marked by a shared `rank`. */
export function rank<T extends Matchable>(answers: LabAnswers, stops: readonly T[]): RankedStop<T>[] {
  const ranked = stops
    .map((stop) => {
      const fields = matchedFields(answers, stop);
      return { stop, score: fields.length, matchedFields: fields, rank: 0 };
    })
    .sort(compare);
  ranked.forEach((entry, i) => {
    entry.rank = i > 0 && entry.score === ranked[i - 1].score ? ranked[i - 1].rank : i + 1;
  });
  return ranked;
}

export interface LabResult<T extends Matchable = Matchable> {
  /** The stop the player made. */
  winner: T;
  /** 隔籬枱: the best stop other than the winner (null only when there is a single stop). */
  nextTable: T | null;
  /**
   * Other stops with exactly the winner's score, in route order ("Same answers also match: …").
   * When it is not empty, its first entry is also `nextTable`.
   */
  tiedWithWinner: T[];
  /** The winner's fields that the answers match, in line order (for "Why this stop?"). */
  matchedFields: LabField[];
}

/** The bill: winner, next table, stops tied with the winner, and why the winner matched. */
export function result<T extends Matchable>(answers: LabAnswers, stops: readonly T[]): LabResult<T> {
  if (stops.length === 0) throw new Error('lab-match: no stops to match against');
  const [first, ...rest] = rank(answers, stops);
  return {
    winner: first.stop,
    nextTable: rest[0]?.stop ?? null,
    tiedWithWinner: rest.filter((entry) => entry.score === first.score).map((entry) => entry.stop),
    matchedFields: first.matchedFields,
  };
}
