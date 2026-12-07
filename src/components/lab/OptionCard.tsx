/**
 * OptionCard (questions group) — one answer row of lines 1 (cut), 2 (red) and 4 (method) on the
 * kitchen's prep card. Kitchen spec C.4; Figma Kitchen/Option tile 244:2175 (Default 244:2131,
 * Selected 244:2152).
 *
 * Props
 *   option: LabOption          one entry of LAB_OPTIONS[field] (lab-data): slug, English
 *                              label (the accessible name), optional zh term
 *   checked: boolean           controlled by RecipeLab (selectionFor)
 *   onSelect(value: string)    a click, tap, Space or arrow key picked it (not written yet)
 *   describedBy?: string       the "Pick one first" id while the error shows (aria-describedby)
 *   art?: ReactNode            the tile art (<OptionArt option/> from KitchenTools: PorkMini,
 *                              red source or method icon), drawn in an aria-hidden 64 × 48 tile
 *                              (56 × 42 below 1024) at the start of the row
 *
 * Markup: a <label> row holding a native <input type="radio" name={option.field}
 * value={option.slug}> that covers the whole row (opacity 0, so a screen reader's focus box
 * matches the row), the art tile, the text and the choice ring.
 * - The form's FormData builds the URL from the radio; arrow keys move and pick, Space picks,
 *   Enter is "Write it down" (RecipeLab). Picking never advances.
 * - English first (design-system rule 9): the English label (the accessible name), then the
 *   Cantonese term (doc term from lab-data, never a 待查 one), aria-hidden with lang="zh-HK",
 *   in one wrapping run. With no zh term the English label stands alone. Every English label
 *   starts at the same x, right after the tile.
 * - The 20 px ring at the row end is empty until the row is picked; then it holds the
 *   handwritten tick. Selected = fill + 2px border-inverse on all sides + the tile's 2px
 *   border + the tick, never colour alone; forced colours draw them in Highlight
 *   (questions.css).
 * - Without `art` the row is the same, minus the tile.
 * - Figma's hint column (stop numbers before an answer) is left out on purpose: stops appear
 *   only on the bill (design spec rule 0.4). All five red sources look the same (no glow).
 */
import type { ReactNode } from 'react';
import type { LabOption } from './lab-data.ts';
import { cx } from './lab-state.ts';

export interface OptionCardProps {
  option: LabOption;
  checked: boolean;
  onSelect: (value: string) => void;
  describedBy?: string;
  art?: ReactNode;
}

/** Icon / tick (handwritten), Figma 60:2954, stroke = currentColor. */
function HandTick({ className }: { className?: string }) {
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

export default function OptionCard({ option, checked, onSelect, describedBy, art }: OptionCardProps) {
  const hasArt = art !== undefined && art !== null && art !== false;
  return (
    <label className={cx('lab-option', checked && 'is-checked', hasArt && 'lab-option--art')} data-value={option.slug}>
      <input
        type="radio"
        className="lab-option__input"
        name={option.field}
        value={option.slug}
        checked={checked}
        onChange={() => onSelect(option.slug)}
        aria-describedby={describedBy}
      />
      {hasArt ? (
        <span className="lab-option__art" aria-hidden="true">
          {art}
        </span>
      ) : null}
      <span className="lab-option__text">
        <span className="lab-option__en">{option.label}</span>
        {option.zh ? (
          <>
            {' '}
            <span className="lab-option__zh" lang={option.zh.lang} aria-hidden="true">
              {option.zh.text}
            </span>
          </>
        ) : null}
      </span>
      <span className="lab-option__ring" aria-hidden="true">
        <HandTick className="lab-option__tick" />
      </span>
    </label>
  );
}
