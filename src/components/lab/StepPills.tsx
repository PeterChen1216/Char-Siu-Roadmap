/**
 * StepPills (questions group) — line 3, marinate: six time pills used as radios, on the
 * kitchen's prep card. Kitchen spec C.4 (design spec a.7 pill look); Figma Kitchen/Time pill
 * 244:2195 (Default 244:2176, Selected 244:2184), Lab/Step pill 55:2478 colours. Doc 互动游戏脚本
 * 第三行: 0 h 即做 · 1 h · 4 h · 過夜 · 24 h · 48 h, single choice, NOT a slider.
 *
 * Props
 *   options: readonly LabOption<'marinate'>[]   LAB_OPTIONS.marinate (0h, 1h, 4h, overnight, 24h, 48h)
 *   value: LabValue<'marinate'> | undefined     controlled by RecipeLab
 *   onSelect(value: string)                     picked, not written
 *   describedBy?: string                        the "Pick one first" id while the error shows
 *   renderIcon?: (option) => ReactNode          drawn in the circle's place at the pill start
 *                                               (RecipeLab: <MarinateDial value={option.slug}/>,
 *                                               24 × 24 in currentColor); without it, an empty circle
 *
 * Six native radios name="marinate" in DOM (= arrow-key) order, each covering its pill.
 * - Visible text is option.short ("0 h") where there is one, else the label ("Overnight").
 *   The accessible name always STARTS with the visible text (WCAG 2.5.3):
 *   the label itself when it already starts with the short text ("1 hour" for "1 h"), else
 *   "0 h, no marinating, cook right away". The optional zh term (即做, 過夜) is aria-hidden with
 *   lang="zh-HK".
 * - Default = 1px outline, the dial in --color-text-secondary; selected = the olive fill with a
 *   2px border, the dial in on-inverse, and the white check in a 16 px badge at the pill end, so
 *   the state never rests on colour alone. Grid 2 × 3 at every width; every pill ≥ 56 px tall.
 */
import type { ReactNode } from 'react';
import type { LabOption, LabValue } from './lab-data.ts';
import { cx } from './lab-state.ts';

export interface StepPillsProps {
  options: readonly LabOption<'marinate'>[];
  value: LabValue<'marinate'> | undefined;
  onSelect: (value: string) => void;
  describedBy?: string;
  renderIcon?: (option: LabOption<'marinate'>) => ReactNode;
}

/** Icon / check from Lab/Step pill (Figma 55:2467), stroke = currentColor. */
function Check() {
  return (
    <svg className="lab-pill__check" width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true" focusable="false">
      <path d="m3.06 7.44 2.63 2.62 5.25-6.12" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The pill's accessible name: it starts with the visible short text. "1 hour" already
 * starts with "1 h"; "No marinating, cook right away" does not, so it becomes
 * "0 h, no marinating, cook right away". LabOption.label itself is unchanged (the slip, the bill
 * and the Change rows use it).
 */
function pillName(option: LabOption<'marinate'>): string {
  const { short, label } = option;
  if (!short || label.toLowerCase().startsWith(short.toLowerCase())) return label;
  return `${short}, ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

export default function StepPills({ options, value, onSelect, describedBy, renderIcon }: StepPillsProps) {
  return (
    <div className={cx('lab-pills', renderIcon && 'lab-pills--icons')}>
      {options.map((option) => {
        const checked = value === option.slug;
        const icon = renderIcon ? renderIcon(option) : null;
        return (
          <label key={option.slug} className={cx('lab-pill', checked && 'is-checked')} data-value={option.slug}>
            <input
              type="radio"
              className="lab-pill__input"
              name="marinate"
              value={option.slug}
              checked={checked}
              onChange={() => onSelect(option.slug)}
              aria-describedby={describedBy}
            />
            <span className={cx('lab-pill__icon', !icon && 'lab-pill__icon--ring')} aria-hidden="true">
              {icon}
            </span>
            <span className="lab-pill__text">
              {option.short ? (
                <>
                  <span className="lab-pill__label" aria-hidden="true">
                    {option.short}
                  </span>
                  <span className="sr-only">{pillName(option)}</span>
                </>
              ) : (
                <span className="lab-pill__label">{option.label}</span>
              )}
              {option.zh ? (
                <>
                  {' '}
                  <span className="lab-pill__zh" lang={option.zh.lang} aria-hidden="true">
                    {option.zh.text}
                  </span>
                </>
              ) : null}
            </span>
            <span className="lab-pill__badge" aria-hidden="true">
              <Check />
            </span>
          </label>
        );
      })}
    </div>
  );
}
