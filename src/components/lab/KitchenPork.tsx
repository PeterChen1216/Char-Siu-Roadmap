/**
 * KitchenPork — the piece of pork on the chopping board in the middle of the
 * back kitchen's workbench. Kitchen spec D.3, D.4, H.1 (M3, M4, M5); contracts.md §5. Styles:
 * kitchen.css. Figma: Kitchen/Board 238:1835, Kitchen/Pork 239:3662 (28 variants + Slices),
 * Kitchen/Pork placeholder 238:1840, Kitchen/Pork mini 238:1894, Kitchen/Roast paper 238:1845
 * (section N2 236:1742). The path data below is copied from the Figma raw exports (560-box
 * units), not drawn by hand.
 *
 * Default export
 *   <KitchenPork look coats mode reducedMotion skipToken />
 *     look: PorkLook          { ...answers, ...selection } (RecipeLab via KitchenScene): what the
 *                             piece on the board shows. "Glaze shown" = look.glaze is set (written,
 *                             or line 5 open, where it defaults to 'none').
 *     coats: number           brush coats applied on line 5 since the line opened; the brush sweep
 *                             element exists only while coats > 0 and is keyed by coats (H.1 M4)
 *     mode: 'line' | 'pass'   'pass' plays the chop (the board shakes on each of three hits, the
 *                             slice lines appear 1–2, 3–4, 5, then the piece fades out while the
 *                             plate drops in) as CSS keyframes that end at LAB_MOTION.passTotal
 *     reducedMotion: boolean  (the CSS reads the media query; kept for the contract)
 *     skipToken: number       captured at mount (useState(skipToken), as ServeBeat does);
 *                             KitchenScene keys the pass subtree by mode, so it is re-captured
 *                             when the pass starts; a changed token in the pass sets
 *                             data-skipped, which drops every animation to its end state
 *   Renders an aria-hidden inline <svg viewBox="0 0 560 560"> (the bench box): the board, the
 *   assemble line's roast-shop paper, the pork's <g> and the brush sweep. The pork's <g> (not the
 *   <svg>) carries data-k-pork plus data-cut / data-red / data-marinate / data-method /
 *   data-glaze (the shown values, empty when unknown) for QA; the board, the paper and the brush
 *   sit outside it, so its box is the piece alone. Layers in draw order, class .k-pork__<layer>:
 *   shadow, body, tint, front, dark, fat, sheen, crust, shine, gloss, char, hook, slices, then
 *   the brush (D.4; 'front' is the Figma fix layer: the front band darkens with the tint).
 *   Before a cut is picked the piece is the dashed "board is waiting" outline. Only one piece of
 *   char siu is ever drawn (decision 0.20). Strokes keep their CSS width at every scale
 *   (vector-effect: non-scaling-stroke, kitchen.css).
 *
 * Named exports
 *   type PorkLook = Partial<CompleteLabAnswers>
 *   porkVars(look): CSSProperties   --k-meat, --k-tint, --k-sheen, --k-gloss, --k-dark, --k-crust,
 *                                   --lab-shine, --lab-char (D.4 table; meatColour / GLAZE_SHINE
 *                                   from glaze-colours.ts). PassPlate sets it on its own root.
 *   PorkMini({ cut })               raw top face + fat of one cut, drawn natively at 56 × 32
 *                                   (OptionArt on line 1)
 */
import { useId, useState, type CSSProperties } from 'react';
import type { CompleteLabAnswers, Cut, Method } from './lab-data.ts';
import { cx } from './lab-state.ts';
import { GLAZE_SHINE, meatColour } from './glaze-colours.ts';

export type PorkLook = Partial<CompleteLabAnswers>;

export interface KitchenPorkProps {
  look: PorkLook;
  coats: number;
  mode: 'line' | 'pass';
  reducedMotion: boolean;
  skipToken: number;
}

/** Crust opacity per method (D.4); pan-fry is drawn on the bottom edge only. */
const CRUST: Record<Method, number> = {
  'hang-roast': 0.5,
  'oven-roast': 0.5,
  bake: 0.4,
  assemble: 0.5,
  'pan-fry': 0.7,
  simmer: 0,
  braise: 0,
};

