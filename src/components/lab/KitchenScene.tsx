/**
 * KitchenScene — the back kitchen's workbench in the hero region: one fixed
 * bench, the pork on the chopping board in the middle changing with the answers (Peter's
 * decision 2, 「一张工作台，肉在中间变」). Kitchen spec C.2, C.3, C.5, D.2 (narrow hatch), D.3,
 * D.7, H.3; contracts.md §5. Styles: kitchen.css. Figma frames K1–K6b, K1m, P1–P6b (section N2
 * 236:1742).
 *
 * Props
 *   mode: 'line' | 'pass'
 *   field: LabField | null      the open line (null in the pass)
 *   answers: LabAnswers         the written lines
 *   selection: LabAnswers       the open line's current pick ({ [field]: value }, line 5 defaults
 *                               to 'none'); the pork shows { ...answers, ...selection }
 *   voice?: ReactNode           the kitchen's voice line (<WaiterLine speaker="kitchen" tilt={1}>),
 *                               placed after the h2 inside a .lab-wide-only wrapper (compact
 *                               screens get RecipeLab's caption after the prep card instead)
 *   coats: number               brush coats on line 5 since it opened (0 after every step change)
 *   reducedMotion: boolean
 *   skipToken: number
 *
 * Renders, in the hero region (RecipeLab keys its scene by place, so it persists from line 1
 * through the pass):
 *   .k-scene (position relative, isolation isolate, container k-scene / inline-size, height 100%)
 *     h2.k-sign  sign plate "後廚 BACK KITCHEN" (KITCHEN.heading; the Cantonese aria-hidden
 *                lang zh-HK); visible on wide, .sr-only below 1024
 *     .k-voice.lab-wide-only › {voice}   (max 420 wide)
 *     img.k-flower  the paper-cut 窗花 (aria-hidden; @container k-scene (min-width: 544px), wide only;
 *                   the img is ≈ 109 px so the paper inside the file's shadow padding is 96 px)
 *     .k-wrap (flex 1 1 0, container k-wrap / size)
 *       .k-room (aria-hidden; defines --k-size)
 *         [compact: .k-dado, .k-counter — the band draws its own, aligned to the box's bench line]
 *         .k-bench (square, pointer-events none; box y 360 on the bench line)
 *           img.k-station (station-{method}.svg, x 0–560, y 0–360; none before a method is
 *                          picked or written, none in the pass) — keyed by method, fades in on a
 *                          change (M3)
 *           keyed by mode: <KitchenTools layer="back"/>, <KitchenPork/>, <KitchenTools layer="front"/>
 *         [pass, below 1280: .k-hatch, the narrow pass hatch (120 wide, right edge, down to the
 *          bench line on wide, the band's full height on compact) with its sign plate
 *          「出餐口」 THE PASS and the PassPlate (104 × 45) sliding onto its shelf]
 *   No focusables, no live region. The pork's changes are not announced (the radios speak).
 *   Art paths go through withBase() (img src, and --k-art-* custom properties for the CSS
 *   backgrounds of the compact dado and counter).
 */
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { withBase } from '../../lib/site';
import { KITCHEN, YUE } from './lab-copy.ts';
import type { LabAnswers, LabField } from './lab-data.ts';
import { cx } from './lab-state.ts';
import KitchenPork, { useChanged, type PorkLook } from './KitchenPork';
import KitchenTools, { PassPlate, kitchenArt } from './KitchenTools';

export interface KitchenSceneProps {
  mode: 'line' | 'pass';
  field: LabField | null;
  answers: LabAnswers;
  selection: LabAnswers;
  voice?: ReactNode;
  coats: number;
  reducedMotion: boolean;
  skipToken: number;
}

/** The pass sign's plate (D.2): 「出餐口」 (aria-hidden by the room) then THE PASS. */
export function PassSign({ className }: { className?: string }) {
  return (
    <p className={cx('k-plate-sign', className)}>
      <span className="k-plate-sign__yue" lang={YUE}>
        {KITCHEN.passSign.yue}
      </span>{' '}
      <span className="k-plate-sign__en t-mono-label">{KITCHEN.passSign.en}</span>
    </p>
  );
}

export default function KitchenScene({ mode, field, answers, selection, voice, coats, reducedMotion, skipToken }: KitchenSceneProps) {
  const look: PorkLook = { ...answers, ...selection };
  const method = mode === 'line' ? look.method : undefined;
  const stationChanged = useChanged(method);
  const art = {
    '--k-art-dado': `url("${kitchenArt('dado-mosaic')}")`,
    '--k-art-counter': `url("${kitchenArt('counter-terrazzo')}")`,
  } as CSSProperties;
  return (
    <div className="k-scene" data-mode={mode} style={art}>
      <h2 className="k-sign t-mono-label">
        <span className="k-sign__yue" lang={YUE} aria-hidden="true">
          {KITCHEN.heading.yue}
        </span>{' '}
        {KITCHEN.heading.en}
      </h2>
      {voice ? <div className="k-voice lab-wide-only">{voice}</div> : null}
      <img
        className="k-flower lab-wide-only"
        src={withBase('/art/ornament/window-flower-sage.svg')}
        alt=""
        aria-hidden="true"
        width={109}
        height={109}
        decoding="async"
      />
      <div className="k-wrap">
        <div className="k-room" aria-hidden="true">
          <div className="k-dado" />
          <div className="k-counter" />
          <div className="k-bench">
            {method ? (
              <img
                key={method}
                className={cx('k-station', stationChanged && 'is-swapped')}
                src={kitchenArt(`station-${method}`)}
                alt=""
                width={560}
                height={360}
                decoding="async"
                data-method={method}
              />
            ) : null}
            <Fragment key={mode}>
              <KitchenTools layer="back" field={field} look={look} mode={mode} reducedMotion={reducedMotion} skipToken={skipToken} />
              <KitchenPork look={look} coats={coats} mode={mode} reducedMotion={reducedMotion} skipToken={skipToken} />
              <KitchenTools layer="front" field={field} look={look} mode={mode} reducedMotion={reducedMotion} skipToken={skipToken} />
            </Fragment>
          </div>
          {mode === 'pass' ? (
            <div className="k-hatch">
              <img className="k-hatch__view" src={kitchenArt('pass-view')} alt="" width={344} height={560} decoding="async" />
              <PassSign className="k-plate-sign--stacked k-hatch__sign" />
              <div className="k-hatch__shelf" />
              <div className="k-hatch__plate">
                <PassPlate answers={look} />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
