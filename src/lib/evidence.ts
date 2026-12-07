/**
 * Which evidence stamps the site shows (EvidenceStamp.astro, and LabStamp in the Recipe Lab).
 *
 * Documented and Reported are hidden since 7 Dec 2026, until Peter has re-checked the sources
 * behind them (docs/source-check.md). The claims and their source links stay on the page; only
 * the stamp goes. To bring a level back, take it out of HIDDEN_EVIDENCE. The About page's
 * "How we mark evidence" legend lists only the levels shown, and drops out when fewer than two are.
 */
export type EvidenceLevel = 'documented' | 'reported' | 'story';

export const HIDDEN_EVIDENCE: ReadonlySet<EvidenceLevel> = new Set<EvidenceLevel>(['documented', 'reported']);

/** Is this evidence level stamped on the site? */
export function showEvidence(level: EvidenceLevel): boolean {
  return !HIDDEN_EVIDENCE.has(level);
}