/** The CSS variables the pork layers read (kitchen spec D.4). */
export function porkVars(look: PorkLook): CSSProperties {
  const { red, marinate, method, glaze } = look;
  const glazed = glaze === 'glossy' || glaze === 'charred';
  // One thin coat must show on the board too (B.1.8 a): the sheen and the widened highlight at
  // .3, on top of GLAZE_SHINE's .35 shine. Only the kitchen pork: the plates keep GLAZE_SHINE (K).
  const light = glaze === 'light' ? 0.3 : 0;
  const sheen = Math.max(marinate !== undefined && marinate !== '0h' && method === undefined ? 0.3 : 0, glazed ? 0.6 : light);
  const { shine, char } = glaze !== undefined ? GLAZE_SHINE[glaze] : { shine: 0, char: 0 };
  const vars: Record<string, string | number> = {
    '--k-tint': red === undefined ? 0 : method === undefined ? 0.7 : 1,
    '--k-sheen': sheen,
    '--k-gloss': glazed ? 1 : light,
    '--k-dark': method === 'simmer' ? 0.3 : method === 'braise' ? 0.35 : 0,
    '--k-crust': method !== undefined ? CRUST[method] : 0,
    '--lab-shine': shine,
    '--lab-char': char,
  };
  if (red !== undefined) vars['--k-meat'] = meatColour(red);
  return vars as CSSProperties;
}

// ---------------------------------------------------------------------------
// Art data (Figma raw exports, 560-box units)
// ---------------------------------------------------------------------------

/** One fat stroke: [path, keyline width (raw-edge), fat width]. */
type FatStroke = readonly [d: string, keyline: number, width: number];

interface CutArt {
  shadow: string;
  /** the front face: the slab's thickness */
  front: string;
  top: string;
  fat: readonly FatStroke[];
  sheen: readonly string[];
  /** the long and the short highlight (lenses) */
  shine: readonly string[];
  /** the long highlight widened */
  gloss: string;
  /** six char spots, three per end */
  dots: readonly string[];
  hook: string;
  /** five cut lines, left to right */
  slices: readonly string[];
}

interface MiniArt {
  front: string;
  top: string;
  fat: readonly FatStroke[];
}

/** Pan-fry browns the bottom only: the crust layer is clipped above the piece's middle (D.4). */
const HALF: Record<Cut, number> = { collar: 372, belly: 379, shoulder: 380, tenderloin: 396 };

/** The brush band (Figma layer brush-band), swept across the piece and clipped to it. */
const BRUSH_BAND = 'M307 297H347L292 447H252Z';

/**
 * True once `value` has changed since the component mounted. A keyed child that reads it fades
 * in on every later swap (M3) but not when the bench first appears. Shared with KitchenScene
 * and KitchenTools.
 */
