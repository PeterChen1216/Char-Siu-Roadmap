/**
 * OrderSlip (slip-glaze group) — Figma Game/Order slip 60:2991 (Blank / Filled), design spec a.3,
 * kitchen spec C.2 / G.2 (the ticket on the kitchen rail, Figma K1–K6a). Contract: contracts.md
 * §5. Styles: slip.css.
 *
 * Props
 *   mode: SlipMode             'blank'    seat and share table: "13" written, rows empty;
 *                                         decorative (aria-hidden)
 *                              'live'     lines 1–5 and the pass, clipped to the kitchen's ticket
 *                                         rail (≥ 1280, inside KitchenRail, with
 *                                         className="lab-slip--rail"): written rows are Change
 *                                         buttons, `current` row highlighted. In the pass
 *                                         RecipeLab passes no onEditLine and current = null, and
 *                                         KitchenRail hides the rail from assistive tech.
 *                              'readback' enlarged inside ReadBack: pencil 「× 例牌」 note, 堂食
 *                                         DINE IN on the table row, every row a Change
 *                                         button with a 改 tag
 *                              'pressed'  serve / bill: under the glass (RecipeLab's
 *                                         .lab-piece--pressed wrapper), --lab-shadow-pressed,
 *                                         no buttons, aria-hidden
 *   answers: LabAnswers        written lines only
 *   current?: LabField | null  live: the line being asked
 *   justWritten?: LabField|null the line the last write put down (pen: 350 ms clip-path
 *                              left → right, then the tick; reduced motion: 150 ms fade)
 *   onEditLine?(field)         live / readback: a written row was pressed. Absent ▶ plain rows.
 *   reducedMotion: boolean     (the pen is CSS; slip.css re-declares its reduced-motion fade)
 *   className?: string         "lab-slip--rail": the rail look (0° tilt, the rail column's width
 *                              less 24, at least 248; no glue strip under the clip)
 *
 * Structure: the printed head (café title, ORDER SLIP, 枱號 TABLE + the handwritten "13") and the
 * printed foot (人數 PAX / 伙記 WAITER) are aria-hidden; the five lines are an <ol> named
 * SLIP.listLabel. A written row is <button type="button" data-lab-row={field}> named
 * READBACK.editRow(field, label, slipWords(field, value).en).label, so the name holds the pen's
 * English word (WCAG 2.5.3): "Change cut (now: Pork belly)", "Change how long to marinate (now:
 * 0 h, no marinating, cook right away)"; an empty row says
 * SLIP.empty(field) to screen readers; the current row has aria-current="step".
 * The handwritten value is the option's zh term (lang zh-HK, when there is one) + a short English
 * word (LabOption.short, else the waiter's spoken word from READBACK_WORDS), in the .hand face.
 *
 * Size of the handwriting (spec a.3: one line at full size; a value that wraps drops a size):
 * each value carries its width in em (`--ink-em`, from inkLength) and slip.css fits it to the
 * row it is in (a container on .lab-slip__value): full size (--slip-ink) when it fits, smaller
 * on one line down to --slip-ink − 4px, and only then two lines at that size. So the same rule
 * holds on the 320 rail slip, the 296 rail slip at 1280–1439, the read-back slip at every width
 * and the pressed slip. A value that would need a third line keeps only
 * its Cantonese term (the row's accessible name keeps the English).
 *
 * Motion: the pen reveal and the tick are CSS animations (slip.css), so RecipeLab's skip
 * (getAnimations().finish()) ends them. The rail's clip-in and unclip are KitchenRail's; the 啱晒
 * press (the read-back slip sliding under the glass) is ReadBack's (bill group); the pressed slip
 * then simply lies there with the tight --lab-shadow-pressed, arriving with the scene's fade.
 */
import type { CSSProperties } from 'react';
import { FIELD_COPY, READBACK, REGULAR_MARK, SLIP, SLIP_LINE_MARKS, TABLE_NO, WHY_STOP, YUE, spoken } from './lab-copy.ts';
import {
  LAB_FIELDS,
  LAB_FIELD_LABELS,
  optionFor,
  type LabAnswers,
  type LabField,
  type LabTerm,
  type LabValue,
} from './lab-data.ts';
import { cx } from './lab-state.ts';

