/**
 * KitchenBackdrop — the back kitchen's wall, counter and pass hatch behind the
 * whole stage. Kitchen spec D.2, H.1 (M5), H.4; contracts.md §5. Styles: kitchen.css. Figma:
 * Kitchen/Wall 242:2016, Kitchen/Pass hatch 242:2015 (Width=Rail), Kitchen/Texture 238:1778,
 * Kitchen/Sign plate 242:1772 (section N2 236:1742).
 *
 * Props
 *   mode: 'line' | 'pass'
 *   look?: CompleteLabAnswers | LabAnswers   the order, for the hatch plate in pass mode
 *   reducedMotion: boolean                   (the CSS reads the media query; kept for the contract)
 *
 * RecipeLab puts it in the backdrop region (absolute, inset 0 of .lab-play, z --lab-z-tabletop,
 * pointer-events none, hidden in forced colours), first in DOM order in the kitchen and the
 * pass; its scene is keyed by place, so it persists from line 1 through the pass.
 * Renders the aria-hidden root .k-backdrop (height 100%; the wall tiles: --k-wall from lab.css)
 * and, on wide screens, one sticky child .k-backdrop__room (top 0, height var(--k-stage-h)) with
 * every layer that hangs on the bench line (--k-bench-y): the mosaic dado (24 px, above the
 * line) and the terrazzo counter (below it), and at ≥ 1280, in the rail column, the pass sign
 * 「出餐口」 THE PASS (live HTML, <span lang="zh-HK">), the hatch (right: var(--k-inline-pad);
 * width: var(--k-rail-w); from --k-pad + 38 down to the bench line) with the dining room seen
 * through it (pass-view.svg), and its shelf. In pass mode the hatch plate (PassPlate) slides
 * onto the shelf from the left at the end of the beat (1250–1650 ms). Art paths via withBase()
 * as custom properties (--k-art-*), like GlassTable.
 */
import type { CSSProperties } from 'react';
import type { CompleteLabAnswers, LabAnswers } from './lab-data.ts';
import { PassSign } from './KitchenScene';
import { PassPlate, kitchenArt } from './KitchenTools';

export interface KitchenBackdropProps {
  mode: 'line' | 'pass';
  look?: CompleteLabAnswers | LabAnswers;
  reducedMotion: boolean;
}

export default function KitchenBackdrop({ mode, look }: KitchenBackdropProps) {
  const art = {
    '--k-art-dado': `url("${kitchenArt('dado-mosaic')}")`,
    '--k-art-counter': `url("${kitchenArt('counter-terrazzo')}")`,
  } as CSSProperties;
  return (
    <div className="k-backdrop" data-mode={mode} aria-hidden="true" style={art}>
      <div className="k-backdrop__room">
        <div className="k-backdrop__dado" />
        <div className="k-backdrop__counter" />
        <div className="k-backdrop__sign">
          <PassSign />
        </div>
        <div className="k-backdrop__hatch">
          <img src={kitchenArt('pass-view')} alt="" width={344} height={560} decoding="async" />
        </div>
        <div className="k-backdrop__shelf" />
        {mode === 'pass' && look ? (
          <div className="k-backdrop__plate">
            <PassPlate answers={look} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
