/**
 * WaiterLine (questions group) — a spoken line on a paper strip: the waiter at Table 13, the
 * player, or the back kitchen. Figma Game/Waiter line 64:1215 (Waiter 64:1207, Player 64:1211;
 * the kitchen's voice line is an instance with the kicker 廚房 KITCHEN); design spec a.4, kitchen
 * spec C.2 (voice line) and C.3 (caption).
 *
 * Props
 *   speaker?: 'waiter' | 'you' | 'kitchen'   default 'waiter'; kicker from SPEAKERS (lab-copy)
 *   en: string                                the English line (the accessible text)
 *   yue?: string | null                       Cantonese line: lang="zh-HK", aria-hidden; breaks
 *                                             only between words (keep-all)
 *   tilt?: number                             decorative tilt in degrees (CSS transform; strip only)
 *   focusTarget?: boolean                     true ▶ this line is the step's focus target:
 *                                             root gets tabIndex={-1} and data-lab-focus
 *   note?: string | null                      visually hidden prefix of the accessible text (the
 *                                             read-back's "Line 5 written: … Chop! Chop! Chop!")
 *   variant?: 'strip' | 'caption'             strip (default): kicker, Cantonese, English stacked on
 *                                             a paper strip. caption: the compact kitchen caption
 *                                             after the prep card (C.3): one strip, padding 8 / 12,
 *                                             kicker · English · Cantonese in one wrapping run, no tilt
 *   className?: string
 *
 * Reading order: [note], kicker ("WAITER", with 伙記 aria-hidden), then the English line; a
 * screen reader hears "WAITER: Table 13, have a seat. …". The Cantonese line is flavour text set
 * in Noto Sans HK Medium above the English (strip) or after it (caption), as in Figma.
 * Rules: no avatar, no bubble tail, no drawn person (doc: the waiter is at most a hand, a pen
 * and speech; the kitchen draws tools and speech only, decision 0.15). Waiter and kitchen lines
 * are our own writing: never an evidence stamp. The strip has no controls, so it may tilt
 * (decoration). Used by SeatScene, ShareTableScene, ReadBack, ServeBeat, KitchenPass and by
 * RecipeLab (the kitchen voice line and caption, the bill's recap).
 */
import type { CSSProperties } from 'react';
import { SPEAKERS, YUE } from './lab-copy.ts';
import { cx } from './lab-state.ts';

export interface WaiterLineProps {
  speaker?: 'waiter' | 'you' | 'kitchen';
  en: string;
  yue?: string | null;
  tilt?: number;
  focusTarget?: boolean;
  note?: string | null;
  variant?: 'strip' | 'caption';
  className?: string;
}

export default function WaiterLine({
  speaker = 'waiter',
  en,
  yue,
  tilt,
  focusTarget,
  note,
  variant = 'strip',
  className,
}: WaiterLineProps) {
  const who = SPEAKERS[speaker];
  const caption = variant === 'caption';
  const style: CSSProperties | undefined = tilt && !caption ? { transform: `rotate(${tilt}deg)` } : undefined;
  const kicker = (
    <>
      <span className="lab-waiter__who-yue" lang={YUE} aria-hidden="true">
        {who.yue}
      </span>{' '}
      {who.en}
      <span className="sr-only">: </span>
    </>
  );
  return (
    <div
      className={cx('lab-waiter', `lab-waiter--${speaker}`, caption && 'lab-waiter--caption', className)}
      style={style}
      tabIndex={focusTarget ? -1 : undefined}
      data-lab-focus={focusTarget ? '' : undefined}
    >
      {note ? <span className="sr-only">{note} </span> : null}
      {caption ? (
        <p className="lab-waiter__run">
          <span className="lab-waiter__who t-mono-label">{kicker}</span>
          <span className="lab-waiter__dot" aria-hidden="true">
            {' · '}
          </span>
          <span className="lab-waiter__en t-small">{en}</span>
          {yue ? (
            <>
              {' '}
              <span className="lab-waiter__yue t-small" lang={YUE} aria-hidden="true">
                {yue}
              </span>
            </>
          ) : null}
        </p>
      ) : (
        <>
          <p className="lab-waiter__who t-mono-label">{kicker}</p>
          {yue ? (
            <p className="lab-waiter__yue t-body-strong" lang={YUE} aria-hidden="true">
              {yue}
            </p>
          ) : null}
          <p className="lab-waiter__en t-small">{en}</p>
        </>
      )}
    </div>
  );
}
