/**
 * KitchenTools — the line props on the workbench, the option-tile art, the
 * marinating clock and the plate that goes out through the pass. Kitchen spec D.3, D.5, D.6,
 * D.8, H.1 (M3, M5); contracts.md §5. Styles: kitchen.css. Figma (section N2 236:1742):
 * Kitchen/Red source 241:1858, Kitchen/Red source tile 245:3000, Kitchen/Method icon 240:2011,
 * Kitchen/Prop 241:1907, Kitchen/Wall shelf 281:9220, Kitchen/Clock 241:2027, Kitchen/Dial
 * 241:2059, Kitchen/Pass plate 241:2119. Files: public/art/lab/kitchen/*.svg (D.8); inline
 * path data copied from the Figma exports (clock-*, dial-*, pass-plate, marinade-liquid).
 *
 * Default export
 *   <KitchenTools layer field look mode reducedMotion skipToken />
 *     layer: 'back' | 'front'   back = the line props behind the pork: line 2 the picked red
 *                               source at 1.4× on the left wall shelf (fades in and rises 8 px
 *                               on each pick), line 3 the marinade bowl on the left shelf
 *                               (marinade in --k-meat, empty for 0 h) + MarinateClock in the
 *                               clock zone, line 5 the maltose saucepan with the brush on the
 *                               right shelf; front = the cleaver and the board's PassPlate
 *                               (pass only: three chops, then the plate drops onto the board
 *                               and fades as the hatch plate slides in)
 *     field: LabField | null    the open line (null in the pass)
 *     look: PorkLook            { ...answers, ...selection }
 *     mode: 'line' | 'pass'
 *     reducedMotion: boolean    (the CSS reads the media query; kept for the contract)
 *     skipToken: number         as KitchenPork (captured at mount; a change in the pass drops
 *                               every animation to its end state)
 *   Everything is aria-hidden decoration inside the bench box (560 × 560 units). Back props
 *   stay in their slots (left x 8–152, right x 408–552, y ≤ 310, on 160 × 26 wall shelves at
 *   y 302–328); the clock lives in the clock zone x 444–560, y 164–310 at every size.
 *
 * Named exports
 *   OptionArt({ option })        the 64 × 48 tile art of one option (line 1 PorkMini, line 2 red
 *                                source, line 4 method icon; null for marinate and glaze), aria-hidden
 *   MarinateDial({ value })      24 × 24 pill icon in currentColor (D.6)
 *   MarinateClock({ value })     the static clock (D.5): its root <g> carries data-k-clock and
 *                                data-marinate (empty while nothing is picked); it never moves,
 *                                a new pick swaps the face with a 120 ms fade. The tag (the
 *                                pen's words, slipWords) and its string show at ≥ 1024 only.
 *   PassPlate({ answers })       the 220 × 96 plate of sliced char siu on rice; sets
 *                                porkVars(answers) on its own root so it renders the same in
 *                                the hero, the backdrop's hatch and the narrow hatch
 */
import { useState } from 'react';
import { withBase } from '../../lib/site';
import { YUE } from './lab-copy.ts';
import type { Cut, LabField, LabOption, Marinate, Red } from './lab-data.ts';
import { cx } from './lab-state.ts';
import { slipWords } from './OrderSlip';
import { PorkMini, porkVars, type PorkLook } from './KitchenPork';

export interface KitchenToolsProps {
  layer: 'back' | 'front';
  field: LabField | null;
  look: PorkLook;
  mode: 'line' | 'pass';
  reducedMotion: boolean;
  skipToken: number;
}

/** A file of public/art/lab/kitchen/ (D.8). */
export function kitchenArt(name: string): string {
  return withBase(`/art/lab/kitchen/${name}.svg`);
}

// ---------------------------------------------------------------------------
// Option art (D.6)
// ---------------------------------------------------------------------------

/** The art in one option tile: the raw cut, the red source or the station icon. */
export function OptionArt({ option }: { option: LabOption }) {
  if (option.field === 'cut') {
    return (
      <span className="k-art k-art--cut" data-value={option.slug} aria-hidden="true">
        <PorkMini cut={option.slug as Cut} />
      </span>
    );
  }
  if (option.field === 'red' || option.field === 'method') {
    return (
      <span className={`k-art k-art--${option.field}`} data-value={option.slug} aria-hidden="true">
        <img src={kitchenArt(`${option.field}-${option.slug}`)} alt="" width={64} height={48} decoding="async" />
      </span>
    );
  }
  return null;
}

