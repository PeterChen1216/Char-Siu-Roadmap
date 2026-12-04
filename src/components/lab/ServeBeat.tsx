/**
 * ServeBeat (bill group) — 叉燒到！ the plate is set down on the glass at Table 13. Kitchen spec
 * A.3, C.6, D.9, H.1 M7 (design spec c.7 / a.18 without the board and the cleaver: the chop
 * now happens in the back kitchen, at the pass). Contract: contracts.md §5.
 *
 * Props
 *   answers: CompleteLabAnswers   only for the meat colour (line 2, red) and shine (line 5,
 *                                 glaze), through trayVars(); the picture is the same for
 *                                 every result (it never reveals the result)
 *   onCheck(): void               "Check, please!" (伙記，埋單！): serve ▶ bill
 *   reducedMotion: boolean        CSS handles motion; the class only mirrors it for styling
 *   skipToken: number             bumps when the player clicks / presses to skip; RecipeLab's
 *                                 Element.getAnimations().finish() already ends the CSS drop,
 *                                 and a changed token also switches every animation off here
 *
 * The beat (doc: 碟子放到玻璃桌上 + 「叉燒到！」): the waiter says "Char siu's here!" (the step's
 * focus target, at the top of the scene) and the plate of char siu on rice drops onto the glass
 * from 24 px above in 350 ms (--lab-drop, --lab-dur-drop). It lands once, here: the read-back
 * before it has no plate (kitchen spec 0.2). Reduced motion: the plate just appears with the
 * scene's 150 ms fade. The drop is a CSS animation (bill.css), so a skip finishes it.
 *
 * Art (aria-hidden): <ServePlate> (top view, design spec a.18, Figma Table/Serve plate 241:2174)
 * and, on wide screens only, the milk tea and the chopsticks lying on the glass (Figma K8). No
 * board, no cleaver, no chop here. Food colours only through the --color-food-* tokens.
 *
 * Layout (Figma K8 · Serve at Table 13, 1440 × 789): RecipeLab puts this in the "panel" region,
 * which spans the centre AND right columns on wide screens. Centre column: the waiter line
 * (top), the plate (260 × 260, centred, y 236), the milk tea and the chopsticks below it, to its
 * right. Right column: "Check, please!" and SERVE.fact, level with the plate, where the bill will
 * land. Phones: line, plate (200 × 200, centred), button, fact.
 */
import { useState } from 'react';
import { withBase } from '../../lib/site';
import { SERVE } from './lab-copy.ts';
import type { CompleteLabAnswers } from './lab-data.ts';
import { ControlLabel, cx } from './lab-state.ts';
import { trayVars } from './glaze-colours.ts';
import WaiterLine from './WaiterLine';
import WhyCard from './WhyCard';

export interface ServeBeatProps {
  answers: CompleteLabAnswers;
  onCheck: () => void;
  reducedMotion: boolean;
  skipToken: number;
}

export interface ServePlateProps {
  answers: CompleteLabAnswers;
  /** Drop onto the glass from 24 px above (350 ms) when it mounts. */
  arriving?: boolean;
  className?: string;
}

/* ---- the plate (design spec a.18, viewBox 0 0 260 260) ---- */
const GRAINS: readonly [number, number, number][] = [
  [72, 92, 20],
  [96, 70, -30],
  [150, 64, 10],
  [186, 86, 40],
  [204, 120, -10],
  [196, 168, 25],
  [166, 196, -35],
  [124, 204, 5],
  [84, 188, 30],
  [60, 150, -20],
  [58, 118, 45],
  [118, 52, -5],
];
const SLICES = [0, 1, 2, 3, 4, 5];
const SLICE = { w: 34, h: 92, step: 26 };
const SLICES_LEFT = 130 - (SLICE.step * (SLICES.length - 1) + SLICE.w) / 2;

/**
 * The plate of char siu on rice, top view (design spec a.18; Figma Table/Serve plate 241:2174).
 * Meat colour, shine and charred edges come from trayVars(glaze, red) on its own root (one
 * mapping from answers to food colours, in glaze-colours.ts), so it renders the same wherever it
 * is used. aria-hidden.
 */
export function ServePlate({ answers, arriving = false, className }: ServePlateProps) {
  return (
    <svg
      className={cx('lab-serve-plate', arriving && 'is-arriving', className)}
      viewBox="0 0 260 260"
      width="260"
      height="260"
      aria-hidden="true"
      focusable="false"
      style={trayVars(answers.glaze, answers.red)}
    >
      <circle className="lab-plate" cx="130" cy="130" r="124" />
      <circle className="lab-plate__rim" cx="130" cy="130" r="104" />
      <circle className="lab-plate__rice" cx="130" cy="130" r="84" />
      {GRAINS.map(([x, y, turn], i) => (
        <rect key={i} className="lab-plate__grain" x={x - 3} y={y - 1.5} width="6" height="3" rx="1.5" transform={`rotate(${turn} ${x} ${y})`} />
      ))}
      <g transform="rotate(-12 130 130)">
        {SLICES.map((i) => {
          const x = SLICES_LEFT + i * SLICE.step;
          const y = 130 - SLICE.h / 2;
          return (
            <g key={i}>
              <rect className="lab-food-meat" x={x} y={y} width={SLICE.w} height={SLICE.h} rx="8" />
              <rect className="lab-food-inside" x={x + 6} y={y + 6} width={SLICE.w - 12} height={SLICE.h - 12} rx="5" />
              <path className="lab-food-fat lab-food-fat--plate" d={`M${x + 7} ${y + 40}q${(SLICE.w - 14) / 2} 5 ${SLICE.w - 14} 0`} />
              <rect className="lab-food-shine lab-food-shine--plate" x={x + 8} y={y + 16} width="4" height="60" rx="2" />
              <rect className="lab-food-char" x={x} y={y} width={SLICE.w} height={SLICE.h} rx="8" />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

export default function ServeBeat({ answers, onCheck, reducedMotion, skipToken }: ServeBeatProps) {
  // The token this beat started with; any later value means "skip to the end".
  const [startToken] = useState(skipToken);
  const skipped = skipToken !== startToken;

  return (
    <div className={cx('lab-serve', skipped && 'is-done', reducedMotion && 'is-reduced')}>
      <WaiterLine en={SERVE.arrive.en} yue={SERVE.arrive.yue} focusTarget className="lab-serve__line" />

      <div className="lab-serve__stage" aria-hidden="true">
        <ServePlate answers={answers} arriving className="lab-serve__plate" />
        <img className="lab-serve__tea" src={withBase('/art/lab/milk-tea-top.svg')} alt="" width={242} height={242} />
        <img className="lab-serve__sticks" src={withBase('/art/lab/chopsticks.svg')} alt="" width={186} height={302} />
      </div>

      <div className="lab-serve__aside">
        <button type="button" className="lab-btn lab-btn--primary lab-serve__check" onClick={onCheck}>
          <ControlLabel control={SERVE.checkPlease} />
        </button>
        <WhyCard facts={[SERVE.fact]} className="lab-serve__why" />
      </div>
    </div>
  );
}
