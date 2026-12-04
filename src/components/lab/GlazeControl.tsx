/**
 * GlazeControl (slip-glaze group) — line 5 in the back kitchen: the glaze meter, the brush and
 * Wipe it off (doc 第五行 · 扫麦芽糖, 输入方式, 键盘与读屏), design spec a.8, kitchen spec C.2 /
 * G.2 (Figma Kitchen/Prep card Line=5 245:2827). Contract: contracts.md §5. Styles: glaze.css.
 * The tray is gone: the pork on the kitchen board shows the glaze (KitchenPork reads the line's
 * selection, and RecipeLab counts `onCoat` to play the hero's brush sweep).
 *
 * Props
 *   value: Glaze                 controlled by RecipeLab (selectionFor: starts at 'none', a valid answer)
 *   onSelect(value: string)      a new level (brush, wipe, meter key or a clicked level)
 *   announce(message: string)    the polite status region: GLAZE.status[level] after each coat,
 *                                GLAZE.wiped after a wipe (the wipe resets the brush's coat
 *                                count; decision 0.14)
 *   onCoat?()                    once per coat the brush applies (click, tap, Enter, each held
 *                                repeat, Space); never for the meter, never for Wipe, never at
 *                                charred where the brush adds nothing (RecipeLab: the hero sweep)
 *   describedBy?: string         the error id (never shown on line 5; kept on the meter)
 *   reducedMotion: boolean       (no motion of its own: the meter's fill transition is CSS)
 *   skipToken: number            (RecipeLab's skip finishes the meter's CSS transition itself)
 *
 * Renders <input type="hidden" name="glaze" value={value}> (the form builds the URL from it).
 *
 * Brush = native <button type="button">:
 *   - click / tap / Enter = one coat (a held Enter's auto-repeat is ignored);
 *   - pointer (mouse, pen, finger): the press shows the held look and the coat lands on release
 *     (the click), so a press that slides off the button brushes nothing (WCAG
 *     2.5.2); held for LAB_MOTION.brushRepeat (600 ms) it brushes one coat, then one more
 *     every 600 ms while held, and the trailing click is dropped; it stops on pointerup /
 *     pointercancel / pointerleave (and blur). A scroll that starts on the button brushes nothing.
 *   - held Space = one coat at once, then one every 600 ms; e.repeat is ignored; keyup stops;
 *   - at charred the brush stays enabled and does nothing more (no failure state).
 *   Each coat goes to the status region (GLAZE.status[level]); repeats that change nothing are
 *   silent, a fresh press at charred says it again. Holding is only a shortcut for tapping.
 * Meter (Figma Lab/Glaze meter 55:3078 adapted, no CLASSIC mark) = role="slider",
 *   aria-valuemin 0, aria-valuemax 3, aria-valuenow, aria-valuetext = the level's English label;
 *   ←↓ −1, →↑ +1, PageDown / PageUp the same, Home none, End charred; each of the four levels can
 *   be clicked directly (pointer targets inside the slider, which is focusable itself). The slider
 *   never announces through the status region: its aria-valuetext does.
 * Wipe (抹走) returns to none.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GLAZE, YUE } from './lab-copy.ts';
import { GLAZES, LAB_OPTIONS, type Glaze } from './lab-data.ts';
import { ControlLabel, LAB_MOTION, cx, labIds } from './lab-state.ts';

export interface GlazeControlProps {
  value: Glaze;
  onSelect: (value: string) => void;
  announce: (message: string) => void;
  onCoat?: () => void;
  describedBy?: string;
  reducedMotion: boolean;
  skipToken: number;
}

const LAST = GLAZES.length - 1;

export default function GlazeControl({ value, onSelect, announce, onCoat, describedBy }: GlazeControlProps) {
  const [held, setHeld] = useState(false);
  /** The level as this control last set it (the parent re-renders after each onSelect). */
  const levelRef = useRef<Glaze>(value);
  const timer = useRef<number | undefined>(undefined);
  const holding = useRef<'pointer' | 'space' | null>(null);
  /** This pointer press already brushed (a held repeat): its trailing click must not add another. */
  const pressCoated = useRef(false);
  const ignoreClickUntil = useRef(0);

  levelRef.current = value;
  const index = Math.max(0, GLAZES.indexOf(value));
  const ids = labIds('glaze');
  const brushHintId = `${ids.hint}-brush`;

  // ---- brushing ---------------------------------------------------------
  /** One coat. `fresh` = a new press (not a hold repeat): only then is "charred" said again. */
  const coat = (fresh: boolean): void => {
    const i = GLAZES.indexOf(levelRef.current);
    if (i >= LAST) {
      if (fresh) announce(GLAZE.status.charred);
      return;
    }
    const next = GLAZES[i + 1];
    levelRef.current = next;
    onSelect(next);
    onCoat?.();
    announce(GLAZE.status[next]);
  };

  /** Stop a held brush. `released`: a pointer let go on the button, so a click follows. */
  const stopHold = (released = false) => {
    if (timer.current !== undefined) window.clearInterval(timer.current);
    timer.current = undefined;
    if (released && holding.current === 'pointer' && pressCoated.current) {
      // The click that follows this release belongs to the press that already brushed.
      ignoreClickUntil.current = performance.now() + LAB_MOTION.brushRepeat;
    }
    holding.current = null;
    pressCoated.current = false;
    setHeld(false);
  };

  const startHold = (by: 'pointer' | 'space') => {
    if (timer.current !== undefined) window.clearInterval(timer.current);
    holding.current = by;
    setHeld(true);
    timer.current = window.setInterval(() => {
      // A pointer hold's first repeat is its first coat: a fresh press for the charred message.
      const first = holding.current === 'pointer' && !pressCoated.current;
      if (holding.current === 'pointer') pressCoated.current = true;
      coat(first);
    }, LAB_MOTION.brushRepeat);
  };

  useEffect(() => () => window.clearInterval(timer.current), []);

  const onBrushPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    // Every pointer type waits: the click on release brushes one coat, a hold brushes from
    // 600 ms on. Sliding off before either cancels the press.
    pressCoated.current = false;
    startHold('pointer');
  };
  const onBrushPointerUp = () => {
    if (holding.current === 'pointer') stopHold(true);
  };
  const onBrushPointerGone = () => {
    if (holding.current === 'pointer') stopHold();
  };
  const onBrushClick = () => {
    // Dropped: the click after a pointer hold that already brushed, or the click some browsers
    // still fire on keyup after a held Space. Every other click (tap, mouse, Enter, assistive
    // tech) brushes one coat.
    if (performance.now() < ignoreClickUntil.current) {
      ignoreClickUntil.current = 0;
      return;
    }
    coat(true);
  };
  const onBrushKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' && e.repeat) {
      e.preventDefault(); // one coat per Enter press, not the auto-repeat
      return;
    }
    if (e.key !== ' ') return;
    e.preventDefault(); // no page scroll, no native Space activation
    if (e.repeat || holding.current === 'space') return;
    coat(true);
    startHold('space');
  };
  const onBrushKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ') return;
    e.preventDefault();
    if (holding.current === 'space') {
      stopHold();
      ignoreClickUntil.current = performance.now() + 100;
    }
  };

  // The wipe keeps its status message: it resets the coat count the brush announces
  // (decision 0.14; documented in contracts.md §1 and design-system.md).
  const wipe = () => {
    stopHold();
    levelRef.current = 'none';
    if (value !== 'none') onSelect('none');
    announce(GLAZE.wiped);
  };

  // ---- the meter ---------------------------------------------------------
  const set = (next: number) => {
    const level = GLAZES[Math.max(0, Math.min(LAST, next))];
    levelRef.current = level;
    if (level !== value) onSelect(level);
  };
  const onMeterKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, PageDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 1 };
    if (e.key in step) set(index + step[e.key]);
    else if (e.key === 'Home') set(0);
    else if (e.key === 'End') set(LAST);
    else return;
    e.preventDefault();
  };

  const current = LAB_OPTIONS.glaze[index];

  return (
    <div className="lab-glaze">
      <input type="hidden" name="glaze" value={value} />

      <div className="lab-meter">
        <div className="lab-meter__head" aria-hidden="true">
          <span className="lab-meter__name t-ui">{GLAZE.meter.label}</span>
          <span className="lab-meter__now t-body-strong">{current.label}</span>
        </div>
        <div
          className="lab-meter__slider"
          role="slider"
          tabIndex={0}
          aria-label={GLAZE.meter.label}
          aria-valuemin={0}
          aria-valuemax={LAST}
          aria-valuenow={index}
          aria-valuetext={current.label}
          aria-describedby={cx(ids.hint, describedBy) || undefined}
          data-level={value}
          onKeyDown={onMeterKey}
        >
          <span className="lab-meter__bar">
            <span className="lab-meter__fill" />
          </span>
          <span className="lab-meter__levels">
            {LAB_OPTIONS.glaze.map((option, i) => (
              <span
                key={option.slug}
                className={cx('lab-meter__level', i === index && 'is-current')}
                data-level={option.slug}
                onClick={() => set(i)}
              >
                {option.zh && (
                  <span className="lab-meter__zh t-small" lang={YUE} aria-hidden="true">
                    {option.zh.text}
                  </span>
                )}
                <span className="lab-meter__en t-small">{option.label}</span>
              </span>
            ))}
          </span>
        </div>
        <p id={ids.hint} className="sr-only">
          {GLAZE.meterKeys}
        </p>
      </div>

      <div className="lab-glaze__actions">
        <button
          type="button"
          className={cx('lab-btn lab-btn--secondary lab-btn--lg lab-brush', held && 'is-held')}
          aria-describedby={brushHintId}
          onPointerDown={onBrushPointerDown}
          onPointerUp={onBrushPointerUp}
          onPointerCancel={onBrushPointerGone}
          onPointerLeave={onBrushPointerGone}
          onClick={onBrushClick}
          onKeyDown={onBrushKeyDown}
          onKeyUp={onBrushKeyUp}
          onBlur={() => stopHold()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <ControlLabel control={GLAZE.brush} />
        </button>
        <button type="button" className="lab-btn lab-btn--text lab-wipe" onClick={wipe}>
          <ControlLabel control={GLAZE.wipe} />
        </button>
      </div>
      <p className="lab-glaze__hint t-caption" aria-hidden="true">
        {GLAZE.brushHint}
      </p>
      <p id={brushHintId} className="sr-only">
        {GLAZE.brushKeys}
      </p>
    </div>
  );
}
