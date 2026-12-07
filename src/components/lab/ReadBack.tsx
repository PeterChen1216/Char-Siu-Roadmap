/**
 * ReadBack (bill group) — 读返张单 at Table 13, after the pass. Design spec c.6; kitchen spec
 * A.6, C.6, H.2, B.1.9; Figma K7 · Read-back at Table 13. Contract: contracts.md §5.
 *
 * Props
 *   answers: CompleteLabAnswers   all five written lines
 *   onEditLine(field)             a row was pressed: RecipeLab opens only that line in the
 *                                 kitchen and, after "Write it down", comes straight back here
 *                                 (no second pass, kitchen spec 0.3), focus on that row
 *   onConfirm(): void             "That's right" (啱晒): read-back ▶ serve
 *   note?: string | null          the waiter line's visually hidden prefix on arrival from the
 *                                 pass ("Line 5 written: … Chop! Chop! Chop!"); null otherwise
 *   reducedMotion: boolean
 *
 * RecipeLab puts this in the "panel" region and MarksDetails in the "bill" region. No plate at
 * any width: the plate is set down once, at serve (kitchen spec 0.2). Renders:
 * - a visually hidden h2 (READBACK.heading) for heading navigation;
 * - the waiter reading the slip back (READBACK.waiter(answers): our own writing, it changes with
 *   the answers; its Cantonese line is null when a term is 待查, then English only), the step's
 *   focus target, with `note` as its hidden prefix;
 * - the enlarged <OrderSlip mode="readback"> (slip-glaze group: the pencilled 「× 例牌」 head and
 *   every written row a Change button with data-lab-row);
 * - "That's right" inside a .lab-bar: the fixed bottom bar on compact screens; on wide screens a
 *   footer stuck to the bottom of the viewport (B.1.9, Figma K7), so the button, the waiter line
 *   and all five Change rows are on screen together on arrival;
 * - READBACK.fact (the slip under the glass: HONGKONGUIDE 2020 · Reported, single source), last.
 *
 * 啱晒 (doc 动效): the slip slides away under the glass edge in 400 ms (its shadow switches to the
 * pressed shadow at the start; only transform and opacity animate), and then
 * onConfirm() runs; reduced motion: a 150 ms fade. The motion is a CSS animation; its
 * animationend (or a fallback timer a little longer than the motion) confirms. A second press, a
 * click anywhere on the scene or Enter / Space skips to the end at once. Rows cannot be pressed
 * while the slip is sliding.
 */
import { useCallback, useEffect, useRef, useState, type AnimationEvent, type KeyboardEvent } from 'react';
import { READBACK } from './lab-copy.ts';
import type { CompleteLabAnswers, LabField } from './lab-data.ts';
import { ControlLabel, LAB_MOTION, cx } from './lab-state.ts';
import OrderSlip from './OrderSlip';
import WaiterLine from './WaiterLine';
import WhyCard from './WhyCard';

export interface ReadBackProps {
  answers: CompleteLabAnswers;
  onEditLine: (field: LabField) => void;
  onConfirm: () => void;
  note?: string | null;
  reducedMotion: boolean;
}

/** Extra time before the fallback timer confirms, so animationend normally wins. */
const FALLBACK_SLACK_MS = 120;

export default function ReadBack({ answers, onEditLine, onConfirm, note = null, reducedMotion }: ReadBackProps) {
  const line = READBACK.waiter(answers);
  const [pressing, setPressing] = useState(false);
  const confirmed = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const finish = useCallback(() => {
    if (confirmed.current) return;
    confirmed.current = true;
    window.clearTimeout(timer.current);
    onConfirm();
  }, [onConfirm]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const press = () => {
    if (pressing) {
      finish();
      return;
    }
    setPressing(true);
    const ms = reducedMotion ? LAB_MOTION.reducedFade : LAB_MOTION.press;
    timer.current = window.setTimeout(finish, ms + FALLBACK_SLACK_MS);
  };

  const onSlipAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (pressing && event.target === event.currentTarget) finish();
  };
  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    if (pressing && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      finish();
    }
  };

  return (
    <div
      className={cx('lab-readback', pressing && 'is-pressing')}
      onPointerDownCapture={pressing ? finish : undefined}
      onKeyDownCapture={onKeyDownCapture}
    >
      <h2 className="sr-only">{READBACK.heading}</h2>
      <WaiterLine en={line.en} yue={line.yue} note={note} focusTarget className="lab-readback__waiter" />
      <div className="lab-readback__slip" onAnimationEnd={onSlipAnimationEnd} inert={pressing}>
        <OrderSlip mode="readback" answers={answers} onEditLine={onEditLine} reducedMotion={reducedMotion} />
      </div>
      <div className="lab-readback__bar lab-bar">
        <button type="button" className="lab-btn lab-btn--primary lab-btn--block lab-readback__confirm" onClick={press}>
          <ControlLabel control={READBACK.confirm} />
        </button>
      </div>
      <WhyCard facts={[READBACK.fact]} className="lab-readback__why" />
    </div>
  );
}