export type SlipMode = 'blank' | 'live' | 'readback' | 'pressed';

export interface OrderSlipProps {
  mode: SlipMode;
  answers: LabAnswers;
  current?: LabField | null;
  justWritten?: LabField | null;
  onEditLine?: (field: LabField) => void;
  reducedMotion: boolean;
  className?: string;
}

// ---------------------------------------------------------------------------
// Shared with SlipStrip
// ---------------------------------------------------------------------------

/** What the pen writes for an answer: the Cantonese term (if the doc gives one) + a short English word. */
export interface SlipWords {
  zh?: LabTerm;
  en: string;
}

export function slipWords<F extends LabField>(field: F, value: LabValue<F>): SlipWords {
  const option = optionFor(field, value);
  return { zh: option.zh, en: option.short ?? spoken(field, value).en };
}

/**
 * Width of the handwritten words in em, measured in LXGW WenKai TC Bold (the .hand face) and
 * fitted to every slip word within ±0.22 em: CJK 1 em, a space 0.32, i l j t f r and the
 * hyphen 0.34, m w 0.78, other lower case 0.57, capitals and digits 0.6 (measured in Chrome
 * from every option's slip word). slip.css divides the row's room by it to size the pen, on the
 * slip and in the strip.
 */
export function inkLength({ zh, en }: SlipWords): number {
  const latin = (text: string) =>
    [...text].reduce(
      (sum, ch) => sum + (ch === ' ' ? 0.32 : /[A-Z0-9]/.test(ch) ? 0.6 : /[iljtfr-]/.test(ch) ? 0.34 : /[mw]/.test(ch) ? 0.78 : 0.57),
      0,
    );
  const cjk = zh ? [...zh.text].length : 0;
  return cjk + (zh && en ? 0.32 : 0) + latin(en);
}

