/**
 * WhyCard (questions group) — the "Why?" (點解？) card and every other fact card of the game.
 * Design spec a.9 (panel = a smaller Lab/How it works 55:3126).
 *
 * Props
 *   facts: readonly Fact[]     from lab-copy (WHY[field], SEAT.fact, SHARE_TABLE.fact,
 *                              BILL.zaamLiu, SERVE.fact, READBACK.fact, …)
 *   summary?: Control          disclosure label; default QUESTION_CONTROLS.why ("Why?" + 點解？)
 *   locked?: boolean           questions: true until an answer is picked (doc: 选完才能展开);
 *                              shows QUESTION_CONTROLS.whyLocked instead of opening
 *   id?: string                id of the card (questions pass labIds(field).why)
 *   className?: string
 *
 * - A native <details>/<summary> (collapsed by default): keyboard and screen readers get the
 *   disclosure for free. The chevron turns 90° when open (--dur-fast; instant when motion
 *   is reduced, through global.css).
 * - Locked, it is plain text (not a control): the greyed label and the hint say it opens once
 *   an answer is picked, so Tab goes straight from the options to the footer.
 * - Every fact keeps its evidence stamp (LabStamp, same as EvidenceStamp.astro) and its source
 *   link(s): "Source: …" (+ "citing …"), then "See also: …", then a caveat such as "Single
 *   source.". evidence: null facts describe our own map: no stamp, a link to our recipes
 *   (internal: wrapped in withBase). Facts the doc marks 待查 are never in lab-copy, so never here.
 * - Works on paper (default) and on dark bands (inside .on-inverse the summary turns cream;
 *   the panel stays a light inset).
 * - Opening it scrolls the card into view, so an opened Why? never lands behind the sticky
 *   footer: the prep card's footer is sticky on wide screens and the bar is fixed on phones,
 *   so a panel that opens under them showed nothing but a turned chevron. On open, the whole
 *   <details> is scrolled with block 'nearest', so its scroll margins (questions.css: clear of
 *   the strip, band, footer and bar) apply: a panel that fits is shown whole; a taller one
 *   brings its summary up just below the sticky strip or band. Nothing moves when the card is
 *   already in view, and nothing moves on close. Smooth, or instant when motion is reduced
 *   (motion started from script checks the media query here). The hero and rail are sticky,
 *   so the pork stays on screen. The step's own scroll alignment (RecipeLab, on a step change)
 *   is not involved: opening a disclosure changes no state.
 * Used by QuestionStep, SeatScene, ShareTableScene, ReadBack, ServeBeat, BillActions, MarksDetails.
 */
import type { SyntheticEvent } from 'react';
import { withBase } from '../../lib/site';
import { QUESTION_CONTROLS, SOURCE_COPY, YUE, type Control, type Fact, type SourceRef } from './lab-copy.ts';
import { LabStamp, RichText, cx } from './lab-state.ts';

export interface WhyCardProps {
  facts: readonly Fact[];
  summary?: Control;
  locked?: boolean;
  id?: string;
  className?: string;
}

function hrefOf(source: SourceRef): string {
  return source.internal ? withBase(source.url) : source.url;
}

function SourceLink({ source }: { source: SourceRef }) {
  return (
    <a className="lab-why__link" href={hrefOf(source)}>
      <RichText text={source.title} />
    </a>
  );
}

function FactItem({ fact }: { fact: Fact }) {
  const [first, ...more] = fact.sources;
  return (
    <li className="lab-why__fact">
      <p className="lab-why__text t-small">
        <RichText text={fact.text} />
      </p>
      {(fact.evidence || first) && (
        <p className="lab-why__source t-caption">
          {fact.evidence ? <LabStamp evidence={fact.evidence} /> : null}
          {first ? (
            <span className="lab-why__cite">
              {fact.evidence ? SOURCE_COPY.source : `${SOURCE_COPY.ourMap}:`} <SourceLink source={first} />
              {fact.cites ? (
                <>
                  {' '}
                  ({SOURCE_COPY.citing} <RichText text={fact.cites} />)
                </>
              ) : null}
            </span>
          ) : null}
          {more.length > 0 ? (
            <span className="lab-why__cite">
              {SOURCE_COPY.seeAlso}{' '}
              {more.map((source, i) => (
                <span key={source.url}>
                  {i > 0 ? ', ' : null}
                  <SourceLink source={source} />
                </span>
              ))}
            </span>
          ) : null}
          {fact.caveat ? <span className="lab-why__caveat">{fact.caveat}</span> : null}
        </p>
      )}
    </li>
  );
}

/** On open, bring the opened card into view (see the header). */
function revealOnOpen(event: SyntheticEvent<HTMLDetailsElement>) {
  const card = event.currentTarget;
  if (!card.open) return;
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'instant' : 'smooth' });
}

/** Disclosure chevron ▸ (decorative). */
function Chevron() {
  return (
    <svg className="lab-why__chev" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path d="m6 3.5 4.5 4.5L6 12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function WhyCard({ facts, summary = QUESTION_CONTROLS.why, locked = false, id, className }: WhyCardProps) {
  const head = (
    <>
      <Chevron />
      <span className="lab-why__label">{summary.label}</span>
      {summary.yue ? (
        <span className="lab-why__yue t-caption" lang={YUE} aria-hidden="true">
          {summary.yue}
        </span>
      ) : null}
    </>
  );

  if (locked) {
    return (
      <div className={cx('lab-why', 'is-locked', className)} id={id}>
        <p className="lab-why__summary t-ui">
          {head}
          <span className="lab-why__hint t-caption">{QUESTION_CONTROLS.whyLocked}</span>
        </p>
      </div>
    );
  }

  return (
    <details className={cx('lab-why', className)} id={id} onToggle={revealOnOpen}>
      <summary className="lab-why__summary t-ui">{head}</summary>
      <ul className="lab-why__panel">
        {facts.map((fact, i) => (
          <FactItem key={i} fact={fact} />
        ))}
      </ul>
    </details>
  );
}