export function useChanged(value: unknown): boolean {
  const [seen, setSeen] = useState({ value, changed: false });
  if (!Object.is(seen.value, value)) {
    const next = { value, changed: true };
    setSeen(next);
    return true;
  }
  return seen.changed;
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function FatLayer({ fat }: { fat: readonly FatStroke[] }) {
  return (
    <>
      {fat.map(([d, keyline, width]) => (
        <g key={d}>
          <path className="k-fat__key" d={d} strokeWidth={keyline} />
          <path className="k-fat__fat" d={d} strokeWidth={width} />
        </g>
      ))}
    </>
  );
}

/** Line 1 option art: the raw top face and fat of one cut, drawn natively at 56 × 32. */
export function PorkMini({ cut }: { cut: Cut }) {
  const art = MINI_ART[cut];
  return (
    <svg className="k-pork-mini" data-cut={cut} width={56} height={32} viewBox="0 0 56 32" aria-hidden="true" focusable="false">
      <path className="k-pork-mini__front" d={art.front} />
      <path className="k-pork-mini__top" d={art.top} />
      <FatLayer fat={art.fat} />
    </svg>
  );
}

/** The chopping block in 3/4 view (D.3, Kitchen/Board 238:1835). */
function Board() {
  return (
    <g className="k-board">
      <path className="k-board__shadow" d={BOARD.shadow} />
      <path className="k-board__under" d={BOARD.bottom} />
      <path className="k-board__under" d={BOARD.side} />
      <g className="k-board__grain">
        {BOARD.grain.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path className="k-board__top" d={BOARD.top} />
      <g className="k-board__rings">
        {BOARD.rings.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </g>
  );
}

/** Every layer of one cut (D.4). */
function PieceLayers({ cut, method, lowClip }: { cut: Cut; method: Method | undefined; lowClip: string }) {
  const art = CUT_ART[cut];
  return (
    <>
      <path className="k-pork__shadow" d={art.shadow} />
      <g className="k-pork__body">
        <path className="k-pork__front-face" d={art.front} />
        <path className="k-pork__top-face" d={art.top} />
      </g>
      <g className="k-pork__tint">
        <path d={art.front} />
        <path d={art.top} />
      </g>
      <g className="k-pork__front">
        <path d={art.front} />
      </g>
      <g className="k-pork__dark">
        <path d={art.front} />
        <path d={art.top} />
      </g>
      <g className="k-pork__fat">
        <FatLayer fat={art.fat} />
      </g>
      <g className="k-pork__sheen">
        {art.sheen.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="k-pork__crust" clipPath={method === 'pan-fry' ? `url(#${lowClip})` : undefined}>
        <path className="k-pork__crust-band" d={art.front} />
        <path className="k-pork__crust-line" d={art.front} />
        <path className="k-pork__crust-line" d={art.top} />
      </g>
      <g className="k-pork__shine">
        {art.shine.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="k-pork__gloss">
        <path d={art.gloss} />
      </g>
      <g className="k-pork__char">
        <path className="k-pork__char-line" d={art.front} />
        <path className="k-pork__char-line" d={art.top} />
        {art.dots.map((d) => (
          <path key={d} className="k-pork__char-dot" d={d} />
        ))}
      </g>
      {method === 'hang-roast' ? (
        <g className="k-pork__hook">
          <path d={art.hook} />
        </g>
      ) : null}
      <g className="k-pork__slices">
        {art.slices.map((d, i) => (
          <path key={d} className={`k-pork__slice k-pork__slice--${i < 2 ? 'a' : i < 4 ? 'b' : 'c'}`} d={d} />
        ))}
      </g>
    </>
  );
}

export default function KitchenPork({ look, coats, mode, skipToken }: KitchenPorkProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const lowClip = `k-pork-low-${uid}`;
  const pieceClip = `k-pork-clip-${uid}`;
  // Skip: captured when this subtree mounts (KitchenScene keys it by mode).
  const [startToken] = useState(skipToken);
  const skipped = mode === 'pass' && skipToken !== startToken;
  // The piece fades in only when the cut changes while the bench is on screen, never when the
  // bench (or the pass subtree) mounts.
  const swapped = useChanged(look.cut);
  const cut = look.cut;
  const art = cut ? CUT_ART[cut] : null;
  return (
    <svg
      className="k-pork"
      data-mode={mode}
      data-skipped={skipped ? '' : undefined}
      viewBox="0 0 560 560"
      aria-hidden="true"
      focusable="false"
      style={porkVars(look)}
    >
      {cut ? (
        <defs>
          <clipPath id={lowClip}>
            <rect x={0} y={HALF[cut]} width={560} height={560 - HALF[cut]} />
          </clipPath>
          <clipPath id={pieceClip}>
            <path d={CUT_ART[cut].top} />
            <path d={CUT_ART[cut].front} />
          </clipPath>
        </defs>
      ) : null}
      <g className="k-pork__stage">
        <Board />
        {look.method === 'assemble' ? (
          <g className="k-roast-paper">
            <path className="k-roast-paper__sheet" d={ROAST_PAPER[0]} />
            <path className="k-roast-paper__fold" d={ROAST_PAPER[1]} />
          </g>
        ) : null}
        <g
          key={cut ?? 'none'}
          className={cx('k-pork__piece', swapped && 'is-swapped')}
          data-k-pork=""
          data-cut={look.cut ?? ''}
          data-red={look.red ?? ''}
          data-marinate={look.marinate ?? ''}
          data-method={look.method ?? ''}
          data-glaze={look.glaze ?? ''}
        >
          {cut ? (
            <PieceLayers cut={cut} method={look.method} lowClip={lowClip} />
          ) : (
            <g className="k-pork__placeholder">
              {PLACEHOLDER.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
          )}
        </g>
        {art && mode === 'line' && coats > 0 ? (
          <g className="k-pork__brush" clipPath={`url(#${pieceClip})`}>
            <path key={coats} className="k-pork__brush-band" d={BRUSH_BAND} />
          </g>
        ) : null}
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Path data, copied from the Figma exports (pork-*.svg, pork-mini-*.svg, board.svg,
// pork-placeholder.svg, roast-paper.svg)
// ---------------------------------------------------------------------------

const CUT_ART: Record<Cut, CutArt> = {
  collar: {
    shadow: 'M280 432C378.307 432 458 429.761 458 427C458 424.239 378.307 422 280 422C181.693 422 102 424.239 102 427C102 429.761 181.693 432 280 432Z',
    front: 'M110 368C110 379.67 114.636 390.861 122.887 399.113C131.139 407.364 142.331 412 154 412H406C417.67 412 428.861 407.364 437.113 399.113C445.364 390.861 450 379.67 450 368V388C450 399.67 445.364 410.861 437.113 419.113C428.861 427.364 417.67 432 406 432H154C142.331 432 131.139 427.364 122.887 419.113C114.636 410.861 110 399.67 110 388V368Z',
    top: 'M154 312H406C417.67 312 428.861 316.636 437.113 324.887C445.364 333.139 450 344.33 450 356V368C450 379.67 445.364 390.861 437.113 399.113C428.861 407.364 417.67 412 406 412H154C142.331 412 131.139 407.364 122.887 399.113C114.636 390.861 110 379.67 110 368V356C110 344.33 114.636 333.139 122.887 324.887C131.139 316.636 142.331 312 154 312Z',
    fat: [
      ['M150 334C155.333 332 160.667 332 166 334C171.333 336 176.667 336 182 334C187.333 332 192.667 332 198 334C203.333 336 208.667 336 214 334', 4, 2],
      ['M236 344C243.333 342 250.667 342 258 344C265.333 346 272.667 346 280 344C287.333 342 294.667 342 302 344C309.333 346 316.667 346 324 344', 4, 2],
      ['M168 366C174 364 180 364 186 366C192 368 198 368 204 366C210 364 216 364 222 366C228 368 234 368 240 366', 4, 2],
      ['M286 382C294 380 302 380 310 382C318 384 326 384 334 382C342 380 350 380 358 382C366 384 374 384 382 382', 4, 2],
      ['M380 358C386.667 356 393.333 356 400 358C406.667 360 413.333 360 420 358', 4, 2],
    ],
    sheen: [
      'M191.5 348H162.5C161.119 348 160 349.119 160 350.5C160 351.881 161.119 353 162.5 353H191.5C192.881 353 194 351.881 194 350.5C194 349.119 192.881 348 191.5 348Z',
      'M283.5 394H254.5C253.119 394 252 395.119 252 396.5C252 397.881 253.119 399 254.5 399H283.5C284.881 399 286 397.881 286 396.5C286 395.119 284.881 394 283.5 394Z',
      'M399.5 392H374.5C373.119 392 372 393.119 372 394.5C372 395.881 373.119 397 374.5 397H399.5C400.881 397 402 395.881 402 394.5C402 393.119 400.881 392 399.5 392Z',
    ],
    shine: [
      'M134 346C202.186 344.203 269.813 337.095 336.882 324.676C268.697 326.473 201.069 333.581 134 346Z',
      'M161.326 403.72C201.054 402.229 240.504 398.083 279.674 391.281C239.946 392.772 200.496 396.918 161.326 403.72Z',
    ],
    gloss: 'M134 346C202.464 346.848 270.091 339.74 336.882 324.676C268.419 323.828 200.791 330.936 134 346Z',
    dots: [
      'M130 338.5C132.209 338.5 134 337.381 134 336C134 334.619 132.209 333.5 130 333.5C127.791 333.5 126 334.619 126 336C126 337.381 127.791 338.5 130 338.5Z',
      'M121 364.5C123.209 364.5 125 363.381 125 362C125 360.619 123.209 359.5 121 359.5C118.791 359.5 117 360.619 117 362C117 363.381 118.791 364.5 121 364.5Z',
      'M131 390.5C133.209 390.5 135 389.381 135 388C135 386.619 133.209 385.5 131 385.5C128.791 385.5 127 386.619 127 388C127 389.381 128.791 390.5 131 390.5Z',
      'M432 338.5C434.209 338.5 436 337.381 436 336C436 334.619 434.209 333.5 432 333.5C429.791 333.5 428 334.619 428 336C428 337.381 429.791 338.5 432 338.5Z',
      'M434 364.5C436.209 364.5 438 363.381 438 362C438 360.619 436.209 359.5 434 359.5C431.791 359.5 430 360.619 430 362C430 363.381 431.791 364.5 434 364.5Z',
      'M430 390.5C432.209 390.5 434 389.381 434 388C434 386.619 432.209 385.5 430 385.5C427.791 385.5 426 386.619 426 388C426 389.381 427.791 390.5 430 390.5Z',
    ],
    hook: 'M138.001 318C133.001 318 131.001 324 135.001 327C139.001 330 140.001 334 138.001 340C136.001 346 138.001 352 143.001 354C147.001 356 150.001 353 149.001 349',
    slices: [
      'M170 313L164 431',
      'M227 313L221 431',
      'M283 313L277 431',
      'M339 313L333 431',
      'M396 313L390 431',
    ],
  },
  belly: {
    shadow: 'M280 432C382.725 432 466 429.761 466 427C466 424.239 382.725 422 280 422C177.275 422 94 424.239 94 427C94 429.761 177.275 432 280 432Z',
    front: 'M100.4 402H449.6V428C449.6 430.667 448.267 432 445.6 432H104.4C101.734 432 100.4 430.667 100.4 428V402Z',
    top: 'M117.001 326H454.001C458.001 326 459.734 328 459.201 332L449.801 400C449.268 404 447.001 406 443.001 406H106.001C102.001 406 100.268 404 100.801 400L110.201 332C110.734 328 113.001 326 117.001 326Z',
    fat: [
      ['M121 346C134.5 345 148 345 161.5 346C175 347 188.5 347 202 346C215.5 345 229 345 242.5 346C256 347 269.5 347 283 346C296.5 345 310 345 323.5 346C337 347 350.5 347 364 346C377.5 345 391 345 404.5 346C418 347 431.5 347 445 346', 5, 3],
      ['M118 366C131.5 365 145 365 158.5 366C172 367 185.5 367 199 366C212.5 365 226 365 239.5 366C253 367 266.5 367 280 366C293.5 365 307 365 320.5 366C334 367 347.5 367 361 366C374.5 365 388 365 401.5 366C415 367 428.5 367 442 366', 5, 3],
      ['M115 386C128.5 385 142 385 155.5 386C169 387 182.5 387 196 386C209.5 385 223 385 236.5 386C250 387 263.5 387 277 386C290.5 385 304 385 317.5 386C331 387 344.5 387 358 386C371.5 385 385 385 398.5 386C412 387 425.5 387 439 386', 5, 3],
      ['M104 414H446', 5, 3],
      ['M104 424H446', 5, 3],
    ],
    sheen: [
      'M357.5 354H332.5C331.119 354 330 355.119 330 356.5C330 357.881 331.119 359 332.5 359H357.5C358.881 359 360 357.881 360 356.5C360 355.119 358.881 354 357.5 354Z',
      'M237.5 372H212.5C211.119 372 210 373.119 210 374.5C210 375.881 211.119 377 212.5 377H237.5C238.881 377 240 375.881 240 374.5C240 373.119 238.881 372 237.5 372Z',
      'M395.5 391H370.5C369.119 391 368 392.119 368 393.5C368 394.881 369.119 396 370.5 396H395.5C396.881 396 398 394.881 398 393.5C398 392.119 396.881 391 395.5 391Z',
    ],
    shine: [
      'M134 360.5C203.512 358.563 272.465 351.316 340.861 338.758C271.349 340.695 202.395 347.942 134 360.5Z',
      'M143.346 397.986C185.395 396.251 227.165 391.861 268.656 384.815C226.607 386.55 184.837 390.94 143.346 397.986Z',
    ],
    gloss: 'M134 360.5C203.79 361.209 272.743 353.962 340.861 338.758C271.071 338.049 202.117 345.297 134 360.5Z',
    dots: [
      'M122 342.5C124.209 342.5 126 341.381 126 340C126 338.619 124.209 337.5 122 337.5C119.791 337.5 118 338.619 118 340C118 341.381 119.791 342.5 122 342.5Z',
      'M122.5 368.5C124.709 368.5 126.5 367.381 126.5 366C126.5 364.619 124.709 363.5 122.5 363.5C120.291 363.5 118.5 364.619 118.5 366C118.5 367.381 120.291 368.5 122.5 368.5Z',
      'M113 394.5C115.209 394.5 117 393.381 117 392C117 390.619 115.209 389.5 113 389.5C110.791 389.5 109 390.619 109 392C109 393.381 110.791 394.5 113 394.5Z',
      'M447 342.5C449.209 342.5 451 341.381 451 340C451 338.619 449.209 337.5 447 337.5C444.791 337.5 443 338.619 443 340C443 341.381 444.791 342.5 447 342.5Z',
      'M438 368.5C440.209 368.5 442 367.381 442 366C442 364.619 440.209 363.5 438 363.5C435.791 363.5 434 364.619 434 366C434 367.381 435.791 368.5 438 368.5Z',
      'M439 394.5C441.209 394.5 443 393.381 443 392C443 390.619 441.209 389.5 439 389.5C436.791 389.5 435 390.619 435 392C435 393.381 436.791 394.5 439 394.5Z',
    ],
    hook: 'M128.001 330C123.001 330 121.001 336 125.001 339C129.001 342 130.001 346 128.001 352C126.001 358 128.001 364 133.001 366C137.001 368 140.001 365 139.001 361',
    slices: [
      'M163 327L157 431',
      'M223 327L217 431',
      'M283 327L277 431',
      'M343 327L337 431',
      'M403 327L397 431',
    ],
  },
  shoulder: {
    shadow: 'M280 432C371.679 432 446 429.761 446 427C446 424.239 371.679 422 280 422C188.321 422 114 424.239 114 427C114 429.761 188.321 432 280 432Z',
    front: 'M120 400H441.5V422C440.5 428.667 436.667 432 430 432H128C122.667 432 120 429.333 120 424V400Z',
    top: 'M144 328H430C436.667 328 440.5 331.333 441.5 338C445.833 359.333 445.833 380.667 441.5 402C440.5 408.667 436.667 412 430 412H128C122.667 412 120 409.333 120 404V352C120 345.635 122.529 339.53 127.029 335.029C131.53 330.529 137.635 328 144 328Z',
    fat: [
      ['M150 335C165.333 334.333 180.667 334.333 196 335C211.333 335.667 226.667 335.667 242 335C257.333 334.333 272.667 334.333 288 335C303.333 335.667 318.667 335.667 334 335C349.333 334.333 364.667 334.333 380 335C395.333 335.667 410.667 335.667 426 335', 6, 4],
      ['M236 340C262 358 296 370 318 409', 4, 2],
    ],
    sheen: [
      'M193.5 368H168.5C167.119 368 166 369.119 166 370.5C166 371.881 167.119 373 168.5 373H193.5C194.881 373 196 371.881 196 370.5C196 369.119 194.881 368 193.5 368Z',
      'M379.5 352H354.5C353.119 352 352 353.119 352 354.5C352 355.881 353.119 357 354.5 357H379.5C380.881 357 382 355.881 382 354.5C382 353.119 380.881 352 379.5 352Z',
      'M399.5 386H374.5C373.119 386 372 387.119 372 388.5C372 389.881 373.119 391 374.5 391H399.5C400.881 391 402 389.881 402 388.5C402 387.119 400.881 386 399.5 386Z',
    ],
    shine: [
      'M166 362C227.556 360.9 288.553 354.489 348.992 342.767C287.437 343.867 226.439 350.278 166 362Z',
      'M160.307 403.853C197.715 402.606 234.844 398.704 271.693 392.146C234.286 393.393 197.157 397.295 160.307 403.853Z',
    ],
    gloss: 'M166 362C227.834 363.545 288.831 357.134 348.992 342.767C287.158 341.222 226.161 347.633 166 362Z',
    dots: [
      'M136 344.5C138.209 344.5 140 343.381 140 342C140 340.619 138.209 339.5 136 339.5C133.791 339.5 132 340.619 132 342C132 343.381 133.791 344.5 136 344.5Z',
      'M131 372.5C133.209 372.5 135 371.381 135 370C135 368.619 133.209 367.5 131 367.5C128.791 367.5 127 368.619 127 370C127 371.381 128.791 372.5 131 372.5Z',
      'M137 400.5C139.209 400.5 141 399.381 141 398C141 396.619 139.209 395.5 137 395.5C134.791 395.5 133 396.619 133 398C133 399.381 134.791 400.5 137 400.5Z',
      'M430 344.5C432.209 344.5 434 343.381 434 342C434 340.619 432.209 339.5 430 339.5C427.791 339.5 426 340.619 426 342C426 343.381 427.791 344.5 430 344.5Z',
      'M428 372.5C430.209 372.5 432 371.381 432 370C432 368.619 430.209 367.5 428 367.5C425.791 367.5 424 368.619 424 370C424 371.381 425.791 372.5 428 372.5Z',
      'M431 400.5C433.209 400.5 435 399.381 435 398C435 396.619 433.209 395.5 431 395.5C428.791 395.5 427 396.619 427 398C427 399.381 428.791 400.5 431 400.5Z',
    ],
    hook: 'M140.001 338C135.001 338 133.001 344 137.001 347C141.001 350 142.001 354 140.001 360C138.001 366 140.001 372 145.001 374C149.001 376 152.001 373 151.001 369',
    slices: [
      'M176 329L170 431',
      'M229 329L223 431',
      'M283 329L277 431',
      'M337 329L331 431',
      'M390 329L384 431',
    ],
  },
  tenderloin: {
    shadow: 'M280 432C386.039 432 472 429.76 472 427C472 424.24 386.039 422 280 422C173.961 422 88 424.24 88 427C88 429.76 173.961 432 280 432Z',
    front: 'M90 389C90 405 101 418 118 418H452C463 418 470 410 470 399V413C470 424 463 432 452 432H118C101 432 90 419 90 403V389Z',
    top: 'M118 360L452 380C464 381 470 389 470 399C470 410 463 418 452 418H118C101 418 90 405 90 389C90 372 101 360 118 360Z',
    fat: [
      ['M150 395C190 392.33 230 393.33 270 398C310 402.67 353.333 404.33 400 403', 4, 2],
    ],
    sheen: [
      'M117.5 380H102.5C101.119 380 100 381.12 100 382.5C100 383.88 101.119 385 102.5 385H117.5C118.881 385 120 383.88 120 382.5C120 381.12 118.881 380 117.5 380Z',
      'M401.5 388H382.5C381.119 388 380 389.12 380 390.5C380 391.88 381.119 393 382.5 393H401.5C402.881 393 404 391.88 404 390.5C404 389.12 402.881 388 401.5 388Z',
      'M261.5 405H238.5C237.119 405 236 406.12 236 407.5C236 408.88 237.119 410 238.5 410H261.5C262.881 410 264 408.88 264 407.5C264 406.12 262.881 405 261.5 405Z',
    ],
    shine: [
      'M120 391.5C194.959 393.68 269.692 390.52 344.2 382.03C269.241 379.85 194.508 383.01 120 391.5Z',
      'M133.559 406.81C177.966 407.6 222.259 405.73 266.44 401.19C222.034 400.4 177.74 402.27 133.559 406.81Z',
    ],
    gloss: 'M120 391.5C195.071 396.33 269.804 393.18 344.2 382.02C269.129 377.19 194.395 380.35 120 391.5Z',
    dots: [
      'M106 378.5C108.209 378.5 110 377.38 110 376C110 374.62 108.209 373.5 106 373.5C103.791 373.5 102 374.62 102 376C102 377.38 103.791 378.5 106 378.5Z',
      'M101 391.5C103.209 391.5 105 390.38 105 389C105 387.62 103.209 386.5 101 386.5C98.791 386.5 97 387.62 97 389C97 390.38 98.791 391.5 101 391.5Z',
      'M110 406.5C112.209 406.5 114 405.38 114 404C114 402.62 112.209 401.5 110 401.5C107.791 401.5 106 402.62 106 404C106 405.38 107.791 406.5 110 406.5Z',
      'M455 393.5C457.209 393.5 459 392.38 459 391C459 389.62 457.209 388.5 455 388.5C452.791 388.5 451 389.62 451 391C451 392.38 452.791 393.5 455 393.5Z',
      'M452 402.5C454.209 402.5 456 401.38 456 400C456 398.62 454.209 397.5 452 397.5C449.791 397.5 448 398.62 448 400C448 401.38 449.791 402.5 452 402.5Z',
      'M455 411.5C457.209 411.5 459 410.38 459 409C459 407.62 457.209 406.5 455 406.5C452.791 406.5 451 407.62 451 409C451 410.38 452.791 411.5 455 411.5Z',
    ],
    hook: 'M112.001 368C107.001 368 105.001 374 109.001 377C113.001 380 114.001 384 112.001 390C110.001 396 112.001 402 117.001 404C121.001 406 124.001 403 123.001 399',
    slices: [
      'M169 363.9L163 431',
      'M226 367.3L220 431',
      'M283 370.7L277 431',
      'M340 374.1L334 431',
      'M397 377.5L391 431',
    ],
  },
};
const MINI_ART: Record<Cut, MiniArt> = {
  collar: {
    front: 'M4 14C4 16.65 5.054 19.2 6.929 21.07C8.804 22.95 11.348 24 14 24H42C43.313 24 44.614 23.74 45.827 23.24C47.04 22.74 48.142 22 49.071 21.07C50 20.14 50.736 19.04 51.239 17.83C51.741 16.61 52 15.31 52 14V19C52 20.31 51.741 21.61 51.239 22.83C50.736 24.04 50 25.14 49.071 26.07C48.142 27 47.04 27.74 45.827 28.24C44.614 28.74 43.313 29 42 29H14C11.348 29 8.804 27.95 6.929 26.07C5.054 24.2 4 21.65 4 19V14Z',
    top: 'M14 3H42C44.652 3 47.196 4.054 49.071 5.929C50.946 7.804 52 10.35 52 13V14C52 15.31 51.741 16.61 51.239 17.83C50.736 19.04 50 20.14 49.071 21.07C48.142 22 47.04 22.74 45.827 23.24C44.614 23.74 43.313 24 42 24H14C11.348 24 8.804 22.95 6.929 21.07C5.054 19.2 4 16.65 4 14V13C4 10.35 5.054 7.804 6.929 5.929C8.804 4.054 11.348 3 14 3Z',
    fat: [
      ['M12 10C14.667 9 17.333 9 20 10C22.667 11 25.333 11 28 10', 4, 2],
      ['M26 17C29 16 32 16 35 17C38 18 41 18 44 17', 4, 2],
    ],
  },
  belly: {
    front: 'M3.199 21H51.199V27.5C51.199 28.5 50.699 29 49.699 29H4.699C3.699 29 3.199 28.5 3.199 27.5V21Z',
    top: 'M8.001 6H52.001C53.334 6 53.901 6.67 53.701 8L51.301 20C51.101 21.33 50.334 22 49.001 22H5.001C3.668 22 3.101 21.33 3.301 20L5.701 8C5.901 6.67 6.668 6 8.001 6Z',
    fat: [
      ['M8 11C11.5 10.47 15 10.47 18.5 11C22 11.53 25.5 11.53 29 11C32.5 10.47 36 10.47 39.5 11C43 11.53 46.5 11.53 50 11', 5, 3],
      ['M7 17C10.5 16.47 14 16.47 17.5 17C21 17.53 24.5 17.53 28 17C31.5 16.47 35 16.47 38.5 17C42 17.53 45.5 17.53 49 17', 5, 3],
      ['M5 25.5H49', 5, 3],
    ],
  },
  shoulder: {
    front: 'M5 20H51.5V26C51.167 28 49.667 29 47 29H8C6 29 5 28 5 26V20Z',
    top: 'M12 5H47C49.667 5 51.167 6.33 51.5 9C52.5 13 52.5 17 51.5 21C51.167 23 49.667 24 47 24H8C6 24 5 23 5 21V12C5 10.14 5.737 8.36 7.05 7.05C8.363 5.74 10.143 5 12 5Z',
    fat: [
      ['M12 9.5C16 9.1 20 9.1 24 9.5C28 9.9 32 9.9 36 9.5C40 9.1 44 9.1 48 9.5', 6, 4],
      ['M24 12C28 16 31 19 33 23', 4, 2],
    ],
  },
  tenderloin: {
    front: 'M3 16.5C3 21 6 24 10 24H48C51 24 53 22 53 19.5V23.5C53 26 51 28 48 28H10C6 28 3 25 3 20.5V16.5Z',
    top: 'M10 9L48 15C51 15.5 53 17 53 19.5C53 22 51 24 48 24H10C6 24 3 21 3 16.5C3 12 6 9 10 9Z',
    fat: [
      ['M12 19.5C18.667 18.5 25.333 18.67 32 20C38.667 21.33 43.333 21.67 46 21', 4, 2],
    ],
  },
};
const BOARD = {
  shadow: 'M530 462C530 477.464 418.075 490 280 490C141.925 490 30 477.464 30 462C30 446.536 141.925 434 280 434C418.075 434 530 446.536 530 462Z',
  bottom: 'M520 424C520 459.347 412.552 488 280 488C147.448 488 40 459.347 40 424C40 388.653 147.448 360 280 360C412.552 360 520 388.653 520 424Z',
  side: 'M40 384V424C40 459.347 147.448 488 280 488C412.552 488 520 459.347 520 424V384C520 419.347 412.552 448 280 448C147.448 448 40 419.347 40 384Z',
  grain: [
    'M83.68 426.814V454.814',
    'M160 445.426V473.426',
    'M236.32 452.931V480.931',
    'M323.68 452.931V480.931',
    'M400 445.426V473.426',
    'M476.32 426.814V454.814',
  ],
  top: 'M520 384C520 419.347 412.552 448 280 448C147.448 448 40 419.347 40 384C40 348.653 147.448 320 280 320C412.552 320 520 348.653 520 384Z',
  rings: [
    'M476.4 385.3C476.4 413.578 390.442 436.5 284.4 436.5C178.358 436.5 92.4 413.578 92.4 385.3C92.4 357.022 178.358 334.1 284.4 334.1C390.442 334.1 476.4 357.022 476.4 385.3Z',
    'M428.4 385.3C428.4 406.508 363.931 423.7 284.4 423.7C204.869 423.7 140.4 406.508 140.4 385.3C140.4 364.092 204.869 346.9 284.4 346.9C363.931 346.9 428.4 364.092 428.4 385.3Z',
    'M380.4 385.3C380.4 399.439 337.421 410.9 284.4 410.9C231.379 410.9 188.4 399.439 188.4 385.3C188.4 371.161 231.379 359.7 284.4 359.7C337.421 359.7 380.4 371.161 380.4 385.3Z',
    'M332.4 385.3C332.4 392.369 310.91 398.1 284.4 398.1C257.89 398.1 236.4 392.369 236.4 385.3C236.4 378.231 257.89 372.5 284.4 372.5C310.91 372.5 332.4 378.231 332.4 385.3Z',
  ],
} as const;
const PLACEHOLDER = [
  'M132 344H428Q440 344 440 356V420Q440 432 428 432H132Q120 432 120 420V356Q120 344 132 344Z',
  'M120 412H440',
] as const;
const ROAST_PAPER = [
  'M100 350L446 344L470 368L460 436L90 432L100 350Z',
  'M446 344L448 366L470 368L446 344Z',
] as const;
