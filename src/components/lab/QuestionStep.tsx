/**
 * QuestionStep (questions group) — one line of the order (lines 1–5): the kitchen's prep card,
 * the panel region on line1…line5. Kitchen spec C.2 (wide), C.3 (compact), C.4 (rows), 0.11,
 * 0.12; Figma Kitchen/Prep card 245:2885 (Line=1 245:2163 … Line=5 245:2827) and frames K1–K5,
 * K1m, P1, P4, P5.
 *
 * Props
 *   field: LabField            which line (cut, red, marinate, method, glaze)
 *   children: ReactNode        the input control RecipeLab composed for this line:
 *                              OptionCard × n (cut, red, method), StepPills (marinate) or
 *                              GlazeControl (glaze). Rendered inside the fieldset.
 *   error: boolean             show "Pick one first" (QUESTION_CONTROLS.error, 揀咗先 aria-hidden)
 *                              in #labIds(field).error (RecipeLab puts that id in the inputs'
 *                              aria-describedby and moves focus to the first option); the
 *                              locked Why? row is not rendered meanwhile (decision 0.12)
 *   writtenNote: string|null   visually hidden START of the legend after a line was written:
 *                              "Line 1 written: Pork belly." (doc 键盘与读屏; no live region)
 *   answered: boolean          an answer is selected; the Why? card unlocks (doc: 选完才能展开)
 *   editing: boolean           this line was opened from read-back, the bill or the slip;
 *                              the Previous line button then reads "Don't change"
 *                              (QUESTION_CONTROLS.cancelEdit), cancels and goes back there
 *   onPrevious(): void         "Previous line" (上一行); line 1 goes back to the seat
 *   reducedMotion: boolean     (motion here is CSS only: the line-to-line crossfade of the
 *                              card's content, colour changes and the chevron)
 *   No `menu` prop: the menu stays at the table (decision 0.11).
 *
 * Structure (DOM order = reading and Tab order):
 *   <div.lab-q.lab-q--{field}>                             the prep card: a flex column, at least
 *                                                          the stage tall on wide screens
 *     <fieldset.lab-q__set>
 *       <legend#lab-q-{field} tabindex=-1 data-lab-focus>  the enamel band, the focus target, named
 *          "[Line 1 written: Pork belly.] Line 2 of 5: Where does the red come from?"
 *          (visible: LINE 2 OF 5 kicker (hidden below 768), the question, aria-hidden 第二行：…)
 *       [p#lab-q-{field}-error "Pick one first."]          above the options, next to where
 *                                                          focus lands (the first option)
 *       <div.lab-q__options>{children}</div>
 *       [WhyCard#lab-q-{field}-why]                        none when WHY[field] is null or while
 *                                                          "Pick one first" shows
 *     </fieldset>
 *     <div.lab-q__footer.lab-bar>  ← Previous line ("Don't change" while editing) |
 *                                  THE one type=submit "Write it down"
 *   The card is a wrapper around the fieldset (a fieldset cannot be a reliable flex container),
 *   so the footer can sit at the card's bottom (margin-top: auto) and stick to the viewport
 *   bottom on wide screens. On compact screens .lab-bar becomes the fixed bottom bar (lab.css).
 *   Never auto-advances.
 */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { QUESTIONS, QUESTION_CONTROLS, WHY, YUE, lineLabel } from './lab-copy.ts';
import { lineOf, type LabField } from './lab-data.ts';
import { ControlLabel, cx, labIds } from './lab-state.ts';
import WhyCard from './WhyCard';

export interface QuestionStepProps {
  field: LabField;
  children: ReactNode;
  error: boolean;
  writtenNote: string | null;
  answered: boolean;
  editing: boolean;
  onPrevious: () => void;
  reducedMotion: boolean;
}

/**
 * Prep cards on screen. RecipeLab keys each step's panel scene, so going from one line to the
 * next unmounts one card and mounts the next in the same commit; while the new card renders,
 * the old one still counts here. Line to line, the card (band, paper, the footer or the phone's
 * bottom bar) stays put and only its content crossfades in; from the seat, read-back or the
 * bill, the whole card fades in with the scene (core's .lab-enter).
 */
let cardsOnScreen = 0;

export default function QuestionStep({ field, children, error, writtenNote, answered, editing, onPrevious }: QuestionStepProps) {
  const [continuing] = useState(() => cardsOnScreen > 0);
  useLayoutEffect(() => {
    cardsOnScreen += 1;
    return () => {
      cardsOnScreen -= 1;
    };
  }, []);
  const ids = labIds(field);
  const facts = WHY[field];
  const question = QUESTIONS[field];
  const line = lineOf(field);
  return (
    <div
      className={cx('lab-q', `lab-q--${field}`, continuing && 'lab-q--continue', editing && 'is-editing', error && 'has-error')}
      data-line={line}
    >
      <fieldset className="lab-q__set">
        <legend id={ids.legend} className="lab-q__legend" tabIndex={-1} data-lab-focus="">
          {writtenNote ? <span className="sr-only">{writtenNote} </span> : null}
          {/* The kicker is set in capitals (t-mono-label); screen readers get the same words in
              sentence case from the hidden copy, so the name is "Line 2 of 5: Where does…". */}
          <span className="lab-q__kicker t-mono-label" aria-hidden="true">
            {lineLabel(line)}
          </span>
          <span className="lab-q__question t-h2">
            <span className="sr-only">{lineLabel(line)}: </span>
            {question.en}
          </span>
          <span className="lab-q__yue t-body-strong" lang={YUE} aria-hidden="true">
            {question.yue}
          </span>
        </legend>

        {error ? (
          <p id={ids.error} className="lab-q__error t-small">
            <span className="lab-q__error-yue" lang={YUE} aria-hidden="true">
              {QUESTION_CONTROLS.error.yue}
            </span>{' '}
            <span className="lab-q__error-en">{QUESTION_CONTROLS.error.en}</span>
          </p>
        ) : null}

        <div className="lab-q__options">{children}</div>

        {facts && !error ? <WhyCard facts={facts} locked={!answered} id={ids.why} className="lab-q__why" /> : null}
      </fieldset>

      <div className="lab-q__footer lab-bar">
        <button type="button" className="lab-btn lab-btn--text lab-q__prev" onClick={onPrevious}>
          <span className="lab-q__arrow" aria-hidden="true">
            ←
          </span>
          <ControlLabel control={editing ? QUESTION_CONTROLS.cancelEdit : QUESTION_CONTROLS.previous} />
        </button>
        <button type="submit" className="lab-btn lab-btn--primary lab-q__submit">
          <ControlLabel control={QUESTION_CONTROLS.writeDown} />
        </button>
      </div>
    </div>
  );
}
