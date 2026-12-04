/**
 * SlipStrip (slip-glaze group) — the five-cell slip strip (doc 手机流程: 顶部固定五格单据条),
 * design spec a.3 "Phone slip strip"; in the back kitchen it stands in for the rail slip below
 * 1280 px (kitchen spec decision 0.17, C.2 / C.3; Figma Kitchen/Slip strip 261:2687, K1m, P1,
 * P5). Contract: contracts.md §5. Styles: slip.css.
 *
 * Props
 *   answers: LabAnswers         written lines
 *   current: LabField | null    the line being asked (cell: 2px border-inverse, bg-selected,
 *                               aria-current="step")
 *   justWritten?: LabField|null the cell that was just filled (pen reveal; reduced: fade)
 *   onEditLine(field)           a written cell was pressed
 *   reducedMotion: boolean      (the pen is CSS; slip.css re-declares its reduced-motion fade)
 *
 * RecipeLab renders it in the "strip" region on the kitchen's lines (not in the pass); lab.css
 * makes that region sticky at the top below 1024 and across the prep card and the bench at
 * 1024–1279, and hides it at ≥ 1280, where the rail slip records the answers. Written cells are
 * <button type="button" data-lab-row={field}> named READBACK.editRow(field, label, words.en).label
 * (the name holds the pen's English word, WCAG 2.5.3); empty cells say
 * SLIP.empty(field) to screen readers. Every cell is ≥ 48px tall and the five cells fit a 320px
 * screen with no sideways scroll. Line 1 of a cell is the printed line number (①…⑤, plus the
 * tick once written); line 2 is the printed field name ("MARINATE") while the line is empty and
 * the handwritten value once it is written. The value is the zh term when the doc gives one,
 * else the short English word; a cell of 140 px or more (1024–1279) shows the whole slip word,
 * as on the rail slip. Nothing is cut short: the name and the value are
 * sized to the cell (slip.css), the value down to two lines of 11 px. Both lines are aria-hidden.
 */
import type { CSSProperties } from 'react';
import { FIELD_COPY, READBACK, SLIP, SLIP_LINE_MARKS } from './lab-copy.ts';
import { LAB_FIELDS, optionFor, type LabAnswers, type LabField } from './lab-data.ts';
import { cx } from './lab-state.ts';
import { Tick, inkLength, slipWords } from './OrderSlip';

export interface SlipStripProps {
  answers: LabAnswers;
  current: LabField | null;
  justWritten?: LabField | null;
  onEditLine: (field: LabField) => void;
  reducedMotion: boolean;
}

export default function SlipStrip({ answers, current, justWritten, onEditLine }: SlipStripProps) {
  return (
    <ol className="lab-strip" aria-label={SLIP.stripLabel}>
      {LAB_FIELDS.map((field, i) => {
        const value = answers[field];
        const isCurrent = field === current;
        const mark = (
          <span className="lab-strip__mark" aria-hidden="true">
            {SLIP_LINE_MARKS[i]}
          </span>
        );

        if (value === undefined) {
          return (
            <li key={field} className="lab-strip__cell" aria-current={isCurrent ? 'step' : undefined}>
              <span className={cx('lab-strip__box', 'is-empty', isCurrent && 'is-current')}>
                {mark}
                <span className="lab-strip__name" aria-hidden="true">
                  {FIELD_COPY[field].slip.en}
                </span>
                <span className="sr-only">{SLIP.empty(field)}</span>
              </span>
            </li>
          );
        }

        const words = slipWords(field, value);
        const isNew = field === justWritten;
        // Width in em of what the narrow cell shows (the zh term, else the English word) and of
        // the whole slip word (wide cells): slip.css sizes the pen from these.
        const narrow = words.zh ? inkLength({ zh: words.zh, en: '' }) : inkLength(words);
        const style = { '--ink-em': narrow.toFixed(2), '--ink-em-wide': inkLength(words).toFixed(2) } as CSSProperties;
        return (
          <li key={field} className="lab-strip__cell" aria-current={isCurrent ? 'step' : undefined}>
            <button
              type="button"
              className={cx('lab-strip__box', 'is-written', isCurrent && 'is-current')}
              data-lab-row={field}
              aria-label={READBACK.editRow(field, optionFor(field, value).label, words.en).label}
              onClick={() => onEditLine(field)}
            >
              {mark}
              <span className="lab-strip__value" aria-hidden="true">
                {/* key: a changed answer is a fresh stroke of the pen */}
                <span key={value} className={cx('lab-strip__ink hand', isNew && 'is-new')} style={style}>
                  {words.zh ? (
                    <>
                      <span lang={words.zh.lang}>{words.zh.text}</span>
                      <span className="lab-strip__en"> {words.en}</span>
                    </>
                  ) : (
                    words.en
                  )}
                </span>
                <Tick key={`tick-${value}`} className={cx('lab-strip__tick', isNew && 'is-new')} />
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
