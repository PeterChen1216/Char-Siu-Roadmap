/**
 * KitchenRail — the ticket rail across the pass hatch, with the order slip
 * clipped to it. Kitchen spec C.2 (rail column), D.2, E.3, H.1 (M1, M5); contracts.md §5.
 * Styles: kitchen.css. Figma: Kitchen/Ticket rail 238:1804 (clip 238:1815; ticket-clip.svg).
 *
 * Props
 *   children: ReactNode     the order slip: <OrderSlip mode="live" className="lab-slip--rail" …/>
 *   mode: 'line' | 'pass'
 *   arriving: boolean       true on the first kitchen step after the table (start, orderMine,
 *                           restart, an edit opened from the read-back / bill, Back into the
 *                           kitchen): the slip clips in (translateY(-40px) rotate(-2deg) → none,
 *                           --lab-dur-clip, delay 100 ms; reduced motion: it just appears)
 *   reducedMotion: boolean  (the CSS reads the media query; kept for the contract)
 *
 * RecipeLab puts it in the slip region, shown at ≥ 1280 only (below 1280 the SlipStrip does the
 * rail's job); its scene is keyed by place, so the rail and the slip persist from line 1 through
 * the pass. Geometry (C.2, from the region's content top = --k-pad): the 6 px rail bar 54 px
 * down (16 px below the hatch's top edge), inset 12 px each side; the 40 × 56 bulldog clip
 * centred on it, its jaw over the slip's top; the slip hangs centred 16 px below the bar's top
 * at 0° (interactive), width = rail − 24. The bar and the clip are aria-hidden art. In `line`
 * mode nothing wrapping the children is aria-hidden (the slip's rows are Change buttons). In
 * `pass` mode the whole rail is aria-hidden and the slip unclips at 1250 ms (translateY(16px)
 * + opacity 0, ending visibility: hidden, 400 ms), leaving the bar and the clip.
 */
import type { ReactNode } from 'react';
import { cx } from './lab-state.ts';
import { kitchenArt } from './KitchenTools';

export interface KitchenRailProps {
  children: ReactNode;
  mode: 'line' | 'pass';
  arriving: boolean;
  reducedMotion: boolean;
}

export default function KitchenRail({ children, mode, arriving }: KitchenRailProps) {
  return (
    <div className={cx('k-rail', arriving && mode === 'line' && 'is-arriving')} data-mode={mode} aria-hidden={mode === 'pass' ? true : undefined}>
      <div className="k-rail__bar" aria-hidden="true" />
      <div className="k-rail__slip">{children}</div>
      <img className="k-rail__clip" src={kitchenArt('ticket-clip')} alt="" aria-hidden="true" width={40} height={56} decoding="async" />
    </div>
  );
}
