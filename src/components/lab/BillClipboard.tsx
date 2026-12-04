/**
 * BillClipboard (bill group) — Figma Game/Clipboard 64:818, design spec a.13 / c.8.
 * Contract: contracts.md.
 *
 * Props
 *   children: ReactNode    the <Bill /> it holds
 *   readOnly?: boolean     share table: the friend's bill; no Play again stub
 *   onPlayAgain?(): void   the 「再玩一次」 PLAY AGAIN stub behind the bill (a real <button
 *                          type="button">, about 70 px of it shows under the torn edge)
 *   reducedMotion: boolean motion is CSS only (bill.css), so the prop is not read here:
 *                          arrives from 24 px above + fade, 350 ms, TOTAL last;
 *                          reduced motion: 150 ms fade, total at once
 *
 * Structure: .lab-clipboard (the piece: the drop animation) > .lab-clipboard__board (the black
 * board: rotate(4deg) scale(.92) from transform-origin 50% 0 on wide screens, lifting to
 * scale(1) on :hover / :focus-within) > wire clip (aria-hidden art, in front of the bill),
 * the bill, and the stub (behind the bill). Compact screens: no rotation, the board fills the
 * column (max 380 px) and the bill reflows instead of shrinking.
 *
 * The player's own bill (not readOnly) also leaves the milk tea and the chopsticks on the glass
 * (Figma Game/Result scene 64:2099, design spec c.8 T1 / C2): a decorative
 * piece placed BEFORE the clipboard, so the clipboard is drawn over the chopsticks, and before
 * the action card (a later region), which is drawn over the cup when an open card grows down to
 * it. aria-hidden, wide screens only, hidden in forced colours.
 */
import type { ReactNode } from 'react';
import { withBase } from '../../lib/site';
import { BILL, YUE } from './lab-copy.ts';
import { cx } from './lab-state.ts';

export interface BillClipboardProps {
  children: ReactNode;
  readOnly?: boolean;
  onPlayAgain?: () => void;
  reducedMotion: boolean;
}

export default function BillClipboard({ children, readOnly = false, onPlayAgain }: BillClipboardProps) {
  const stub = !readOnly && onPlayAgain;
  return (
    <>
      {!readOnly && (
        <div className="lab-bill-table" aria-hidden="true">
          <img className="lab-bill-table__tea" src={withBase('/art/lab/milk-tea-top.svg')} alt="" width={242} height={242} />
          <img className="lab-bill-table__sticks" src={withBase('/art/lab/chopsticks.svg')} alt="" width={186} height={302} />
        </div>
      )}
      <div className={cx('lab-clipboard', !stub && 'lab-clipboard--no-stub')}>
        <div className="lab-clipboard__board">
          <img className="lab-clipboard__clip" src={withBase('/art/lab/wire-clip.svg')} alt="" aria-hidden="true" width={240} height={72} />
          <div className="lab-clipboard__paper">{children}</div>
          {stub && (
            <button type="button" className="lab-clipboard__stub" onClick={onPlayAgain}>
              <img className="lab-clipboard__stub-code" src={withBase('/art/lab/barcode-stub.svg')} alt="" aria-hidden="true" width={160} height={16} />
              <span className="lab-clipboard__stub-label t-mono-caption">
                <span lang={YUE} aria-hidden="true">
                  {BILL.playAgain.yue}
                </span>{' '}
                <span className="lab-clipboard__stub-en">{BILL.playAgain.label}</span>
              </span>
            </button>
          )}
        </div>
      </div>
    </>
  );
}