/** The marinate pill's icon (D.6): a 24 × 24 dial in currentColor. */
export function MarinateDial({ value }: { value: Marinate }) {
  return (
    <svg className="k-dial" data-marinate={value} width={24} height={24} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle className="k-dial__ring" cx={12} cy={12} r={8} />
      {value === '0h' ? <circle className="k-dial__dot" cx={12} cy={12} r={2} /> : null}
      {value === '1h' || value === '4h' || value === 'overnight' ? <path className="k-dial__fill" d={DIAL[value]} /> : null}
      {value === '24h' || value === '48h' ? <circle className="k-dial__fill" cx={12} cy={12} r={8} /> : null}
      {value === '48h' ? <circle className="k-dial__ring" cx={12} cy={12} r={11.25} /> : null}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// The marinating clock (D.5)
// ---------------------------------------------------------------------------

type ClockFace = Marinate | 'none';

/** The tag's words (the pen's words, as on the slip); overnight sets 過夜 over "overnight". */
function ClockTag({ value }: { value: Marinate | undefined }) {
  if (value === undefined) {
    return <rect className="k-clock__tag-blank" x={456.75} y={164.75} width={86.5} height={30.5} rx={3} />;
  }
  const words = slipWords('marinate', value);
  return (
    <>
      <rect className="k-clock__tag-card" x={456} y={164} width={88} height={32} rx={3} />
      {value === 'overnight' && words.zh ? (
        <text className="k-clock__tag-text k-clock__tag-text--two hand" x={500} y={178.1}>
          <tspan lang={YUE}>{words.zh.text}</tspan>
          <tspan x={500} y={193.1}>
            {words.en}
          </tspan>
        </text>
      ) : (
        <text className="k-clock__tag-text hand" x={500} y={187.47}>
          {words.zh ? (
            <>
              <tspan lang={YUE}>{words.zh.text}</tspan>{' '}
            </>
          ) : null}
          {words.en}
        </text>
      )}
    </>
  );
}

/** The enamel wall clock in the clock zone: a static face for the picked marinating time. */
export function MarinateClock({ value }: { value: Marinate | undefined }) {
  const face: ClockFace = value ?? 'none';
  const full = face === '24h' || face === '48h';
  const hour = HOUR_HAND[face];
  return (
    <g className="k-clock" data-k-clock="" data-marinate={value ?? ''}>
      <g key={face} className="k-clock__face">
        <g className="k-clock__tag">
          <ClockTag value={value} />
          <path className="k-clock__string" d="M500 196V203" />
        </g>
        <circle className="k-clock__rim" cx={500} cy={248} r={46} />
        {face === 'overnight' ? <circle className="k-clock__wash" cx={500} cy={248} r={44} /> : null}
        {face === '1h' || face === '4h' ? <path className="k-clock__wedge" d={CLOCK_WEDGE[face]} /> : null}
        {full ? <circle className="k-clock__wedge" cx={500} cy={248} r={42} /> : null}
        <path className="k-clock__ticks" d={CLOCK_TICKS} />
        {face === '0h' ? <circle className="k-clock__hub" cx={500} cy={248} r={14} /> : null}
        {face === 'overnight' ? <path className="k-clock__moon" d={CLOCK_MOON} /> : null}
        <g className={cx('k-clock__hands', full && 'is-light')}>
          <path className="k-clock__minute" d="M500 248V214" />
          {hour ? <path className="k-clock__hour" d={hour} /> : null}
        </g>
        <circle className="k-clock__pin" cx={500} cy={248} r={3.5} />
        {full ? <circle className="k-clock__pip" cx={550} cy={277} r={10} /> : null}
        {face === '48h' ? <circle className="k-clock__pip" cx={529} cy={298} r={10} /> : null}
      </g>
    </g>
  );
}

// ---------------------------------------------------------------------------
// The plate of sliced char siu on rice (D.5)
// ---------------------------------------------------------------------------

/** The plate's drawing in its own 220 × 96 units; the food reads --k-meat, --lab-shine, --lab-char. */
function PlateArt() {
  return (
    <g className="k-plate">
      <path className="k-plate__dish" d={PASS_PLATE.plate[0]} />
      <path className="k-plate__well" d={PASS_PLATE.plate[1]} />
      <path className="k-plate__rice" d={PASS_PLATE.rice[0]} />
      {PASS_PLATE.rice.slice(1).map((d) => (
        <path key={d} className="k-plate__grain" d={d} />
      ))}
      {PASS_PLATE.slices.map((d) => (
        <path key={d} className="k-plate__slice" d={d} />
      ))}
      <g className="k-plate__inside">
        {PASS_PLATE.inside.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="k-plate__crust">
        {PASS_PLATE.crust.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="k-plate__fat">
        {PASS_PLATE.fat.map((d) => (
          <g key={d}>
            <path className="k-fat__key" d={d} strokeWidth={4} />
            <path className="k-fat__fat" d={d} strokeWidth={2} />
          </g>
        ))}
      </g>
      <g className="k-plate__shine">
        {PASS_PLATE.shine.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="k-plate__char">
        {PASS_PLATE.char.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </g>
  );
}

/** The plate that goes out through the pass, 220 × 96, coloured by the order it carries. */
export function PassPlate({ answers }: { answers: PorkLook }) {
  return (
    <svg className="k-pass-plate" width={220} height={96} viewBox="0 0 220 96" aria-hidden="true" focusable="false" style={porkVars(answers)}>
      <PlateArt />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// The line props (D.5)
// ---------------------------------------------------------------------------

/** A 160 × 26 wall shelf under the left (x 0–160) or right (x 400–560) slot, top on y 302. */
function Shelf({ side }: { side: 'left' | 'right' }) {
  return <image className="k-shelf" href={kitchenArt(`wall-shelf-${side}`)} x={side === 'left' ? 0 : 400} y={302} width={160} height={26} />;
}

function RedSource({ red }: { red: Red }) {
  // 96 × 72 drawn at 1.4×: x 12.8–147.2, y 208.2–309; its contact line (y 67 of 72) on the shelf.
  return (
    <g className="k-prop k-prop--rise" data-red={red}>
      <image href={kitchenArt(`red-${red}`)} x={12.8} y={208.2} width={134.4} height={100.8} />
    </g>
  );
}

function MarinadeBowl({ red, marinate }: { red: Red | undefined; marinate: Marinate | undefined }) {
  // 160 × 96 drawn at 0.9: x 8–152, y 220.1–306.5, contact line on the shelf (y 302).
  return (
    <g className="k-prop k-bowl">
      <image href={kitchenArt('marinade-bowl')} x={8} y={220.1} width={144} height={86.4} />
      {marinate === '0h' ? null : (
        <path className={cx('k-bowl__liquid', red === undefined && 'is-plain')} d={MARINADE_LIQUID} transform="translate(8 220.1) scale(0.9)" />
      )}
    </g>
  );
}

export default function KitchenTools({ layer, field, look, mode, skipToken }: KitchenToolsProps) {
  const [startToken] = useState(skipToken);
  const skipped = mode === 'pass' && skipToken !== startToken;
  let content = null;
  if (layer === 'back' && mode === 'line') {
    if (field === 'red') {
      content = (
        <>
          <Shelf side="left" />
          {look.red !== undefined ? <RedSource key={look.red} red={look.red} /> : null}
        </>
      );
    } else if (field === 'marinate') {
      content = (
        <>
          <Shelf side="left" />
          <MarinadeBowl red={look.red} marinate={look.marinate} />
          <MarinateClock value={look.marinate} />
        </>
      );
    } else if (field === 'glaze') {
      content = (
        <>
          <Shelf side="right" />
          {/* the saucepan of warm maltose with the glaze brush resting in it, 144 × 104 at 1:1 */}
          <image className="k-prop" href={kitchenArt('maltose-pot')} x={408} y={198} width={144} height={104} />
        </>
      );
    }
  } else if (layer === 'front' && mode === 'pass') {
    content = (
      <>
        <g className="k-board-plate">
          <g transform="translate(170 330)">
            <PlateArt />
          </g>
        </g>
        <g className="k-cleaver">
          <image href={kitchenArt('cleaver-side')} x={180} y={194} width={200} height={120} />
        </g>
      </>
    );
  }
  if (content === null) return null;
  return (
    <svg
      className={`k-tools k-tools--${layer}`}
      data-mode={mode}
      data-skipped={skipped ? '' : undefined}
      viewBox="0 0 560 560"
      aria-hidden="true"
      focusable="false"
      style={porkVars(look)}
    >
      <g key={field ?? mode} className="k-tools__set">
        {content}
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Path data, copied from the Figma exports (clock-*.svg, dial-*.svg, marinade-liquid.svg,
// pass-plate.svg)
// ---------------------------------------------------------------------------

const CLOCK_TICKS =
  'M500 211V206M518.5 215.96L521 211.63M532.04 229.5L536.37 227M537 248H542M532.04 266.5L536.37 269M518.5 280.04L521 284.37M500 285V290M481.5 280.04L479 284.37M467.96 266.5L463.63 269M463 248H458M467.96 229.5L463.63 227M481.5 215.96L479 211.63';

/** The elapsed wedge from 12 o'clock (24 h and 48 h: a full disc, r 42). */
const CLOCK_WEDGE: Record<'1h' | '4h', string> = {
  '1h': 'M500 248V206C507.373 206 514.615 207.94 521 211.63L500 248Z',
  '4h': 'M500 248V206C507.372 206 514.615 207.94 520.999 211.63C527.383 215.31 532.685 220.62 536.371 227C540.057 233.39 541.997 240.63 541.997 248C541.997 255.37 540.056 262.62 536.37 269L500 248Z',
};

/** The hour hand; none before a pick and for overnight (no hours claimed). */
const HOUR_HAND: Record<ClockFace, string | null> = {
  none: null,
  '0h': 'M500 248V224',
  '1h': 'M500 248L512 227.22',
  '4h': 'M500 248L520.78 260',
  overnight: null,
  '24h': 'M500 248V224',
  '48h': 'M500 248V224',
};

/** The paper-cut crescent moon at 6 o'clock (overnight). */
const CLOCK_MOON =
  'M505.599 254.96C503.183 254.08 500.59 253.8 498.042 254.14C495.493 254.48 493.063 255.42 490.958 256.9C488.852 258.37 487.133 260.33 485.947 262.62C484.76 264.9 484.141 267.43 484.141 270C484.141 272.57 484.76 275.1 485.947 277.38C487.133 279.67 488.852 281.63 490.958 283.1C493.063 284.58 495.493 285.52 498.042 285.86C500.59 286.2 503.183 285.92 505.599 285.04C501.611 285.04 497.785 283.46 494.965 280.63C492.144 277.81 490.559 273.99 490.559 270C490.559 266.01 492.144 262.19 494.965 259.37C497.785 256.54 501.611 254.96 505.599 254.96Z';

/** The dial's 50 % fill (1 h 30°, 4 h 120°, overnight crescent). */
const DIAL: Record<'1h' | '4h' | 'overnight', string> = {
  '1h': 'M12 12V4C13.404 4 14.784 4.37 16 5.07L12 12Z',
  '4h': 'M12 12V4C13.404 4 14.784 4.37 16.001 5.07C17.217 5.77 18.227 6.78 18.93 8C19.632 9.22 20.002 10.6 20.002 12C20.002 13.4 19.632 14.78 18.93 16L12 12Z',
  overnight:
    'M13.931 6.83C13.1 6.53 12.209 6.43 11.333 6.55C10.457 6.66 9.622 6.99 8.898 7.5C8.174 8 7.583 8.68 7.176 9.46C6.768 10.25 6.555 11.12 6.555 12C6.555 12.88 6.768 13.75 7.176 14.54C7.583 15.32 8.174 16 8.898 16.5C9.622 17.01 10.457 17.34 11.333 17.45C12.209 17.57 13.1 17.47 13.931 17.17C12.56 17.17 11.245 16.63 10.275 15.66C9.306 14.69 8.761 13.37 8.761 12C8.761 10.63 9.306 9.31 10.275 8.34C11.245 7.37 12.56 6.83 13.931 6.83Z',
};

/** The marinade in the bowl, in marinade-bowl.svg's own 160 × 96 units. */
const MARINADE_LIQUID = 'M80 44C114.242 44 142 39.08 142 33C142 26.92 114.242 22 80 22C45.758 22 18 26.92 18 33C18 39.08 45.758 44 80 44Z';

const PASS_PLATE = {
  plate: [
    'M110 92C167.438 92 214 76.78 214 58C214 39.22 167.438 24 110 24C52.562 24 6 39.22 6 58C6 76.78 52.562 92 110 92Z',
    'M194 56C194 70.36 156.392 82 110 82C63.608 82 26 70.36 26 56C26 41.64 63.608 30 110 30C156.392 30 194 41.64 194 56Z',
  ],
  rice: [
    'M44 64C46.667 46.67 68.667 37.33 110 36C151.333 37.33 173.333 46.67 176 64C152 72 130 76 110 76C90 76 68 72 44 64Z',
    'M61.5 64.5H58.5C57.672 64.5 57 65.17 57 66C57 66.83 57.672 67.5 58.5 67.5H61.5C62.328 67.5 63 66.83 63 66C63 65.17 62.328 64.5 61.5 64.5Z',
    'M75.5 56.5H72.5C71.672 56.5 71 57.17 71 58C71 58.83 71.672 59.5 72.5 59.5H75.5C76.328 59.5 77 58.83 77 58C77 57.17 76.328 56.5 75.5 56.5Z',
    'M151.5 56.5H148.5C147.672 56.5 147 57.17 147 58C147 58.83 147.672 59.5 148.5 59.5H151.5C152.328 59.5 153 58.83 153 58C153 57.17 152.328 56.5 151.5 56.5Z',
    'M165.5 64.5H162.5C161.672 64.5 161 65.17 161 66C161 66.83 161.672 67.5 162.5 67.5H165.5C166.328 67.5 167 66.83 167 66C167 65.17 166.328 64.5 165.5 64.5Z',
    'M97.5 70.5H94.5C93.672 70.5 93 71.17 93 72C93 72.83 93.672 73.5 94.5 73.5H97.5C98.328 73.5 99 72.83 99 72C99 71.17 98.328 70.5 97.5 70.5Z',
    'M129.5 70.5H126.5C125.672 70.5 125 71.17 125 72C125 72.83 125.672 73.5 126.5 73.5H129.5C130.328 73.5 131 72.83 131 72C131 71.17 130.328 70.5 129.5 70.5Z',
  ],
  slices: [
    'M57.721 38.06L50.471 41.44C47.968 42.61 46.886 45.58 48.053 48.08L59.886 73.46C61.053 75.96 64.028 77.04 66.531 75.88L73.781 72.5C76.284 71.33 77.366 68.35 76.199 65.85L64.366 40.48C63.199 37.97 60.224 36.89 57.721 38.06Z',
    'M80.512 36.33L72.785 38.4C70.117 39.11 68.534 41.85 69.249 44.52L76.496 71.57C77.211 74.24 79.953 75.82 82.62 75.1L90.347 73.03C93.015 72.32 94.597 69.58 93.883 66.91L86.636 39.86C85.921 37.2 83.179 35.61 80.512 36.33Z',
    'M103.499 35.8L95.53 36.5C92.779 36.74 90.744 39.17 90.985 41.92L93.425 69.81C93.666 72.56 96.091 74.6 98.842 74.36L106.811 73.66C109.562 73.42 111.597 70.99 111.356 68.24L108.916 40.35C108.675 37.6 106.25 35.56 103.499 35.8Z',
    'M126.472 36.5L118.502 35.8C115.752 35.56 113.326 37.6 113.086 40.35L110.645 68.24C110.405 70.99 112.44 73.42 115.191 73.66L123.16 74.36C125.911 74.6 128.336 72.56 128.577 69.81L131.017 41.92C131.258 39.17 129.223 36.74 126.472 36.5Z',
    'M149.217 38.4L141.49 36.33C138.822 35.61 136.081 37.2 135.366 39.86L128.119 66.91C127.404 69.58 128.987 72.32 131.655 73.03L139.382 75.1C142.049 75.82 144.791 74.24 145.506 71.57L152.753 44.52C153.467 41.85 151.885 39.11 149.217 38.4Z',
    'M171.53 41.44L164.28 38.06C161.777 36.89 158.802 37.97 157.635 40.48L145.802 65.85C144.635 68.35 145.717 71.33 148.22 72.5L155.471 75.88C157.973 77.04 160.948 75.96 162.115 73.46L173.948 48.08C175.116 45.58 174.033 42.61 171.53 41.44Z',
  ],
  inside: [
    'M53.098 43.52L57.629 41.41C59.381 40.59 61.464 41.35 62.281 43.1L72.846 65.76C73.663 67.51 72.905 69.59 71.153 70.41L66.622 72.52C64.87 73.34 62.787 72.58 61.97 70.83L51.405 48.17C50.588 46.42 51.346 44.34 53.098 43.52Z',
    'M75.01 40.91L79.839 39.61C81.706 39.11 83.626 40.22 84.126 42.09L90.596 66.24C91.097 68.1 89.989 70.02 88.121 70.52L83.292 71.82C81.425 72.32 79.505 71.21 79.005 69.34L72.535 45.19C72.034 43.33 73.142 41.41 75.01 40.91Z',
    'M97.285 39.36L102.266 38.92C104.192 38.75 105.89 40.18 106.058 42.1L108.237 67.01C108.406 68.94 106.981 70.63 105.055 70.8L100.074 71.24C98.149 71.41 96.451 69.98 96.283 68.06L94.104 43.15C93.935 41.23 95.36 39.53 97.285 39.36Z',
    'M119.735 38.92L124.716 39.36C126.641 39.53 128.066 41.23 127.897 43.15L125.718 68.06C125.55 69.98 123.852 71.41 121.927 71.24L116.946 70.8C115.02 70.63 113.596 68.94 113.764 67.01L115.943 42.1C116.111 40.18 117.809 38.75 119.735 38.92Z',
    'M142.162 39.61L146.992 40.91C148.859 41.41 149.967 43.33 149.466 45.19L142.996 69.34C142.496 71.21 140.577 72.32 138.709 71.82L133.88 70.52C132.013 70.02 130.905 68.1 131.405 66.24L137.875 42.09C138.376 40.22 140.295 39.11 142.162 39.61Z',
    'M164.371 41.41L168.903 43.52C170.655 44.34 171.413 46.42 170.596 48.17L160.03 70.83C159.213 72.58 157.131 73.34 155.379 72.52L150.848 70.41C149.096 69.59 148.338 67.51 149.155 65.76L159.72 43.1C160.537 41.35 162.619 40.59 164.371 41.41Z',
  ],
  crust: [
    'M59.05 38.54L49.986 42.77C48.485 43.47 47.835 45.25 48.535 46.75L48.958 47.66C49.658 49.16 51.443 49.81 52.945 49.11L62.008 44.89C63.51 44.18 64.159 42.4 63.459 40.9L63.036 39.99C62.336 38.49 60.551 37.84 59.05 38.54Z',
    'M81.737 37.03L72.078 39.62C70.477 40.05 69.527 41.7 69.956 43.3L70.215 44.26C70.644 45.86 72.289 46.81 73.889 46.38L83.549 43.8C85.149 43.37 86.099 41.72 85.67 40.12L85.411 39.16C84.982 37.56 83.337 36.61 81.737 37.03Z',
    'M104.581 36.71L94.619 37.58C92.969 37.73 91.748 39.18 91.892 40.83L91.98 41.83C92.124 43.48 93.579 44.7 95.23 44.56L105.191 43.69C106.842 43.54 108.063 42.09 107.919 40.44L107.831 39.44C107.687 37.79 106.232 36.57 104.581 36.71Z',
    'M127.38 37.58L117.418 36.71C115.768 36.57 114.313 37.79 114.168 39.44L114.081 40.44C113.937 42.09 115.158 43.54 116.808 43.69L126.77 44.56C128.421 44.7 129.876 43.48 130.02 41.83L130.107 40.83C130.252 39.18 129.031 37.73 127.38 37.58Z',
    'M149.924 39.62L140.265 37.03C138.665 36.61 137.02 37.56 136.591 39.16L136.332 40.12C135.903 41.72 136.853 43.37 138.453 43.8L148.112 46.38C149.713 46.81 151.358 45.86 151.787 44.26L152.046 43.3C152.474 41.7 151.525 40.05 149.924 39.62Z',
    'M172.014 42.77L162.951 38.54C161.45 37.84 159.665 38.49 158.965 39.99L158.542 40.9C157.842 42.4 158.491 44.18 159.993 44.88L169.056 49.11C170.558 49.81 172.343 49.16 173.043 47.66L173.465 46.75C174.166 45.25 173.516 43.47 172.014 42.77Z',
  ],
  shine: [
    'M53.443 47.22V47.22C54.069 46.93 54.813 47.2 55.105 47.83L64.614 68.22C64.905 68.85 64.634 69.59 64.009 69.88V69.88C63.383 70.17 62.639 69.9 62.348 69.28L52.839 48.88C52.547 48.26 52.818 47.52 53.443 47.22Z',
    'M74.707 44.61V44.61C75.374 44.43 76.06 44.83 76.238 45.5L82.062 67.23C82.24 67.9 81.844 68.58 81.178 68.76V68.76C80.511 68.94 79.826 68.54 79.647 67.88L73.823 46.14C73.645 45.48 74.041 44.79 74.707 44.61Z',
    'M96.345 42.95V42.95C97.032 42.89 97.639 43.4 97.699 44.09L99.66 66.5C99.72 67.19 99.211 67.8 98.524 67.86V67.86C97.836 67.92 97.23 67.41 97.17 66.72L95.209 44.31C95.148 43.62 95.657 43.01 96.345 42.95Z',
    'M118.185 42.3V42.3C118.872 42.36 119.381 42.97 119.321 43.65L117.36 66.07C117.3 66.76 116.693 67.27 116.006 67.21V67.21C115.318 67.15 114.809 66.54 114.87 65.85L116.831 43.44C116.891 42.75 117.497 42.24 118.185 42.3Z',
    'M140.047 42.67V42.67C140.714 42.85 141.11 43.54 140.931 44.2L135.108 65.94C134.929 66.6 134.243 67 133.577 66.82V66.82C132.91 66.64 132.514 65.95 132.693 65.29L138.516 43.55C138.695 42.89 139.381 42.49 140.047 42.67Z',
    'M161.758 44.05V44.05C162.383 44.35 162.654 45.09 162.362 45.71L152.854 66.11C152.562 66.73 151.818 67 151.192 66.71V66.71C150.567 66.42 150.296 65.68 150.588 65.05L160.097 44.66C160.388 44.03 161.133 43.76 161.758 44.05Z',
  ],
  char: [
    'M50.471 41.44L57.721 38.06C60.224 36.89 63.199 37.97 64.366 40.48L76.199 65.85C77.366 68.35 76.284 71.33 73.781 72.5L66.531 75.88C64.028 77.04 61.053 75.96 59.886 73.46L48.053 48.08C46.886 45.58 47.968 42.61 50.471 41.44Z',
    'M72.785 38.4L80.512 36.33C83.179 35.61 85.921 37.2 86.636 39.86L93.883 66.91C94.597 69.58 93.015 72.32 90.347 73.03L82.62 75.1C79.953 75.82 77.211 74.24 76.496 71.57L69.249 44.52C68.534 41.85 70.117 39.11 72.785 38.4Z',
    'M95.53 36.5L103.499 35.8C106.25 35.56 108.675 37.6 108.916 40.35L111.356 68.24C111.597 70.99 109.562 73.42 106.811 73.66L98.842 74.36C96.091 74.6 93.666 72.56 93.425 69.81L90.985 41.92C90.744 39.17 92.779 36.74 95.53 36.5Z',
    'M118.502 35.8L126.472 36.5C129.223 36.74 131.258 39.17 131.017 41.92L128.577 69.81C128.336 72.56 125.911 74.6 123.16 74.36L115.191 73.66C112.44 73.42 110.405 70.99 110.645 68.24L113.086 40.35C113.326 37.6 115.752 35.56 118.502 35.8Z',
    'M141.49 36.33L149.217 38.4C151.885 39.11 153.467 41.85 152.753 44.52L145.506 71.57C144.791 74.24 142.049 75.82 139.382 75.1L131.655 73.03C128.987 72.32 127.404 69.58 128.119 66.91L135.366 39.86C136.081 37.2 138.822 35.61 141.49 36.33Z',
    'M164.28 38.06L171.53 41.44C174.033 42.61 175.116 45.58 173.948 48.08L162.115 73.46C160.948 75.96 157.973 77.04 155.471 75.88L148.22 72.5C145.717 71.33 144.635 68.35 145.802 65.85L157.635 40.48C158.802 37.97 161.777 36.89 164.28 38.06Z',
  ],
  fat: [
    'M53.549 51.59L63.518 46.94',
    'M74.053 48.93L84.678 46.08',
    'M94.951 47.09L105.909 46.13',
    'M116.094 46.13L127.052 47.09',
    'M137.324 46.08L147.949 48.93',
    'M158.482 46.94L168.452 51.59',
  ],
} as const;
