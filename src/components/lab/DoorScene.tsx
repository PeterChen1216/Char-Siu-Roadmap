/**
 * DoorScene (table group) — 门口 · 是日午餐, design spec c.1 / a.16 / a.17. Contract: contracts.md.
 *
 * Props
 *   active: boolean        true on the door step. On EVERY other step RecipeLab still renders
 *                          <DoorScene active={false}>: it then renders only the page's <h1>,
 *                          visually hidden (class "sr-only"), so the page keeps one h1.
 *   recipeCount: number    "Skip the game and see all nine recipes": count from the data
 *   recipesHref: string    withBase('/recipes/') for the skip link
 *   onEnter(): void        "Come in and sit down" (入嚟坐): door ▶ seat
 *   reducedMotion: boolean (the neon's light-up is CSS only; reduced motion: lit at once)
 *
 * The scene is a full-bleed --color-bg-night band (Figma: neon never sits on cream):
 *   text column   kicker, the page's only <h1> (tabIndex -1, data-lab-focus), the intro, the
 *                 enter button (class lab-needs-js: hidden without JS) and the skip link (a
 *                 plain <a>, works without JS), the reduced-motion note (.lab-reduced-only) and
 *                 the basis line for the lunch board (DOOR.fact, EdUHK food03 · Documented)
 *   sign          the neon 「叉燒」 on its night board, hung from two iron brackets; lights once
 *                 (opacity .4 → 1, --lab-dur-neon), never flickers or loops; aria-hidden
 *   shop          a tong lau shopfront corner: the window with char siu hanging
 *                 (public/art/lab/door-window.svg), the metal shutter half down and a mosaic
 *                 pillar; aria-hidden
 *   board         the handwritten 是日午餐 board, clipped on, tilted −2°: Cantonese lines are
 *                 aria-hidden flavour, the English line and the "Our design, not a real shop"
 *                 stamp are read
 * DOM order = reading order (text first); CSS grid areas put the sign on top on phones.
 * Neon tokens appear ONLY in this sign. Server-rendered (the island's first render is the door).
 */
import { useEffect, useState } from 'react';
import { withBase } from '../../lib/site';
import { DOOR, PAGE, SOURCE_COPY, YUE } from './lab-copy.ts';
import { ControlLabel, LabStamp, RichText, cx } from './lab-state.ts';

export interface DoorSceneProps {
  active: boolean;
  recipeCount: number;
  recipesHref: string;
  onEnter: () => void;
  reducedMotion: boolean;
}

/** The sign lights once per page load; later visits to the door find it already lit. */
let neonHasLit = false;

/** The board's Cantonese line without its leading 「是日午餐：」, which the big title already says. */
function boardRest(line: string | undefined): string | null {
  if (!line) return null;
  const prefix = `${DOOR.boardTitle.yue}：`;
  return line.startsWith(prefix) ? line.slice(prefix.length) : line;
}

export default function DoorScene({ active, recipeCount, recipesHref, onEnter }: DoorSceneProps) {
  // Read once at mount: false on the server and on hydration (so the markup matches).
  const [alreadyLit] = useState(() => neonHasLit);
  useEffect(() => {
    if (active) neonHasLit = true;
  }, [active]);

  if (!active) {
    return <h1 className="sr-only">{PAGE.gameTitle.en}</h1>;
  }

  const board = DOOR.boardLine(recipeCount);
  const rest = boardRest(board.yue);
  const fact = DOOR.fact;
  const source = fact.sources[0];
  const bracket = withBase('/art/lab/neon-bracket.svg');

  return (
    <section className="lab-door on-inverse" aria-labelledby="lab-door-title">
      <div className="lab-door__inner">
        <div className="lab-door__text">
          <p className="lab-door__kicker t-mono-label">
            {PAGE.subtitle.en}
            <span lang={YUE} aria-hidden="true">
              {' · '}
              {PAGE.subtitle.yue}
            </span>
          </p>
          <h1 id="lab-door-title" className="lab-door__title t-h1" tabIndex={-1} data-lab-focus="">
            {PAGE.gameTitle.en}{' '}
            <span className="lab-door__title-yue t-h3" lang={YUE} aria-hidden="true">
              {PAGE.gameTitle.yue}
            </span>
          </h1>
          <p className="lab-door__intro t-body">{DOOR.intro.en}</p>
          <div className="lab-door__actions">
            <button type="button" className="lab-btn lab-btn--primary lab-door__enter lab-needs-js" onClick={onEnter}>
              <ControlLabel control={DOOR.enter} />
            </button>
            <a className="lab-btn lab-btn--text lab-door__skip" href={recipesHref}>
              <ControlLabel control={DOOR.skip(recipeCount)} arrow />
            </a>
          </div>
          <p className="lab-door__note t-caption lab-reduced-only">{PAGE.reducedMotion.en}</p>
          <p className="lab-door__basis t-caption">
            <RichText text={fact.text} /> {fact.evidence ? <LabStamp evidence={fact.evidence} /> : null}{' '}
            {source ? (
              <>
                {SOURCE_COPY.source}{' '}
                <a href={source.url}>
                  <RichText text={source.title} />
                </a>
              </>
            ) : null}
          </p>
        </div>

        <div className="lab-door__sign" aria-hidden="true">
          <img className="lab-door__bracket lab-door__bracket--start" src={bracket} alt="" width={28} height={34} />
          <img className="lab-door__bracket lab-door__bracket--end" src={bracket} alt="" width={28} height={34} />
          <div className="lab-door__sign-board">
            <div className={cx('lab-door__tube', alreadyLit && 'is-lit')}>
              <span className="lab-door__neon neon-zh" lang={DOOR.neon.lang}>
                {DOOR.neon.text}
              </span>
            </div>
          </div>
        </div>

        <div className="lab-door__shop" aria-hidden="true">
          <div className="lab-door__window">
            <img src={withBase('/art/lab/door-window.svg')} alt="" width={944} height={456} decoding="async" />
            <span className="lab-door__shutter" />
          </div>
          <span className="lab-door__pillar" />
        </div>

        <div className="lab-door__board">
          <img className="lab-door__clip" src={withBase('/art/lab/icon-clip.svg')} alt="" aria-hidden="true" width={20} height={20} />
          <p className="lab-door__board-title hand" lang={YUE} aria-hidden="true">
            {DOOR.boardTitle.yue}
          </p>
          {rest ? (
            <p className="lab-door__board-yue hand" lang={YUE} aria-hidden="true">
              {rest}
            </p>
          ) : null}
          <p className="lab-door__board-en t-small">{board.en}</p>
          <p className="lab-door__stamp t-mono-label">{DOOR.designStamp}</p>
        </div>
      </div>
    </section>
  );
}