/** The handwritten tick (Figma 60:2954), inline so forced colours can recolour it. */
export function Tick({ className }: { className?: string }) {
  return (
    <svg className={className} width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M2 8.5a17 17 0 0 1 4.8 6c2.7-6 6.7-10.5 11.7-13"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** Past this many em even two lines at the smaller size are tight: keep only the Cantonese term. */
const TWO_LINES_EM = 15;

function Value({ field, value, isNew }: { field: LabField; value: LabValue; isNew: boolean }) {
  const words = slipWords(field, value);
  // Words that would need a third line keep only the Cantonese term (the row's accessible name
  // keeps the English); English-only words always stay.
  const zhOnly = inkLength(words) > TWO_LINES_EM && words.zh !== undefined;
  const shown: SlipWords = zhOnly ? { zh: words.zh, en: '' } : words;
  const style = { '--ink-em': inkLength(shown).toFixed(2) } as CSSProperties;
  return (
    <>
      {/* key: a changed answer is a fresh stroke of the pen */}
      <span key={value} className={cx('lab-slip__ink hand', isNew && 'is-new')} style={style}>
        {shown.zh && <span lang={shown.zh.lang}>{shown.zh.text}</span>}
        {shown.zh && shown.en && ' '}
        {shown.en}
      </span>
      <Tick key={`tick-${value}`} className={cx('lab-slip__tick', isNew && 'is-new')} />
    </>
  );
}

function Label({ field, index }: { field: LabField; index: number }) {
  return (
    <span className="lab-slip__label" aria-hidden="true">
      <span className="lab-slip__label-zh t-caption" lang={YUE}>
        {SLIP_LINE_MARKS[index]} {FIELD_COPY[field].slip.yue}
      </span>
      <span className="lab-slip__label-en t-mono-caption">{FIELD_COPY[field].slip.en}</span>
    </span>
  );
}

export default function OrderSlip({ mode, answers, current, justWritten, onEditLine, className }: OrderSlipProps) {
  const decorative = mode === 'blank' || mode === 'pressed';
  const editable = Boolean(onEditLine) && (mode === 'live' || mode === 'readback');
  const rows: LabAnswers = mode === 'blank' ? {} : answers;

  return (
    <div
      className={cx('lab-slip', `lab-slip--${mode}`, className)}
      aria-hidden={decorative ? true : undefined}
      data-mode={mode}
    >
      <div className="lab-slip__form">
        <div className="lab-slip__head" aria-hidden="true">
          <p className="lab-slip__title">
            <span className="lab-slip__cafe t-small" lang={YUE}>
              {SLIP.header.yue}
            </span>
            {mode !== 'readback' && <span className="lab-slip__kind t-mono-label">{SLIP.header.en}</span>}
          </p>
          <p className="lab-slip__table">
            <span className="lab-slip__table-label t-mono-caption">
              <span lang={YUE}>{SLIP.table.yue}</span> {SLIP.table.en}
            </span>
            <span className="lab-slip__table-field">
              <span className="lab-slip__no">{TABLE_NO}</span>
            </span>
            {/* Read-back header: 「枱 13 · 堂食」 (doc 读返张单) */}
            {mode === 'readback' && (
              <span className="lab-slip__dine t-mono-caption">
                <span lang={YUE}>{SLIP.dineIn.yue}</span> {SLIP.dineIn.en}
              </span>
            )}
          </p>
        </div>
        {mode === 'readback' && (
          <p className="lab-slip__regular hand">
            <span aria-hidden="true">
              {REGULAR_MARK.mark} <span lang={YUE}>{REGULAR_MARK.word}</span>
            </span>
            <span className="sr-only">{REGULAR_MARK.sr}</span>
          </p>
        )}
        <ol className="lab-slip__rows" aria-label={SLIP.listLabel}>
          {LAB_FIELDS.map((field, i) => {
            const value = rows[field];
            const isCurrent = mode === 'live' && field === current;
            const isNew = field === justWritten && mode !== 'pressed' && mode !== 'blank';
            const rowClass = cx('lab-slip__row', `lab-slip__row--${field}`, isCurrent && 'is-current', value !== undefined && 'is-written');
            const ariaCurrent = isCurrent ? ('step' as const) : undefined;

            if (value === undefined) {
              return (
                <li key={field} className={rowClass} aria-current={ariaCurrent}>
                  <Label field={field} index={i} />
                  <span className="lab-slip__blank" aria-hidden="true" />
                  {!decorative && <span className="sr-only">{SLIP.empty(field)}</span>}
                </li>
              );
            }

            const option = optionFor(field, value);
            if (editable && onEditLine) {
              const control = READBACK.editRow(field, option.label, slipWords(field, value).en);
              return (
                <li key={field} className={rowClass} aria-current={ariaCurrent}>
                  <button
                    type="button"
                    className="lab-slip__button"
                    data-lab-row={field}
                    aria-label={control.label}
                    onClick={() => onEditLine(field)}
                  >
                    <Label field={field} index={i} />
                    <span className="lab-slip__value" aria-hidden="true">
                      <Value field={field} value={value} isNew={isNew} />
                    </span>
                    {mode === 'readback' && control.yue && (
                      <span className="lab-slip__change t-mono-label" lang={YUE} aria-hidden="true">
                        {control.yue}
                      </span>
                    )}
                  </button>
                </li>
              );
            }

            return (
              <li key={field} className={rowClass} aria-current={ariaCurrent}>
                <Label field={field} index={i} />
                <span className="lab-slip__value" aria-hidden="true">
                  <Value field={field} value={value} isNew={isNew} />
                </span>
                {!decorative && <span className="sr-only">{WHY_STOP.item(LAB_FIELD_LABELS[field], option.label)}</span>}
              </li>
            );
          })}
        </ol>
        <p className="lab-slip__foot t-mono-caption" aria-hidden="true">
          <span>
            <span lang={YUE}>{SLIP.pax.yue}</span> {SLIP.pax.en} <span className="lab-slip__line" />
          </span>
          <span>
            <span lang={YUE}>{SLIP.waiter.yue}</span> {SLIP.waiter.en} <span className="lab-slip__line" />
          </span>
        </p>
      </div>
    </div>
  );
}
