/**
 * Where to draw each pin's numbered tram-stop plate on the 3D globe: a warm-start solver that follows
 * the plates from frame to frame while the globe turns, plus a tidy once it is still.
 *
 * In plain words:
 *  - Every visible pin (depth > 0.02) gets a plate on a short stem above, beside or below its dot.
 *    Plates never overlap: a backstop checks every pair at the end of every warm frame and moves a
 *    plate that is too close (it does nothing otherwise).
 *  - COLD call (no usable prev): every plate picks from a fixed set of spots round its dot (16
 *    directions x 7 stem lengths; the selected plate from 5-degree notches, with its tag on either
 *    side). Each spot has a cost (long stem, covering a dot, off the stage, under the selected tag)
 *    and each pair of plates a cost (overlap, plates in the other order to their dots, crossing
 *    stems, a stem under a plate). A greedy pass then a few sweeps find a cheap layout; a backstop
 *    moves any plate still overlapping, and a short downhill relax tidies it. The cold call then
 *    runs warm frames on its own answer until nothing moves, so it returns exactly the layout a
 *    still globe comes to rest in.
 *  - WARM call (prev given): if the layout drawn now is still fine (no overlaps, nothing on a dot,
 *    clear of the selected tag, stems not too long, geography in order) it is returned unchanged.
 *    Otherwise the same search runs, but only over spots near where each plate is now, with a
 *    bonus for staying and a cost per px of moving: that is the TARGET. Plates then GLIDE toward
 *    their targets a few px a frame (never onto another plate, deeper under the selected tag, onto
 *    their dot or off the stage); plates under the selected tag are pushed out of it; plates that
 *    still touch are pushed apart; a long move is capped by taking the nearest free spot instead. A
 *    plate that would move less than SNAP px stays where it is drawn, and a frame that moves one plate
 *    a glide step that the next frame would undo (a swing between two layouts) leaves prev as it is,
 *    so a still globe comes to rest.
 *  - The frame the selection changes (prevSelected !== selected) lets plates glide further (22 px);
 *    plates under the new selected tag start leaving it on the next frame. No other plate leaps more
 *    than LEAP (28 px) even then (a faint or rising selected plate gives way instead). Not bounded by
 *    LEAP: the newly selected plate itself (its glide plus its own-dot clearance as it grows to 1.28x,
 *    up to about 32 px), and a frame whose px or stage changed (the old offsets no longer fit at all).
 *  - A plate does not creep toward a target another plate still covers (it would swing to and fro);
 *    it waits for the tidy.
 *  - TIDY (rest: true, sent once the globe is still and the layout has settled): if prev shows a
 *    reader fault the cold layout of the same view lacks, a layout that reads no worse than cold and
 *    stays put is returned: the first, nearest to prev first, whose slide moves no plate across
 *    another (a tag flip, one plate moved, a repair, cold itself), else the one with the shortest
 *    slide. A prev with no such fault is returned unchanged; the cold layout is a fixed point. The
 *    tidy never depends on hover, and it makes at most TIDY_SOLVES warm frames' worth of work.
 *  - Quiet name tags: shown where they fit; one that is showing stays on its side while it still
 *    roughly fits, and hides (never jumps to the other side) once it does not; a new one waits for a
 *    frame in which its own plate did not move and needs room to spare. (The hovered pin's showing
 *    name may take either side: the hover rule picked the side it has in prev.)
 *  - The hovered pin only changes its own tag side; it never moves a plate.
 * Pure: no imports, no DOM, no state kept between calls; the same input always gives the same output.
 *
 * The layout is tested for the current stops at four stage sizes (tests/globe-plates.test.mjs reads
 * the stop coordinates from the YAML files): re-run `npm test` whenever a stop is added or its
 * coordinates change.
 */
export interface Anchor { x: number; y: number; depth: number }
export interface TagWidths { lead: number[]; quiet: number[] }
export interface Bounds { x0: number; x1: number; y0: number; y1: number }
export interface Placement { dx: number; dy: number; side: 'left' | 'right'; tag: boolean }
export interface PlaceInput {
  anchors: Anchor[];
  origin: number;
  px: number;
  tagWidths: TagWidths;
  bounds?: Bounds;
  selected: number;
  hover: number;
  prev?: Placement[];
  prevSelected?: number;
  rest?: boolean;
}
/**
 * The input after sanitise(), as every helper below sees it: the same fields, but each prev entry is
 * either a clean copy (finite dx/dy, a real side, a boolean tag) or null when it is unusable.
 */
interface Scene extends Omit<PlaceInput, 'prev'> {
  prev?: (Placement | null)[];
}

/** Plate half-sizes from the centre in CSS px at scale 1: half-width, top of the fixing, bottom of the body. */
export const PLATE = { w: 14, top: 25.5, bottom: 16 };
/** The origin plate (32 x 36 plus its 1.5 px ring). */
export const ORIGIN_PLATE = { w: 17.5, top: 27.5, bottom: 19.5 };
export const SELECTED_SCALE = 1.28;
export const HOVER_SCALE = 1.18;

const C = 500; // the globe's centre in viewBox units (x and y)
const R = 400; // ... and its radius
const round1 = (v: number) => Math.round(v * 10) / 10;
const hyp = (x: number, y: number) => Math.sqrt(x * x + y * y);
/** What a stem of length L costs: its length, more past LONG_AT, and (steep > 0, small globes) much more past STEEP_AT. */
const stemCost = (L: number, steep: number) => L + Math.max(0, L - LONG_AT) * LONG_W + Math.max(0, L - STEEP_AT) * steep;

/* ---------- tuning (CSS px unless noted) ---------- */
const GAP = 2; // cold layout: clear space kept between two plates
const WARM_GAP = 1; // warm: two plates closer than this are not at rest (and keep gliding even inside DEAD)
const HARD_GAP = 0.3; // warm: plates closer than this are pushed apart
const FINAL_GAP = 0.25; // the backstop runs whenever two plates are closer than this (survives rounding to 0.1 px)
const GLIDE_GAP = 0.5; // warm: a glide step may not bring two plates closer than this (unless they already are)
const SLOP = 0.4; // a candidate spot may touch the own-dot clearance by this much (rounding)
const DOT_R = 5; // drawn dot radius (ring included)
const OWN_CLEAR = 4; // the stand clears its own dot by this (sets the shortest stem)
const OWN_MIN = 2; // no frame ever brings a plate closer than this to its own dot
const HOVER_CLEAR = -0.3; // ... and at its hovered size (1.18) it may touch its own dot by at most 0.3 px (the reader check allows 0.5)
const DOT_CLEAR = 1.5; // the cold layout keeps plates this far off other dots
const TAG_DOT_CLEAR = 2; // the selected tag keeps this far off dots
const INSET = 4; // plates and tags keep this far inside the stage
const EDGE_ZONE = 10; // ... and prefer to keep this much further in (a dot heading for the edge then has room)
const EDGE_W = 3; // cost per px into that strip
const PREV_MAX = 250; // a prev offset longer than this is not trusted (treated as missing)
const STAND_IDLE = 34; // offset straight up used when no pin is on the front of the globe (nothing is drawn)
const TOP_EASE = 24; // near the top edge the stand starts sliding sideways this far ahead

// warm glide
const STEP = 5.8; // most a plate glides per frame toward its target
const SEL_STEP = 5.8; // the selected plate (the same: it is the one being watched)
const SEL_SNAP = 9; // ... but it takes the rest of its way at once when that is no more than this
const SEL_HOLD = 8; // ... and it stays on a sound spot rather than move to a target no further than this
const FAINT_STEP = 11; // a plate drawn under 30% opacity (faint, but drawn: no jumps)
const EVENT_STEP = 22; // on the frame the selection changes (the frame is an event anyway)
const DEAD = 1.5; // a plate this close to its target stays where it is
const JUMP_LIM = 10; // a plate pushed further than this looks for a nearer free spot first
const GUAR_SLACK = 12; // warm backstop: a free spot this close to the nearest one is taken even if the stage edge still catches it
const LEAP = 28; // even on a selection change no plate moves further than this (the tag may cover it a few frames instead)
const FRESH_SHOVE = 10; // on a selection change the selected plate may glide this far into another plate (the push then moves it)
const SEL_FIRM = 0.6; // below this opacity the selected plate (rising or setting) gives way in a push like any faint plate

// seat costs
const NA = 16; // directions around the dot
const EXTRA = [0, 7, 15, 25, 38, 54, 72]; // stem lengths past the shortest one
const ANG_W = 12; // a plate below its dot rather than above
const LONG_AT = 45; // stems longer than this cost extra ...
const LONG_W = 0.6; // ... per px
const STEEP_AT = 60; // and stems longer than this cost much more again ...
const STEEP_W = 4; // ... per px (a stem that long reads as pointing somewhere else) ...
const SMALL_PX = 0.55; // ... on a small globe (phones: under this many CSS px per viewBox unit), where the dots are close together
const DOT_C = 400; // covering another dot (fixing included) ...
const DOT_K = 20; // ... per px
const SEL_TAG_DOT_C = 2500; // the selected tag over another dot: more than any other cost, so any notch that avoids it wins
const SD_C = 60; // a stem passing within 6 px of another dot ...
const SD_HARD = 400; // ... and through it (within the dot's radius): avoided whenever another spot allows
const TAG_C = 600; // under the selected tag ...
const TAG_K = 20; // ... per px
const OVL_C = 800; // overlapping a plate ...
const OVL_K = 40; // ... per px
const ORD_W = 60; // two plates in the opposite left/right or up/down order of their dots
const REV_W = 150; // two plates pointing the opposite way to their dots (strong: in a long idle sway a pair can drift the wrong way round)
const CROSS_W = 110; // two stems crossing (up from 75: the steep-stem charge on phones made crossings the cheaper way out)
const UNDER_W = 25; // a stem running under another plate ...
const UNDER_W_TIDY = 120; // ... in a tidy repair
const UNDER_PAD = 1.5; // ... or within this of its edge

// tags
const TAG_GAP = 2; // quiet tags keep this far from other tags
const TAG_DOT = 1.5; // ... and this far from dots; a tag already showing may eat this much into both (hysteresis)
const TAG_ON_COLD = 3; // a new quiet tag needs this much spare room all round (cold call) ...
const TAG_ON_WARM = 8; // ... and this much when it appears in a warm frame (and only in a frame where no plate moved)
const SEL_SHIFT_MAX = 24; // the selected plate slides sideways up to this cheaply to keep its tag on the stage
const SIDE_KEEP = 60; // the selected tag keeps its side unless the other is better by this
const SEL_KEEP = 40; // ... and the selected plate this much more on top (the reader is looking at it)
const HOVER_SEL_C = 60; // the hovered tag over the selected plate or the selected tag (on top of its area cost)
const REST_STEM = 64; // warm: a stem longer than this is reason enough to look for a better spot
const KEEP_BONUS = 25; // a plate stays where it is unless a spot better by this is free
const WARM_R = 36; // warm: a plate only looks for a new spot this close to where it is drawn now
const MOVE_W = 0.4; // warm: cost per px of moving to a new spot
const MOVE_CAP = 11; // warm: most a plate moves in one frame (all causes but the hard plate-plate push)
const SNAP = 0.15; // warm: a plate that would move less than this stays where it is drawn (sub-pixel hold)

/** Unit vectors of the NA directions, clockwise from straight up. */
const DIR_X: number[] = [];
const DIR_Y: number[] = [];
for (let a = 0; a < 16; a++) {
  DIR_X.push(Math.cos(-Math.PI / 2 + (a / 16) * 2 * Math.PI));
  DIR_Y.push(Math.sin(-Math.PI / 2 + (a / 16) * 2 * Math.PI));
}
/** The four push directions: right, left, down, up. */
const PX = [1, -1, 0, 0];
const PY = [0, 0, 1, -1];
/**
 * The selected plate's spots in the order tried: 5-degree notches (k, + = clockwise) x extra stem e, by
 * |k| * 1.5 + e / 2. Every notch up to 60 degrees either side of straight up, every other one beyond
 * (a plate that far round is a last resort, and fewer spots keep the cold call fast).
 */
const SEL_ORDER: [number, number][] = [];
for (let k = -36; k <= 36; k++) if (Math.abs(k) <= 12 || k % 2 === 0) for (const e of [0, 8, 18, 30, 45]) SEL_ORDER.push([k, e]);
SEL_ORDER.sort((p, q) => Math.abs(p[0]) * 1.5 + p[1] * 0.5 - (Math.abs(q[0]) * 1.5 + q[1] * 0.5) || p[0] - q[0] || p[1] - q[1]);

type Side = 'left' | 'right';
type Box = [number, number, number, number];

/** How deep a circle (qx, qy, r) reaches into the box; 0 if clear (a centre inside counts r plus its depth). */
const boxPen = (qx: number, qy: number, r: number, x0: number, y0: number, x1: number, y1: number) => {
  if (qx > x0 && qx < x1 && qy > y0 && qy < y1) return r + Math.min(qx - x0, x1 - qx, qy - y0, y1 - qy);
  const cx = qx < x0 ? x0 : qx > x1 ? x1 : qx;
  const cy = qy < y0 ? y0 : qy > y1 ? y1 : qy;
  const d = hyp(qx - cx, qy - cy);
  return d < r ? r - d : 0;
};
/** Distance from point (qx, qy) to the segment (x1, y1)-(x2, y2). */
const segDist = (x1: number, y1: number, x2: number, y2: number, qx: number, qy: number) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = dx * dx + dy * dy;
  let t = L > 0 ? ((qx - x1) * dx + (qy - y1) * dy) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return hyp(x1 + t * dx - qx, y1 + t * dy - qy);
};
/** Do segments p1-p2 and p3-p4 properly cross? */
const segCross = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number) => {
  const d1 = (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1);
  const d2 = (x2 - x1) * (y4 - y1) - (y2 - y1) * (x4 - x1);
  if (d1 * d2 >= 0) return false;
  const d3 = (x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3);
  const d4 = (x4 - x3) * (y2 - y3) - (y4 - y3) * (x2 - x3);
  return d3 * d4 < 0;
};
/** Does segment p1-p2 run under the box (grown by UNDER_PAD, so a stem grazing an edge counts too)? */
const segUnder = (x1: number, y1: number, x2: number, y2: number, b0: number, b1: number, b2: number, b3: number) => {
  const e0 = b0 - UNDER_PAD;
  const e1 = b1 - UNDER_PAD;
  const e2 = b2 + UNDER_PAD;
  const e3 = b3 + UNDER_PAD;
  if (Math.max(x1, x2) < e0 || Math.min(x1, x2) > e2 || Math.max(y1, y2) < e1 || Math.min(y1, y2) > e3) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  if (dx !== 0) {
    const a = (e0 - x1) / dx;
    const b = (e2 - x1) / dx;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  } else if (x1 <= e0 || x1 >= e2) return false;
  if (dy !== 0) {
    const a = (e1 - y1) / dy;
    const b = (e3 - y1) / dy;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  } else if (y1 <= e1 || y1 >= e3) return false;
  return t1 - t0 > 0.05;
};

/** Is prev entry p usable (there, finite, not absurdly far)? */
const prevEntryOk = (p: Placement | null | undefined): p is Placement =>
  !!p && typeof p === 'object' && Number.isFinite(p.dx) && Number.isFinite(p.dy) && hyp(p.dx, p.dy) <= PREV_MAX;
/** A clean copy of a prev entry (a real side, a boolean tag), or null if it is not usable. */
const cleanEntry = (p: Placement | null | undefined): Placement | null =>
  prevEntryOk(p) ? { dx: p.dx, dy: p.dy, side: p.side === 'left' ? 'left' : 'right', tag: p.tag === true } : null;
const SETTLE_ROUNDS = 12; // a cold call settles its layout with at most this many warm rounds
const TIDY_NAMES = 2; // a tidy answer may not show this many fewer quiet names than the cold layout (names alone never start a tidy)
const TIDY_MOVE_W = [8, 3, 1.5, 0.5, 0.15]; // tidy repairs: cost per px of moving a plate away from where it rests (one repair each, nearest first)
const TIDY_KEEP = 0; // tidy repair: bonus for a plate staying exactly where it rests
const NUDGE_EXTRA = [0, 5, 11, 18, 27, 38, 52]; // tidy nudge: stem lengths past the shortest one
const NUDGE_TRIES = 12; // tidy nudge of prev: at most this many spots are tried (nearest first)
const NUDGE_TRIES_REPAIR = 4; // ... and of a repair
const NUDGE_LOOK = 40; // ... and at most this many spots get as far as the reader check (each is a full check of the layout)
const TIDY_SOLVES = 46; // a tidy makes at most this many solve() calls (each is a full warm frame)
const NUDGE_SIDE = 10; // tidy nudge: flipping the selected tag counts as this many px of moving
const NEAR_R = 70; // tidy: the first repair moves only the faulty plates and the plates whose dots are this close to theirs
const PATH_TOL = 1; // tidy: on a clean slide from prev no two plates overlap by more than this on the way (px, drawn size)
const PATH_C = 100; // tidy repair: a spot whose slide from prev passes over another plate's slide costs this
const LONG_SLIDE = 100; // tidy: a slide longer than this counts as not clean, and one that is not clean is not taken for a mild fault (MILD)

/**
 * Place every pin's plate. A cold call (no usable prev) builds the layout from scratch and then lets
 * it settle (warm rounds on itself until nothing moves), so the cold layout is exactly where a
 * still scene comes to rest: a warm call handed it back changes nothing.
 */
export function placeBadges(input: PlaceInput): Placement[] {
  const clean = sanitise(input);
  if (!clean.anchors.some((a) => a.depth > 0.02)) return clean.anchors.map(() => ({ dx: 0, dy: -STAND_IDLE, side: 'right', tag: false }));
  const warm = !!clean.prev && clean.prev.some((p) => p !== null);
  if (!warm) return settled(solve(clean), clean);
  const out = warmStep(clean);
  if (!clean.rest) return out;
  // The tidy never depends on hover. It is worked out as if nothing were hovered, with prev's hovered tag
  // on the side a frame without the hover gives it. If it changes nothing, the ordinary frame (the
  // hovered side included) is the answer; otherwise one warm frame on the tidied layout lets the hovered
  // tag pick its side (that frame moves nothing: the tidied layout stays put).
  const h = clean.hover;
  if (h < 0 || h === clean.selected) return tidy(clean, out);
  const free: Scene = { ...clean, hover: -1 };
  const side = solve(free)[h].side;
  const base: Scene = { ...free, prev: (clean.prev as (Placement | null)[]).map((p, i) => (i === h && p ? { ...p, side } : p)) };
  const step = warmStep(base);
  const t = tidy(base, step);
  if (samePlacements(t, step)) return out;
  return solve({ ...clean, prev: t, prevSelected: clean.selected, rest: false });
}

/**
 * One warm frame. If it moves a single plate by no more than a glide step (STEP), and the frame after it
 * (same view) would put every plate back where prev has it, prev swings between two layouts and would do
 * so for ever on a still globe; then prev stays as it is (only the hovered tag takes the side this frame
 * gives it). Only such frames are checked, and never the frame the selection changes: that is how every
 * swing found so far looks, and checking costs a second solve(). The check looks at plates only (dx, dy),
 * which do not depend on hover, so neither does the answer. prev is itself what a frame gave, so its plates
 * are already clear of each other.
 */
function warmStep(clean: Scene): Placement[] {
  const out = solve(clean);
  const P = clean.prev ?? [];
  if (clean.prevSelected !== clean.selected) return out;
  const held: Placement[] = [];
  let moved = 0;
  for (let i = 0; i < out.length; i++) {
    const p = P[i];
    if (!p) return out;
    const d = hyp(out[i].dx - p.dx, out[i].dy - p.dy);
    if (d > STEP + 0.05 || (d > 0 && ++moved > 1)) return out;
    held.push(i === clean.hover ? { ...p, side: out[i].side } : p);
  }
  if (moved === 0) return out;
  const back = solve({ ...clean, prev: out, prevSelected: clean.selected });
  return back.every((q, i) => q.dx === held[i].dx && q.dy === held[i].dy) ? held : out;
}

/** Run warm rounds on a layout until it repeats (at most SETTLE_ROUNDS): the layout a still globe comes to rest in. */
function settled(start: Placement[], clean: Scene): Placement[] {
  return settle(start, clean).layout;
}
/** The solve() calls a tidy may still make (it starts with TIDY_SOLVES). */
interface Budget {
  left: number;
}
/** Take k solve() calls from the budget, if it has them (no budget: always yes). */
const spend = (budget: Budget | undefined, k: number) => {
  if (!budget) return true;
  if (budget.left < k) return false;
  budget.left -= k;
  return true;
};
/** settled(), also saying whether the layout came to rest (the last warm round left it exactly as it was). With a budget, a layout it runs out on has not come to rest. */
function settle(start: Placement[], clean: Scene, budget?: Budget): { layout: Placement[]; still: boolean } {
  let out = start;
  let back: Placement[] | null = null; // the layout two rounds back
  for (let k = 0; k < SETTLE_ROUNDS && spend(budget, 1); k++) {
    const next = solve({ ...clean, prev: out, prevSelected: clean.selected, rest: false });
    if (samePlacements(next, out)) return { layout: out, still: true };
    // (a layout that comes back after two rounds swings between two layouts for ever, so more rounds
    // cannot settle it; this only happens on impossible stages, such as one smaller than a plate)
    const swing = back !== null && samePlacements(next, back);
    back = out;
    out = next;
    if (swing) break;
  }
  return { layout: out, still: false };
}

/**
 * The tidy (rest: true; the globe is still and prev has settled). `step` is what an ordinary warm call
 * gives: prev itself when prev has settled (if it has not, the answer is the cold layout).
 *  - prev with no reader fault, or none the cold layout of the same view lacks (see readerFaults), is
 *    returned unchanged.
 *  - Otherwise the answer is a layout that reads no worse than cold and that a warm call leaves exactly
 *    where it is, found by trying, nearest to prev first: prev with only the quiet names fitted again
 *    (retag) or with one plate moved (nudge); a repair in which only the faulty plates and the plates
 *    near them may move; repairs in which every plate may move, dearest moves first (each with one plate
 *    nudged on top if it alone is not good enough); the cold layout.
 *  - The first of these whose slide from prev is clean is taken (slideClean: the site eases every plate
 *    along a straight line, and no two plates should pass over each other on the way; and no plate
 *    slides further than LONG_SLIDE). If none is clean, the one with the shortest slide (slideOf) is
 *    taken: a fault the cold layout lacks is worse for the reader than one plate passing over another
 *    for a moment. Except: when every fault prev has beyond cold's is MILD (a clipped quiet name, the
 *    selected plate out of order) and that shortest slide is longer than LONG_SLIDE, prev stays (a long
 *    sweep across the globe is worse than a mild fault). If none qualifies at all, prev stays.
 *  - All of it costs at most TIDY_SOLVES solve() calls (see Budget); once they are spent the best
 *    answer found so far is used by the same rule (the shortest slide, or prev).
 */
function tidy(clean: Scene, step: Placement[]): Placement[] {
  // (every solve() below is paid from one budget of TIDY_SOLVES; once it is spent the search stops)
  const budget: Budget = { left: TIDY_SOLVES };
  /** A tidy pass over prev (retag or repair; null once the budget is spent). */
  const run = (mode: Mode, w = TIDY_MOVE_W[0], movable?: boolean[]) => (spend(budget, 1) ? solve({ ...clean, rest: false }, mode, w, movable) : null);
  /** The cold layout of this view, settled. */
  const coldOf = () => settleOf(spend(budget, 1) ? solve({ ...clean, prev: undefined, prevSelected: undefined, rest: false }) : null);
  const settleOf = (L: Placement[] | null) => (L ? settle(L, clean, budget) : { layout: step, still: false });
  const atRest = (L: Placement[]) => spend(budget, 1) && samePlacements(solve({ ...clean, prev: L, prevSelected: clean.selected, rest: false }), L);
  // A prev that has not settled (the site sends rest only once the layout stopped moving, so this is a
  // layout that would not settle, or a prev from another view) goes straight to the cold layout, which
  // does stay put; no search for a nearer one.
  if (!samePlacements(step, clean.prev ?? [])) {
    const cold = coldOf();
    return cold.still ? cold.layout : step;
  }
  // prev has settled: it is `step`, entry for entry
  const P = step;
  const fp = readerFaults(clean, P);
  // (no reader fault at all: nothing the cold layout could do better, and no cold search is needed)
  if (fp.score === 0) return step;
  const cold = coldOf();
  const fc = readerFaults(clean, cold.layout);
  if (!worseThan(fp, fc, false)) return step;
  // The first answer whose slide is clean (no two plates pass over each other by more than PATH_TOL)
  // ends the search; the nearest answer whose slide is not clean is kept in case none is.
  let rough: Placement[] | null = null;
  let roughSlide = Infinity;
  /** L if it qualifies and slides cleanly; else null (kept as `rough` if it only fails on the slide). still: L is known to stay put. */
  const offer = (L: Placement[] | null, still: boolean): Placement[] | null => {
    if (!L || worseThan(readerFaults(clean, L), fc, true)) return null;
    const sl = slideOf(clean, P, L);
    const ok = slideClean(clean, P, L) && sl <= LONG_SLIDE;
    if (!ok && sl >= roughSlide) return null;
    if (!(still || atRest(L))) return null;
    if (ok) return L;
    rough = L;
    roughSlide = sl;
    return null;
  };
  // 1. prev with only the quiet names fitted again, 2. one plate moved
  const L = run('retag');
  const retag = L && (offer(L, false) ?? offer(nudge(clean, L, fc, fp.who, P, budget, NUDGE_TRIES), true));
  if (retag) return retag;
  // 3. a repair that moves only the faulty plates and the plates near them
  const R0 = settleOf(run('repair', TIDY_MOVE_W[0], nearOf(clean, fp.who)));
  const near = R0.still ? offer(R0.layout, true) : null;
  if (near) return near;
  // 4. repairs in which every plate may move, the dearest moves first (the nearest layouts)
  for (const w of TIDY_MOVE_W) {
    const rep = settleOf(run('repair', w));
    if (!rep.still) continue;
    // (one that still has a fault the cold layout lacks: one more plate moved may fix it)
    const R = offer(rep.layout, true) ?? offer(nudge(clean, rep.layout, fc, readerFaults(clean, rep.layout).who, P, budget, NUDGE_TRIES_REPAIR), true);
    if (R) return R;
  }
  // 5. the cold layout itself
  const C = cold.still ? offer(cold.layout, true) : null;
  if (C) return C;
  // (no clean slide: a long one through other plates is not worth it for a mild fault, a quiet name cut
  // by the stage edge or the selected plate out of order, so prev stays)
  const mild = fp.k.every((v, q) => v <= fc.k[q] || MILD[q]);
  return rough && !(mild && roughSlide > LONG_SLIDE) ? rough : step;
}

/** The plates named in `who` and every plate whose dot is within NEAR_R px of theirs. */
function nearOf(clean: Scene, who: boolean[]): boolean[] {
  const { anchors, px } = clean;
  return anchors.map((a) => who.some((w, k) => w && hyp((a.x - anchors[k].x) * px, (a.y - anchors[k].y) * px) < NEAR_R));
}

/**
 * Two plates slide in straight lines with the same timing, so the offset of one from the other moves in a
 * straight line too, from (x0, y0) to (x1, y1). Do they overlap on the way by more than PATH_TOL? They do
 * while the offset is strictly inside -w..w across and -up..down vertically (w, up, down: their summed
 * half-sizes); PATH_TOL is taken off each.
 */
function slideMeets(x0: number, y0: number, x1: number, y1: number, w: number, up: number, down: number): boolean {
  /** The part of 0..1 (as [lo, hi]) in which v0 + t (v1 - v0) lies strictly between -m1 and m2. */
  const span = (v0: number, v1: number, m1: number, m2: number): [number, number] => {
    const d = v1 - v0;
    if (Math.abs(d) < 1e-9) return v0 > -m1 && v0 < m2 ? [0, 1] : [1, 0];
    const t1 = (-m1 - v0) / d;
    const t2 = (m2 - v0) / d;
    return [Math.max(0, Math.min(t1, t2)), Math.min(1, Math.max(t1, t2))];
  };
  const [a0, a1] = span(x0, x1, w - PATH_TOL, w - PATH_TOL);
  if (a1 <= a0) return false;
  const [b0, b1] = span(y0, y1, up - PATH_TOL, down - PATH_TOL);
  return Math.min(a1, b1) - Math.max(a0, b0) > 1e-6;
}

/**
 * Is the slide from layout a to layout b clean? The site eases every plate from a to b along a straight
 * line, all with the same timing; no two drawn plates may pass over each other on the way (drawn size,
 * PATH_TOL let through; see slideMeets).
 */
function slideClean(clean: Scene, a: Placement[], b: Placement[]): boolean {
  const { anchors, px } = clean;
  const n = anchors.length;
  const sel = clean.selected >= 0 && anchors[clean.selected].depth > 0.02 ? clean.selected : -1;
  const drawn = anchors.map((p) => p.depth > 0.02 + 0.04 * 0.16);
  const sh = anchors.map((_, i) => shapeOf(clean, i, sel));
  for (let i = 0; i < n; i++) {
    if (!drawn[i]) continue;
    for (let j = i + 1; j < n; j++) {
      if (!drawn[j]) continue;
      // (the offset of plate j from plate i, before and after)
      const ox = (anchors[j].x - anchors[i].x) * px;
      const oy = (anchors[j].y - anchors[i].y) * px;
      if (slideMeets(ox + a[j].dx - a[i].dx, oy + a[j].dy - a[i].dy, ox + b[j].dx - b[i].dx, oy + b[j].dy - b[i].dy, sh[i].w + sh[j].w, sh[i].top + sh[j].bot, sh[i].bot + sh[j].top)) return false;
    }
  }
  return true;
}

/**
 * The nearest single-plate fix of layout `base` (the tidy): each plate named in `who` may move to a spot
 * round its dot (24 directions x a few stem lengths, the selected plate with its tag on either side) that is
 * free of other plates, dots and the selected tag and on the stage. Spots are tried nearest first: at most
 * NUDGE_LOOK of them get as far as the reader check, and at most `most` as far as a solve. The first layout that reads no worse than the cold one (fc),
 * stays put and slides cleanly from prev `P` is returned; if none slides cleanly, the first that only fails
 * on that (null if there is none either).
 */
function nudge(clean: Scene, base: Placement[], fc: Faults, who: boolean[], P: Placement[], budget: Budget, most: number): Placement[] | null {
  const { anchors, px, bounds } = clean;
  const n = anchors.length;
  const sel = clean.selected >= 0 && anchors[clean.selected].depth > 0.02 ? clean.selected : -1;
  const sh = anchors.map((_, i) => shapeOf(clean, i, sel));
  const ax = anchors.map((a) => a.x * px);
  const ay = anchors.map((a) => a.y * px);
  const X = base.map((p, i) => ax[i] + p.dx);
  const Y = base.map((p, i) => ay[i] + p.dy);
  const live = anchors.map((a) => a.depth > 0.02);
  const vis = anchors.map((a) => a.depth > 0.02 + 0.3 * 0.16);
  const onStage = (i: number) => !bounds || (ax[i] >= bounds.x0 && ax[i] <= bounds.x1 && ay[i] >= bounds.y0 && ay[i] <= bounds.y1);
  const inStage = (b: Box) => !bounds || (b[0] >= bounds.x0 + INSET && b[2] <= bounds.x1 - INSET && b[1] >= bounds.y0 + INSET && b[3] <= bounds.y1 - INSET);
  const plateBox = (i: number, x: number, y: number): Box => [x - sh[i].w, y - sh[i].top, x + sh[i].w, y + sh[i].bot];
  const apart = (a: Box, b: Box, g: number) => a[2] + g <= b[0] || b[2] + g <= a[0] || a[3] + g <= b[1] || b[3] + g <= a[1];
  const selTag = (x: number, y: number, side: Side): Box => {
    const S = sh[sel];
    const W = clean.tagWidths.lead[sel] * S.s;
    const H = 13 * S.s;
    return side === 'right' ? [x + S.gap, y - H, x + S.gap + W, y + H] : [x - S.gap - W, y - H, x - S.gap, y + H];
  };
  const curTag = sel >= 0 ? selTag(X[sel], Y[sel], base[sel].side) : null;
  type Cand = { i: number; x: number; y: number; side: Side; d: number };
  const cands: Cand[] = [];
  for (let i = 0; i < n; i++) {
    if (!who[i] || !live[i] || !onStage(i)) continue;
    for (let a = 0; a < 24; a++) {
      const t = -Math.PI / 2 + (a / 24) * 2 * Math.PI;
      const vx = Math.cos(t);
      const vy = Math.sin(t);
      const r0 = ownStem(sh[i], vx, vy);
      for (const e of NUDGE_EXTRA) {
        const x = ax[i] + (r0 + e) * vx;
        const y = ay[i] + (r0 + e) * vy;
        const pb = plateBox(i, x, y);
        if (!inStage(pb)) continue;
        let ok = true;
        for (let j = 0; j < n && ok; j++) {
          if (j === i || !live[j]) continue;
          if (!apart(pb, plateBox(j, X[j], Y[j]), GAP)) ok = false;
          else if (vis[j] && boxPen(ax[j], ay[j], DOT_R + DOT_CLEAR, pb[0], pb[1], pb[2], pb[3]) > 0) ok = false;
          else if (vis[j] && hyp(ax[j] - ax[i], ay[j] - ay[i]) > 8 && segDist(ax[i], ay[i], x, y, ax[j], ay[j]) < DOT_R + 1) ok = false;
        }
        if (!ok) continue;
        if (i !== sel) {
          if (curTag && !apart(pb, curTag, GAP)) continue;
          cands.push({ i, x, y, side: base[i].side, d: hyp(x - X[i], y - Y[i]) });
          continue;
        }
        // the selected plate: its tag, on either side, must be on the stage and clear of plates and dots
        for (const side of ['right', 'left'] as Side[]) {
          const tb = selTag(x, y, side);
          if (!inStage(tb)) continue;
          let free = true;
          for (let j = 0; j < n && free; j++) {
            if (j === sel || !live[j]) continue;
            if (!apart(tb, plateBox(j, X[j], Y[j]), GAP)) free = false;
            else if (vis[j] && boxPen(ax[j], ay[j], DOT_R + TAG_DOT_CLEAR + 3, tb[0], tb[1], tb[2], tb[3]) > 0) free = false;
          }
          if (free) cands.push({ i, x, y, side, d: hyp(x - X[i], y - Y[i]) + (side === base[i].side ? 0 : NUDGE_SIDE) });
        }
      }
    }
  }
  cands.sort((p, q) => p.d - q.d || p.i - q.i);
  let tries = 0;
  let looked = 0;
  let rough: Placement[] | null = null;
  for (let c = 0; c < cands.length && tries < most && looked < NUDGE_LOOK; c++) {
    const k = cands[c];
    const L = base.slice();
    L[k.i] = { dx: round1(k.x - ax[k.i]), dy: round1(k.y - ay[k.i]), side: k.side, tag: base[k.i].tag };
    // (cheap checks first: the slide, and the faults with the quiet names left out, since fitting the
    // names again only ever adds names where they cover nothing)
    const ok = slideClean(clean, P, L);
    if (!ok && rough) continue;
    looked++;
    if (worseThan(readerFaults(clean, L.map((p, i) => (i === sel ? p : { ...p, tag: false }))), fc, false)) continue;
    if (!spend(budget, 2)) break;
    tries++;
    const T = solve({ ...clean, prev: L, prevSelected: clean.selected, rest: false }, 'retag');
    if (worseThan(readerFaults(clean, T), fc, true)) continue;
    if (!samePlacements(solve({ ...clean, prev: T, prevSelected: clean.selected, rest: false }), T)) continue;
    if (ok) return T;
    rough = T;
  }
  return rough;
}

/** Plate i's drawn half-sizes (CSS px): body half-width, top of the fixing, body above and below the centre, fixing. */
interface Shape {
  s: number;
  w: number;
  top: number;
  btop: number;
  bot: number;
  fxw: number;
  fxb: number;
  /** the hovered size over the drawn size (1 for the selected plate) */
  hk: number;
  /** from the plate centre to the start of its name tag */
  gap: number;
}
function shapeOf(inp: Scene, i: number, sel: number): Shape {
  const d = inp.anchors[i].depth;
  const s = i === sel ? SELECTED_SCALE : 0.8 + 0.2 * Math.min(1, Math.max(0, d));
  const og = i === inp.origin;
  return {
    s,
    w: (og ? 17.5 : 14) * s,
    top: (og ? 27.5 : 25.5) * s,
    btop: (og ? 19.5 : 16) * s,
    bot: (og ? 19.5 : 16) * s,
    fxw: 5 * s,
    fxb: (og ? 17.5 : 15.5) * s,
    hk: i === sel ? 1 : Math.max(1, HOVER_SCALE / s),
    gap: ((og ? 16 : 14) + 7) * s,
  };
}
/** Shortest stem in direction (vx, vy) (unit) that keeps a plate with these half-sizes m px clear of its dot's centre. */
function stemFor(w: number, tp: number, bt: number, bo: number, fw: number, fb: number, vx: number, vy: number, m: number) {
  // the body clears the dot once it is past it sideways or vertically; so must the fixing
  const ux = Math.abs(vx);
  let tb = ux > 1e-6 ? (w + m) / ux : Infinity;
  let tf = ux > 1e-6 ? (fw + m) / ux : Infinity;
  if (vy > 1e-6) {
    tb = Math.min(tb, (bt + m) / vy);
    tf = Math.min(tf, (tp + m) / vy);
  } else if (vy < -1e-6) {
    tb = Math.min(tb, (bo + m) / -vy);
    tf = Math.min(tf, (m - fb) / -vy);
  }
  return Math.max(0, tb, tf);
}
/** The shortest stem a stand may have in direction (vx, vy): clear of its own dot by OWN_CLEAR (HOVER_CLEAR when hovered). */
function ownStem(S: Shape, vx: number, vy: number) {
  const t = stemFor(S.w, S.top, S.btop, S.bot, S.fxw, S.fxb, vx, vy, DOT_R + OWN_CLEAR + 0.2);
  if (S.hk <= 1) return t;
  const k = S.hk;
  return Math.max(t, stemFor(S.w * k, S.top * k, S.btop * k, S.bot * k, S.fxw * k, S.fxb * k, vx, vy, DOT_R + HOVER_CLEAR + 0.2));
}

/** The largest move of a drawn plate (opacity >= 0.04) from layout a to layout b. */
function slideOf(clean: Scene, a: Placement[], b: Placement[]) {
  let m = 0;
  for (let i = 0; i < a.length; i++) if (clean.anchors[i].depth > 0.02 + 0.04 * 0.16) m = Math.max(m, hyp(b[i].dx - a[i].dx, b[i].dy - a[i].dy));
  return m;
}

/* ---------- reader faults (used by the tidy only) ---------- */
// What a reader sees wrong in a layout, counted per kind, the way the lab's reader measure counts it:
// 0 a visible dot hidden under a plate or a tag, 1 a stem mostly hidden under plates, 2 the selected tag on
// another dot, 3 a stem running past another dot, 4 two plates pointing the opposite way to their dots,
// 5 the selected tag over a plate, 6 a plate over another dot, 7 a plate cut by the stage edge, 8 a tag cut
// by the stage edge, 9 the selected plate in the other left/right or up/down order to another pin than their
// dots (dots more than 24 px apart that way, plates more than 6 px out of order), 10 quiet names shown (not a
// fault; a tidy answer may not lose TIDY_NAMES of them against cold).
const FAULT_W = [3, 2, 3, 2, 3, 3, 2, 3, 1, 1];
const MILD = [false, false, false, false, false, false, false, false, true, true];
const NAMES = 10;
interface Faults {
  k: number[];
  score: number;
  /** the plates a fix could move: the ones hiding a dot, stem or plate, the ones on a hidden or bent stem, ... */
  who: boolean[];
}
/**
 * Is layout a worse to read than layout b: some kind of fault more often, and more faults overall? With
 * `names`, showing TIDY_NAMES or more fewer quiet names counts as a fault too (used to judge a tidy answer;
 * whether a tidy starts at all is judged on faults only, so a fault-free prev is never tidied).
 */
const worseThan = (a: Faults, b: Faults, names: boolean) => {
  let more = false;
  for (let k = 0; k < NAMES; k++) if (a.k[k] > b.k[k]) more = true;
  const lostNames = names ? Math.max(0, b.k[NAMES] - a.k[NAMES]) : 0;
  if (lostNames >= TIDY_NAMES) more = true;
  return more && a.score + lostNames > b.score;
};
function readerFaults(inp: Scene, pl: Placement[]): Faults {
  const { anchors, px, bounds } = inp;
  const n = anchors.length;
  const sel = inp.selected >= 0 && anchors[inp.selected].depth > 0.02 ? inp.selected : -1;
  type B4 = [number, number, number, number];
  const inBox = (x: number, y: number, b: B4 | null) => !!b && x > b[0] && x < b[2] && y > b[1] && y < b[3];
  const ax: number[] = [];
  const ay: number[] = [];
  const cx: number[] = [];
  const cy: number[] = [];
  const vis: boolean[] = [];
  const body: B4[] = [];
  const fix: B4[] = [];
  const tag: (B4 | null)[] = [];
  for (let i = 0; i < n; i++) {
    const a = anchors[i];
    const op = Math.min(1, Math.max(0, (a.depth - 0.02) / 0.16));
    const s = i === sel ? SELECTED_SCALE : 0.8 + 0.2 * Math.min(1, Math.max(0, a.depth));
    const og = i === inp.origin;
    const bw = og ? 17.5 : 14;
    const bh = og ? 19.5 : 16;
    const h0 = og ? 18 : 16;
    ax.push(a.x * px);
    ay.push(a.y * px);
    const x = a.x * px + pl[i].dx;
    const y = a.y * px + pl[i].dy;
    cx.push(x);
    cy.push(y);
    vis.push(op >= 0.3);
    body.push([x - bw * s, y - bh * s, x + bw * s, y + bh * s]);
    fix.push([x - 5 * s, y - (h0 + 9.5) * s, x + 5 * s, y - (h0 - 0.5) * s]);
    let t: B4 | null = null;
    if (op >= 0.04 && (i === sel || pl[i].tag)) {
      const W = (i === sel ? inp.tagWidths.lead[i] : inp.tagWidths.quiet[i]) * s;
      const H = ((i === sel ? 26 : 20) / 2) * s;
      const g = ((og ? 16 : 14) + 7) * s;
      t = pl[i].side === 'right' ? [x + g, y - H, x + g + W, y + H] : [x - g - W, y - H, x - g, y + H];
    }
    tag.push(t);
  }
  const k = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const who: boolean[] = anchors.map(() => false);
  const ov = (a: B4, b: B4) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
  const circ = (qx: number, qy: number, b: B4) => {
    const x = qx < b[0] ? b[0] : qx > b[2] ? b[2] : qx;
    const y = qy < b[1] ? b[1] : qy > b[3] ? b[3] : qy;
    const d = hyp(qx - x, qy - y);
    return d < DOT_R ? DOT_R - d + (inBox(qx, qy, b) ? DOT_R : 0) : 0;
  };
  const clipBy = (b: B4) => (bounds ? Math.max(bounds.x0 - b[0], b[2] - bounds.x1, bounds.y0 - b[1], b[3] - bounds.y1) : 0);
  const onStage = (i: number) => !bounds || (ax[i] >= bounds.x0 && ax[i] <= bounds.x1 && ay[i] >= bounds.y0 && ay[i] <= bounds.y1);
  for (let i = 0; i < n; i++) {
    if (!vis[i]) continue;
    // 1: stem hidden (sampled from 5 px out of the dot to the plate centre)
    const L = hyp(cx[i] - ax[i], cy[i] - ay[i]);
    const cover: boolean[] = anchors.map(() => false);
    if (L > 5) {
      // (only plates whose boxes reach the stem's bounding box can cover a point of it)
      const sx0 = Math.min(ax[i], cx[i]);
      const sx1 = Math.max(ax[i], cx[i]);
      const sy0 = Math.min(ay[i], cy[i]);
      const sy1 = Math.max(ay[i], cy[i]);
      const meets = (b: B4 | null) => !!b && b[0] < sx1 && b[2] > sx0 && b[1] < sy1 && b[3] > sy0;
      const near: number[] = [];
      for (let j = 0; j < n; j++) if (j !== i && vis[j] && (meets(body[j]) || meets(fix[j]) || (j === sel && meets(tag[j])))) near.push(j);
      let seen = 0;
      let outside = 0;
      for (let q = 0; q < 60; q++) {
        const t = (5 + ((L - 5) * (q + 0.5)) / 60) / L;
        const x = ax[i] + (cx[i] - ax[i]) * t;
        const y = ay[i] + (cy[i] - ay[i]) * t;
        if (inBox(x, y, body[i]) || inBox(x, y, fix[i])) continue;
        outside++;
        let cov = false;
        for (const j of near)
          if (inBox(x, y, body[j]) || inBox(x, y, fix[j]) || (j === sel && inBox(x, y, tag[j]))) {
            cov = true;
            cover[j] = true;
            break;
          }
        if (!cov) seen++;
      }
      const outL = (outside / 60) * (L - 5);
      if (outL > 8 && (seen / 60) * (L - 5) < 0.4 * outL) {
        k[1]++;
        who[i] = true;
        for (let j = 0; j < n; j++) if (cover[j]) who[j] = true;
      }
    }
    let hid = false;
    let lead = false;
    let past = false;
    for (let j = 0; j < n; j++) {
      if (!vis[j]) continue;
      // 0: this dot under a plate (its own too) or under another pin's tag
      if (inBox(ax[i], ay[i], body[j]) || inBox(ax[i], ay[i], fix[j]) || (j !== i && inBox(ax[i], ay[i], tag[j]))) {
        hid = true;
        who[j] = true;
      }
      if (j === i) continue;
      const tj = tag[j];
      // 2: this dot under (or within 3 px of) the selected tag
      if (j === sel && tj && inBox(ax[i], ay[i], [tj[0] - 3, tj[1] - 3, tj[2] + 3, tj[3] + 3])) {
        lead = true;
        who[sel] = true;
      }
      // 3: this pin's stem runs past another dot
      if (hyp(ax[j] - ax[i], ay[j] - ay[i]) > 8 && segDist(ax[i], ay[i], cx[i], cy[i], ax[j], ay[j]) < 5 && !inBox(ax[j], ay[j], body[i])) {
        past = true;
        who[i] = true;
      }
      // 6: this plate over another dot
      if (Math.max(circ(ax[j], ay[j], body[i]), circ(ax[j], ay[j], fix[i])) > 0.5) {
        k[6]++;
        who[i] = true;
      }
      // 5: the selected tag over this plate
      if (j === sel && tj && i !== sel && (ov(tj, body[i]) || ov(tj, fix[i]))) {
        k[5]++;
        who[i] = true;
        who[sel] = true;
      }
      // 4: reversed pair
      if (j > i) {
        const ddx = ax[j] - ax[i];
        const ddy = ay[j] - ay[i];
        const pdx = cx[j] - cx[i];
        const pdy = cy[j] - cy[i];
        const dl = hyp(ddx, ddy);
        const pll = hyp(pdx, pdy);
        if (dl > 15 && pll > 6 && (ddx * pdx + ddy * pdy) / (dl * pll) < -0.2) {
          k[4]++;
          who[i] = true;
          who[j] = true;
        }
        // 9: the selected plate out of order with this one
        const outX = Math.abs(ddx) > 24 && Math.abs(pdx) > 6 && Math.sign(pdx) !== Math.sign(ddx);
        const outY = Math.abs(ddy) > 24 && Math.abs(pdy) > 6 && Math.sign(pdy) !== Math.sign(ddy);
        if ((i === sel || j === sel) && (outX || outY)) {
          k[9]++;
          who[i] = true;
          who[j] = true;
        }
      }
    }
    if (hid) k[0]++;
    if (lead) k[2]++;
    if (past) k[3]++;
    // 7, 8: cut by the stage edge (only while the dot itself is on the stage)
    if (onStage(i) && clipBy([body[i][0], fix[i][1], body[i][2], body[i][3]]) > 0.5) {
      k[7]++;
      who[i] = true;
    }
    const ti = tag[i];
    if (ti && onStage(i) && clipBy(ti) > 0.5) {
      k[8]++;
      who[i] = true;
    }
    if (ti && i !== sel) k[NAMES]++;
  }
  let score = 0;
  for (let q = 0; q < NAMES; q++) score += FAULT_W[q] * k[q];
  return { k, score, who };
}

/** Do two results place every pin the same way? (A missing entry is never the same as anything.) */
const samePlacements = (a: (Placement | null)[], b: (Placement | null)[]) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const p = a[i];
    const q = b[i];
    if (!p || !q || p.dx !== q.dx || p.dy !== q.dy || p.side !== q.side || p.tag !== q.tag) return false;
  }
  return true;
};

/**
 * The input with anything unusable replaced, so no NaN can reach the layout: anchors that are not
 * finite are hidden (depth 0); px must be finite and > 0 (else 1); bounds must be finite and not
 * inverted (else none); tag widths must be finite and > 0 (else 80); selected / hover / origin must
 * be indexes (else -1); prev must be an array of n entries (each entry is checked later).
 */
function sanitise(input: PlaceInput): Scene {
  const raw = Array.isArray(input.anchors) ? input.anchors : [];
  const anchors: Anchor[] = raw.map((a) =>
    a && Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.depth) ? { x: a.x, y: a.y, depth: a.depth } : { x: C, y: C, depth: 0 },
  );
  const n = anchors.length;
  const px = Number.isFinite(input.px) && input.px > 0 ? input.px : 1;
  const b = input.bounds;
  const bounds = b && Number.isFinite(b.x0) && Number.isFinite(b.x1) && Number.isFinite(b.y0) && Number.isFinite(b.y1) && b.x1 > b.x0 && b.y1 > b.y0 ? b : undefined;
  const widths = (list: number[] | undefined) => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const w = Array.isArray(list) ? list[i] : undefined;
      out.push(typeof w === 'number' && Number.isFinite(w) && w > 0 ? w : 80);
    }
    return out;
  };
  const tw = input.tagWidths;
  const index = (k: unknown) => (typeof k === 'number' && Number.isInteger(k) && k >= 0 && k < n ? k : -1);
  return {
    anchors,
    origin: index(input.origin),
    px,
    tagWidths: { lead: widths(tw ? tw.lead : undefined), quiet: widths(tw ? tw.quiet : undefined) },
    bounds,
    selected: index(input.selected),
    hover: index(input.hover),
    prev: Array.isArray(input.prev) && input.prev.length === n ? input.prev.map(cleanEntry) : undefined,
    prevSelected: typeof input.prevSelected === 'number' ? input.prevSelected : undefined,
    rest: input.rest === true,
  };
}

/**
 * How solve() treats prev: 'step' is an ordinary call (cold without prev, one warm frame with it);
 * 'repair' (tidy only) lays the plates out afresh like a cold call, but every plate may also stay where prev
 * has it and pays moveW per px of moving, so plates that are fine stay and the others move to the
 * nearest good spot; 'retag' (tidy only) keeps every plate exactly where prev has it and only fits the
 * quiet names again, as a cold call would.
 */
type Mode = 'step' | 'repair' | 'retag';

/**
 * One call's worth of work: a cold layout, or one warm frame from prev (mode 'step'), or one of the
 * tidy's helpers (above). `movable` (repair only): plates not marked stay where prev has them, if that
 * spot is legal.
 */
function solve(input: Scene, mode: Mode = 'step', moveW = TIDY_MOVE_W[0], movable?: boolean[]): Placement[] {
  const { anchors, px, bounds } = input;
  const n = anchors.length;
  const org = input.origin;
  const tw = input.tagWidths;
  const steepW = px < SMALL_PX ? STEEP_W : 0; // (the steep stem charge is for small globes only)
  const leadW = (i: number) => {
    const w = tw && tw.lead ? tw.lead[i] : undefined;
    return typeof w === 'number' && Number.isFinite(w) ? w : 80;
  };
  const quietW = (i: number) => {
    const w = tw && tw.quiet ? tw.quiet[i] : undefined;
    return typeof w === 'number' && Number.isFinite(w) ? w : 80;
  };
  const depthOf = (i: number) => (Number.isFinite(anchors[i].depth) ? anchors[i].depth : 0);
  const liveIdx = (k: number) => (Number.isInteger(k) && k >= 0 && k < n && depthOf(k) > 0.02 ? k : -1);
  const sel = liveIdx(input.selected);
  const hovRaw = liveIdx(input.hover);
  const hov = hovRaw !== sel ? hovRaw : -1;

  /* ---------- prev, sanitised ---------- */
  const P = Array.isArray(input.prev) && input.prev.length === n ? input.prev : undefined;
  const prevOk: boolean[] = [];
  let warm = false;
  for (let i = 0; i < n; i++) {
    const ok = prevEntryOk(P ? P[i] : undefined);
    prevOk.push(ok);
    if (ok) warm = true;
  }
  const prevSide = (i: number): Side | null => (P && P[i] ? (P[i] as Placement).side : null);
  const prevTag = (i: number) => warm && !!P && !!P[i] && (P[i] as Placement).tag === true;
  const prevSelected = typeof input.prevSelected === 'number' ? input.prevSelected : input.selected;
  const fresh = warm && prevSelected !== input.selected;

  /* ---------- per-pin geometry ---------- */
  const ax: number[] = [];
  const ay: number[] = [];
  const live: boolean[] = [];
  const op: number[] = [];
  const vw: number[] = [];
  const sc: number[] = [];
  const hw: number[] = [];
  const top: number[] = [];
  const btop: number[] = [];
  const bot: number[] = [];
  const fxw: number[] = [];
  const fxb: number[] = [];
  const mob: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = anchors[i];
    ax.push(Number.isFinite(a.x) ? a.x * px : 0);
    ay.push(Number.isFinite(a.y) ? a.y * px : 0);
    const d = depthOf(i);
    live.push(d > 0.02);
    const o = Math.min(1, Math.max(0, (d - 0.02) / 0.16));
    op.push(o);
    vw.push(Math.min(1, o / 0.3));
    const s = i === sel ? SELECTED_SCALE : 0.8 + 0.2 * Math.min(1, Math.max(0, d));
    sc.push(s);
    const og = i === org;
    hw.push((og ? 17.5 : 14) * s);
    top.push((og ? 27.5 : 25.5) * s);
    btop.push((og ? 19.5 : 16) * s);
    bot.push((og ? 19.5 : 16) * s);
    fxw.push(5 * s);
    fxb.push((og ? 17.5 : 15.5) * s);
    // how readily a plate gives way in a push: a faint one (nobody sees it move) almost alone, the selected plate never, the origin less
    // (a selected pin still rising over the horizon yields like a faint one: it is the newcomer, and
    // shoving the plates already standing there would make them leap)
    // Among faint plates the fainter one gives way much more readily: a dot just rising over the horizon
    // (Seattle beside Richmond) must not shove the faint plate already standing there.
    mob.push(o < 0.3 || (i === sel && o < SEL_FIRM) ? 100 * (0.3 / (Math.min(o, 0.3) + 0.003)) ** 2 : i === sel ? 0 : og ? 0.6 : 1);
  }

  /* ---------- walls ---------- */
  // Stage walls for plate centres. A plate stays inside the stage (inset) while its dot is inside;
  // once the dot is outside, the wall falls back twice as fast as the dot goes out, so nothing jumps
  // when a dot crosses the edge and the plate soon keeps whatever side of its dot it was on.
  const WX0: number[] = [];
  const WX1: number[] = [];
  const WY0: number[] = [];
  const WY1: number[] = [];
  for (let i = 0; i < n; i++) {
    WX0.push(bounds ? bounds.x0 - 2 * Math.max(0, bounds.x0 - ax[i]) + INSET + hw[i] : -Infinity);
    WX1.push(bounds ? bounds.x1 + 2 * Math.max(0, ax[i] - bounds.x1) - INSET - hw[i] : Infinity);
    WY0.push(bounds ? bounds.y0 - 2 * Math.max(0, bounds.y0 - ay[i]) + INSET + top[i] : -Infinity);
    WY1.push(bounds ? bounds.y1 + 2 * Math.max(0, ay[i] - bounds.y1) - INSET - bot[i] : Infinity);
  }
  const wallX0 = (i: number) => WX0[i];
  const wallX1 = (i: number) => WX1[i];
  const wallY0 = (i: number) => WY0[i];
  const wallY1 = (i: number) => WY1[i];
  const wallPen = (i: number, x: number, y: number) =>
    bounds ? Math.max(0, WX0[i] - x) + Math.max(0, x - WX1[i]) + Math.max(0, WY0[i] - y) + Math.max(0, y - WY1[i]) : 0;
  /** How far plate i at (x, y) is into the EDGE_ZONE strip inside its walls (it moves away early, before the edge catches it). */
  const edgePen = (i: number, x: number, y: number) =>
    bounds ? Math.max(0, WX0[i] + EDGE_ZONE - x) + Math.max(0, x - WX1[i] + EDGE_ZONE) + Math.max(0, WY0[i] + EDGE_ZONE - y) + Math.max(0, y - WY1[i] + EDGE_ZONE) : 0;
  const clampX = (i: number, x: number) => (x < WX0[i] ? WX0[i] : x > WX1[i] ? WX1[i] : x);
  const clampY = (i: number, y: number) => (y < WY0[i] ? WY0[i] : y > WY1[i] ? WY1[i] : y);

  /* ---------- plate shapes ---------- */
  /** How deep dot (qx, qy) with radius r reaches into plate i's drawn shape (body plus fixing) centred at (x, y). */
  const dotPen = (i: number, x: number, y: number, qx: number, qy: number, r: number) =>
    Math.max(boxPen(qx, qy, r, x - hw[i], y - btop[i], x + hw[i], y + bot[i]), boxPen(qx, qy, r, x - fxw[i], y - top[i], x + fxw[i], y - fxb[i]));
  // A hovered plate is drawn at HOVER_SCALE but never moves, so every plate keeps its own dot clear at that size
  // too (by HOVER_CLEAR): hovering a pin never hides its own dot. hs = the scale it is drawn at when hovered.
  const hs = (i: number) => (i === sel ? sc[i] : Math.max(sc[i], HOVER_SCALE));
  /** How deep plate i's own dot reaches into its shape at (x, y): m px clearance at the drawn size, HOVER_CLEAR at the hovered size. */
  const ownPen = (i: number, x: number, y: number, m: number) => {
    const p = dotPen(i, x, y, ax[i], ay[i], DOT_R + m);
    const k = hs(i) / sc[i];
    if (k <= 1) return p;
    const qx = ax[i];
    const qy = ay[i];
    const r = DOT_R + HOVER_CLEAR;
    const ph = Math.max(
      boxPen(qx, qy, r, x - hw[i] * k, y - btop[i] * k, x + hw[i] * k, y + bot[i] * k),
      boxPen(qx, qy, r, x - fxw[i] * k, y - top[i] * k, x + fxw[i] * k, y - fxb[i] * k),
    );
    return Math.max(p, ph);
  };
  /**
   * Is (x, y) a fair spot for plate i against its own dot: OWN_CLEAR clear as drawn (SLOP allowed for
   * rounding), and never inside what the warm frame's own-dot rule (OWN_MIN, HOVER_CLEAR hovered) would
   * push it out of. (A spot the search picks that the own-dot rule then pushes back out of, while the
   * stage edge pushes it in, would walk a plate along the edge by rounding steps for ever.)
   */
  const spotOk = (i: number, x: number, y: number) => ownPen(i, x, y, OWN_CLEAR) <= SLOP && ownPen(i, x, y, OWN_MIN) <= 0;
  /** Shortest stem in direction (vx, vy) that keeps plate i m px clear of its own dot's centre (and HOVER_CLEAR at the hovered size). */
  const minStem = (i: number, vx: number, vy: number, m: number) => {
    const t = stemFor(hw[i], top[i], btop[i], bot[i], fxw[i], fxb[i], vx, vy, m);
    const k = hs(i) / sc[i];
    if (k <= 1) return t;
    return Math.max(t, stemFor(hw[i] * k, top[i] * k, btop[i] * k, bot[i] * k, fxw[i] * k, fxb[i] * k, vx, vy, DOT_R + HOVER_CLEAR + 0.2));
  };

  // Shared layout state. The helpers below read these; they are written in a few places only:
  // X/Y (plate centres in CSS px) by restOk (the layout as drawn now), by the search's seat(), the
  // backstop, the relax and the warm glide and pushes; selTag and selSide (the selected tag box and its
  // side) by restOk, seat() and the warm glide; anyDist by the candidate loop (see near()).
  const X: number[] = new Array(n).fill(0);
  const Y: number[] = new Array(n).fill(0);
  /** Overlap of plate i at (x, y) with plate j where it is now, clear space g included (full boxes, fixing included). */
  const pairPen = (i: number, x: number, y: number, j: number, g: number) => {
    const r = x - X[j] + hw[i] + hw[j] + g;
    const l = X[j] - x + hw[i] + hw[j] + g;
    const d = y + bot[i] + g - (Y[j] - top[j]);
    const u = Y[j] + bot[j] + g - (y - top[i]);
    const m = Math.min(r, l, d, u);
    return m > 0 ? m : 0;
  };
  const platePen = (i: number, x: number, y: number, g: number) => {
    let p = 0;
    for (let j = 0; j < n; j++) if (j !== i && live[j]) p = Math.max(p, pairPen(i, x, y, j, g));
    return p;
  };

  /* ---------- tags ---------- */
  const tagBoxAt = (i: number, x: number, y: number, side: Side, lead: boolean, s = sc[i]): Box => {
    const W = (lead ? leadW(i) : quietW(i)) * s;
    const H = ((lead ? 26 : 20) / 2) * s;
    const g = ((i === org ? 16 : 14) + 7) * s;
    return side === 'right' ? [x + g, y - H, x + g + W, y + H] : [x - g - W, y - H, x - g, y + H];
  };
  const clipOf = (b: Box) =>
    bounds ? Math.max(0, bounds.x0 + INSET - b[0], b[2] - (bounds.x1 - INSET), bounds.y0 + INSET - b[1], b[3] - (bounds.y1 - INSET)) : 0;
  const ovArea = (a: Box, b: Box) =>
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const defaultSide = (i: number): Side => (Number.isFinite(anchors[i].x) && anchors[i].x > C + R * 0.45 ? 'left' : 'right');
  // The selected tag's box where it is now (null: no selected pin, or the selected plate is being
  // placed itself). Set by restOk, seat() and the warm glide; read by tagPen, pairCost and the quiet tags.
  let selTag: Box | null = null;
  /** Plate i at (x, y) against the selected tag (clear space GAP). */
  const tagPen = (i: number, x: number, y: number) => {
    if (!selTag || i === sel) return 0;
    const t = selTag;
    const e = Math.min(x + hw[i] + GAP - t[0], t[2] + GAP - (x - hw[i]), y + bot[i] + GAP - t[1], t[3] + GAP - (y - top[i]));
    return e > 0 ? e : 0;
  };
  /** Other dots under plate i at (x, y), weighted by how visible they are. */
  const dotsPen = (i: number, x: number, y: number) => {
    let p = 0;
    for (let k = 0; k < n; k++) if (k !== i && live[k]) p += vw[k] * dotPen(i, x, y, ax[k], ay[k], DOT_R + DOT_CLEAR);
    return p;
  };
  /** Everything but other plates: other dots, the selected tag, walls. */
  const softPen = (i: number, x: number, y: number) => tagPen(i, x, y) * 2 + wallPen(i, x, y) * 2 + dotsPen(i, x, y);

  /* ---------- stands ---------- */
  const OWN_M = DOT_R + OWN_CLEAR;
  const midX = bounds ? (bounds.x0 + bounds.x1) / 2 : C * px;
  const standAt = (i: number, pref: number): [number, number] | null => {
    for (let k = 0; k <= 36; k++) {
      for (const sgn of k === 0 ? [1] : [pref, -pref]) {
        const t = -Math.PI / 2 + sgn * k * (Math.PI / 36);
        const vx = Math.cos(t);
        const vy = Math.sin(t);
        const r = minStem(i, vx, vy, OWN_M + 0.2);
        const x = clampX(i, ax[i] + r * vx);
        const y = clampY(i, ay[i] + r * vy);
        if (!spotOk(i, x, y)) continue;
        return [x, y];
      }
    }
    return null;
  };
  /** Near the top edge the stand slides sideways along the top of the dot, so it never leaps from above to beside. */
  const standTop = (i: number, pref: number): [number, number] | null => {
    if (!bounds) return null;
    const yUp = ay[i] - (bot[i] + OWN_M + 0.5);
    const room = yUp - wallY0(i);
    if (room >= TOP_EASE) return null;
    const side = hw[i] + OWN_M + 0.5;
    for (const sg of [pref, -pref]) {
      const t = room > 0 ? (1 - room / TOP_EASE) * side : side;
      const x = ax[i] + sg * t;
      if (x < wallX0(i) || x > wallX1(i)) continue;
      const y = Math.max(yUp, wallY0(i));
      if (y > wallY1(i) || !spotOk(i, x, y)) continue;
      return [x, y];
    }
    return null;
  };
  const homeX: number[] = [];
  const homeY: number[] = [];
  for (let i = 0; i < n; i++) {
    const pref = ax[i] < midX ? 1 : -1;
    const st = standTop(i, pref) ?? standAt(i, pref) ?? [ax[i], ay[i] - (bot[i] + OWN_M)];
    homeX.push(st[0]);
    homeY.push(st[1]);
  }

  // dots more than 8 px apart (a stem may pass close to the other dot)
  const far8: boolean[] = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) far8.push(hyp(ax[k] - ax[i], ay[k] - ay[i]) > 8);

  /* ---------- the selected plate and its tag ---------- */
  const selGap = sel >= 0 ? ((sel === org ? 16 : 14) + 7) * sc[sel] : 0;
  const selW = sel >= 0 ? leadW(sel) * sc[sel] : 0;
  /** How far the selected plate's centre at x must move inward so its tag on `side` stays on the stage. */
  const tagShift = (x: number, side: Side) => {
    if (!bounds) return 0;
    return side === 'left'
      ? Math.max(0, Math.min(bounds.x0, ax[sel]) + INSET + selGap + selW - x)
      : Math.max(0, x + selGap + selW - (Math.max(bounds.x1, ax[sel]) - INSET));
  };
  const selTagAt = (x: number, y: number, side: Side): Box => {
    const H = 13 * sc[sel];
    return side === 'right' ? [x + selGap, y - H, x + selGap + selW, y + H] : [x - selGap - selW, y - H, x - selGap, y + H];
  };
  // warm: the selected tag keeps its side unless the other side is clearly better (not on a fresh selection)
  const keptSide: Side | null = sel >= 0 && !fresh && prevTag(sel) ? prevSide(sel) : null;
  /**
   * What the selected plate at (x, y) with its tag on `side` costs on its own: covering a dot (plate
   * or tag) is nearly forbidden, then the tag off the stage, the stem, the swing away from straight up
   * (notch: in 5-degree steps), and changing the tag's side.
   */
  const selUnary = (x: number, y: number, side: Side, notch: number) => {
    if (ownPen(sel, x, y, OWN_MIN) > 0) return Infinity;
    const L = hyp(x - ax[sel], y - ay[sel]);
    let c = Math.abs(notch) * 1.5 + L * 0.5 + Math.max(0, L - STEEP_AT) * steepW + (keptSide && side !== keptSide ? SIDE_KEEP : 0);
    const tb = selTagAt(x, y, side);
    c += clipOf(tb) * 1000 + wallPen(sel, x, y) * 1000 + edgePen(sel, x, y) * EDGE_W;
    for (let q = 0; q < n; q++) {
      if (q === sel || !live[q]) continue;
      const pen = dotPen(sel, x, y, ax[q], ay[q], DOT_R + DOT_CLEAR);
      if (pen > 0) c += vw[q] * (DOT_C + DOT_K * pen);
      const tp = boxPen(ax[q], ay[q], DOT_R + TAG_DOT_CLEAR, tb[0], tb[1], tb[2], tb[3]);
      if (tp > 0) c += vw[q] * (SEL_TAG_DOT_C + DOT_K * tp);
      else if (pen <= 0 && far8[sel * n + q] && segDist(ax[sel], ay[sel], x, y, ax[q], ay[q]) < DOT_R) c += vw[q] * SD_HARD;
    }
    return c;
  };

  /* ---------- the layout (the target) ---------- */
  /** How many of plate i's neighbours it is scrambled with at (x, y): crossing stems, plates out of order, a stem past a dot. */
  const geoBad = (i: number, x: number, y: number) => {
    let b = 0;
    for (let j = 0; j < n; j++) {
      if (j === i || !live[j] || vw[j] < 0.5) continue;
      const dax = ax[j] - ax[i];
      const day = ay[j] - ay[i];
      const pdx = X[j] - x;
      const pdy = Y[j] - y;
      if (segCross(ax[i], ay[i], x, y, ax[j], ay[j], X[j], Y[j])) b++;
      if (Math.abs(dax) > 24 && Math.sign(pdx) !== Math.sign(dax) && Math.abs(pdx) > 6) b++;
      if (Math.abs(day) > 24 && Math.sign(pdy) !== Math.sign(day) && Math.abs(pdy) > 6) b++;
      const dl = hyp(dax, day);
      const pl = hyp(pdx, pdy);
      if (dl > 15 && pl > 6 && (dax * pdx + day * pdy) / (dl * pl) < -0.2) b++;
      if (dl > 8 && segDist(ax[i], ay[i], x, y, ax[j], ay[j]) < DOT_R + 0.5 && boxPen(ax[j], ay[j], 0.01, x - hw[i], y - btop[i], x + hw[i], y + bot[i]) === 0) b++;
    }
    return b;
  };
  /** Plate j at (x, y) against the selected tag box tb: the plate under it, or its stem running under it. */
  const vsTag = (tb: Box, j: number, x: number, y: number) => {
    let c = 0;
    const e = Math.min(x + hw[j] + GAP - tb[0], tb[2] + GAP - (x - hw[j]), y + bot[j] + GAP - tb[1], tb[3] + GAP - (y - top[j]));
    if (e > 0) c += TAG_C + TAG_K * e;
    if (segUnder(ax[j], ay[j], x, y, tb[0], tb[1], tb[2], tb[3])) c += UNDER_W * 2;
    return c;
  };
  // (the tidy repair is judged on hidden stems, so it weighs a stem under a plate more)
  const underW = mode === 'repair' ? UNDER_W_TIDY : UNDER_W;
  /**
   * Cost of plate i at (x, y) next to plate j where it is now: overlap, order of their dots, crossing
   * stems, stems under plates, and the selected tag (tb: plate i's own tag when i is the selected pin).
   */
  const pairCost = (i: number, x: number, y: number, j: number, tb: Box | null) => {
    let c = 0;
    const pen = pairPen(i, x, y, j, GAP);
    if (pen > 0) c += OVL_C + OVL_K * pen;
    if (mode === 'repair' && slideFromPrev(i, x, y, j)) c += PATH_C;
    if (j === sel && selTag) c += vsTag(selTag, i, x, y);
    else if (i === sel && tb) c += vsTag(tb, j, X[j], Y[j]);
    const gw = Math.min(vw[i], vw[j]);
    if (gw <= 0) return c;
    const dax = ax[j] - ax[i];
    const day = ay[j] - ay[i];
    const pdx = X[j] - x;
    const pdy = Y[j] - y;
    if (Math.abs(dax) > 20) {
      const rev = -Math.sign(dax) * pdx;
      if (rev > 2) c += gw * ORD_W * Math.min(1, (rev - 2) / 6);
    }
    if (Math.abs(day) > 20) {
      const rev = -Math.sign(day) * pdy;
      if (rev > 2) c += gw * ORD_W * Math.min(1, (rev - 2) / 6);
    }
    const dl = hyp(dax, day);
    const pl = hyp(pdx, pdy);
    if (dl > 13 && pl > 4) {
      const cs = (dax * pdx + day * pdy) / (dl * pl);
      if (cs < 0) c += gw * REV_W * Math.min(1, -cs / 0.3);
    }
    if (segCross(ax[i], ay[i], x, y, ax[j], ay[j], X[j], Y[j])) c += gw * CROSS_W;
    if (segUnder(ax[i], ay[i], x, y, X[j] - hw[j], Y[j] - btop[j], X[j] + hw[j], Y[j] + bot[j])) c += gw * underW;
    if (segUnder(ax[j], ay[j], X[j], Y[j], x - hw[i], y - btop[i], x + hw[i], y + bot[i])) c += gw * underW;
    return c;
  };
  /** What plate i (not the selected one) at (x, y) costs on its own: stem, direction, dots covered, stems past dots, walls. */
  const unaryAt = (i: number, x: number, y: number) => {
    const L = hyp(x - ax[i], y - ay[i]);
    let u = stemCost(L, steepW) + ANG_W * (1 + (L > 1e-6 ? (y - ay[i]) / L : 0)) * 0.5;
    const rr = DOT_R + DOT_CLEAR;
    const sx0 = Math.min(ax[i], x) - DOT_R - 1;
    const sx1 = Math.max(ax[i], x) + DOT_R + 1;
    const sy0 = Math.min(ay[i], y) - DOT_R - 1;
    const sy1 = Math.max(ay[i], y) + DOT_R + 1;
    for (let k = 0; k < n; k++) {
      if (k === i || !live[k]) continue;
      const qx = ax[k];
      const qy = ay[k];
      // (quick rejects first: most dots are nowhere near this spot)
      if (qx > x - hw[i] - rr && qx < x + hw[i] + rr && qy > y - top[i] - rr && qy < y + bot[i] + rr) {
        const dp = dotPen(i, x, y, qx, qy, rr);
        if (dp > 0) {
          u += vw[k] * (DOT_C + DOT_K * dp);
          continue;
        }
      }
      if (qx > sx0 && qx < sx1 && qy > sy0 && qy < sy1 && far8[i * n + k]) {
        const sd = segDist(ax[i], ay[i], x, y, qx, qy);
        if (sd < DOT_R + 1) u += vw[k] * (sd < DOT_R ? SD_HARD : SD_C);
      }
    }
    return u + wallPen(i, x, y) * 50 + edgePen(i, x, y) * EDGE_W;
  };

  /*
   * Candidate spots. Other plates: NA directions around the dot x a few stem lengths, cheapest first
   * by stem and direction alone. The selected plate: 5-degree notches x a few stem lengths x both tag
   * sides, slid inward so its tag stays on the stage (SEL_ORDER). What a spot costs on its own is
   * worked out only when the search gets to it. On a warm call each plate also has one more
   * candidate: where it is now, with a bonus for staying.
   */
  // warm: where each plate is drawn now (NaN when prev has nothing usable for it)
  const NX: number[] = [];
  const NY: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = P ? P[i] : null;
    NX.push(warm && p ? ax[i] + p.dx : NaN);
    NY.push(warm && p ? ay[i] + p.dy : NaN);
  }
  /**
   * Tidy repair: would plate i sliding from where prev has it to (x, y), while plate j slides from where
   * prev has it to where it is now, pass over j on the way? (Both drawn; see slideMeets.)
   */
  const slideFromPrev = (i: number, x: number, y: number, j: number) => {
    if (NX[i] !== NX[i] || NX[j] !== NX[j] || op[i] < 0.04 || op[j] < 0.04) return false;
    return slideMeets(NX[j] - NX[i], NY[j] - NY[i], X[j] - x, Y[j] - y, hw[i] + hw[j], top[i] + bot[j], bot[i] + top[j]);
  };
  /**
   * Warm: is (x, y) close enough to where plate i is now to be a candidate? Returns the cost of moving
   * there, or -1 if it is too far. anyDist is set by the candidate loop for its second pass, when no spot
   * of the plate was close enough: then any distance will do.
   */
  let anyDist = false;
  const near = (i: number, x: number, y: number) => {
    if (NX[i] !== NX[i] || (fresh && i === sel)) return 0;
    const d = hyp(x - NX[i], y - NY[i]);
    if (mode === 'repair') return d * moveW;
    return d > WARM_R && !anyDist ? -1 : d * MOVE_W;
  };
  let selSide: Side = keptSide ?? 'right';
  /**
   * Warm: is the layout as drawn now fine as it is? Then it stays exactly as it is (no search, no
   * glide): plates ride on their dots until something is wrong. Fine means no plate on another plate,
   * on its own dot, over a visible dot, under the selected tag or off the stage; the selected tag on
   * the stage and off the dots; no crossing stems, plates out of their dots' order or stems past dots.
   * Writes X/Y (the layout as drawn now, hidden pins at their stands) and selTag as it checks, so when it
   * says yes the layout is already in place.
   */
  const restOk = () => {
    if (!warm || fresh || (sel >= 0 && !keptSide)) return false;
    for (let i = 0; i < n; i++) {
      if (live[i] && !prevOk[i]) return false;
      X[i] = live[i] ? NX[i] : homeX[i];
      Y[i] = live[i] ? NY[i] : homeY[i];
    }
    let tb: Box | null = null;
    if (sel >= 0) {
      tb = selTagAt(X[sel], Y[sel], keptSide as Side);
      if (clipOf(tb) > 0.5) return false;
    }
    selTag = tb;
    for (let i = 0; i < n; i++) {
      if (!live[i]) continue;
      const x = X[i];
      const y = Y[i];
      if (ownPen(i, x, y, OWN_MIN) > 0 || edgePen(i, x, y) > EDGE_ZONE / 2) return false;
      for (let j = i + 1; j < n; j++) if (live[j] && pairPen(i, x, y, j, WARM_GAP) > 0) return false;
      if (op[i] < 0.25) continue;
      if (tagPen(i, x, y) > GAP || hyp(x - ax[i], y - ay[i]) > REST_STEM) return false;
      for (let k = 0; k < n; k++) {
        if (k === i || !live[k] || op[k] < 0.25) continue;
        if (dotPen(i, x, y, ax[k], ay[k], DOT_R + 0.5) > 0) return false;
        if (segUnder(ax[i], ay[i], x, y, X[k] - hw[k], Y[k] - btop[k], X[k] + hw[k], Y[k] + bot[k])) return false;
        if (tb && i === sel && boxPen(ax[k], ay[k], DOT_R + 0.5, tb[0], tb[1], tb[2], tb[3]) > 0) return false;
      }
      if (geoBad(i, x, y) > 0) return false;
    }
    return true;
  };
  if (mode === 'retag' && warm) {
    for (let i = 0; i < n; i++) {
      X[i] = live[i] && prevOk[i] ? NX[i] : homeX[i];
      Y[i] = live[i] && prevOk[i] ? NY[i] : homeY[i];
    }
    selSide = keptSide ?? (sel >= 0 ? prevSide(sel) : null) ?? 'right';
  } else if (mode === 'step' && restOk()) {
    selSide = keptSide ?? 'right';
  } else {
    const ids: number[] = [];
    if (sel >= 0) ids.push(sel);
    for (let i = 0; i < n; i++) if (live[i] && i !== sel) ids.push(i);
    const CX: number[][] = [];
    const CY: number[][] = [];
    const CB: number[][] = [];
    const CU: number[][] = [];
    const CE: number[][] = []; // the part of a spot's cost known up front: moving there (warm), sliding the selected tag inward
    const CS: Side[] = []; // the selected plate's candidates: tag side (index m)
    const CK: number[] = []; // ... and notch
    const KX: number[] = [];
    const KY: number[] = [];
    const KU: number[] = [];
    for (const i of ids) {
      const xs: number[] = [];
      const ys: number[] = [];
      const bs: number[] = [];
      const ss: Side[] = [];
      const ks: number[] = [];
      const es: number[] = [];
      // (warm: only spots near where the plate is now; if there are none, any spot. A repair plate that
      // may not move gets no spots: it keeps where prev has it, below)
      const pinned = mode === 'repair' && !!movable && !movable[i] && prevOk[i] && ownPen(i, NX[i], NY[i], OWN_MIN) <= 0 && wallPen(i, NX[i], NY[i]) <= 0.5 && (i !== sel || !!keptSide);
      anyDist = false;
      for (let pass = 0; pass < 2 && !xs.length && !pinned; pass++, anyDist = true) {
        if (i === sel) {
          for (const [k, e] of SEL_ORDER) {
            const t = -Math.PI / 2 + k * (Math.PI / 36);
            const vx = Math.cos(t);
            const vy = Math.sin(t);
            const r = minStem(sel, vx, vy, OWN_M + 0.2) + e;
            const y = clampY(sel, ay[sel] + r * vy);
            for (const side of ['right', 'left'] as Side[]) {
              const x0 = ax[sel] + r * vx;
              const sh = tagShift(x0, side);
              const x = clampX(sel, x0 + (side === 'left' ? sh : -sh));
              const mv = near(sel, x, y);
              if (mv < 0) continue;
              xs.push(x);
              ys.push(y);
              // (the slide that keeps the tag on the stage is part of the base cost: it is known already)
              const ex = sh * 3 + Math.max(0, sh - SEL_SHIFT_MAX) * 20 + mv;
              es.push(ex);
              bs.push(Math.abs(k) * 1.5 + e * 0.5 + ex);
              ss.push(side);
              ks.push(k);
            }
          }
          // near the top edge: the same continuous sideways slide as the other plates' stands
          const st = standTop(sel, ax[sel] < midX ? 1 : -1);
          if (st)
            for (const side of ['right', 'left'] as Side[]) {
              const sh = tagShift(st[0], side);
              const x = clampX(sel, st[0] + (side === 'left' ? sh : -sh));
              const mv = near(sel, x, st[1]);
              if (mv < 0) continue;
              xs.push(x);
              ys.push(st[1]);
              es.push(sh * 3 + mv);
              bs.push(sh * 3 + mv);
              ss.push(side);
              ks.push(0);
            }
        } else {
          for (let a = 0; a < NA; a++) {
            const vx = DIR_X[a];
            const vy = DIR_Y[a];
            const r0 = minStem(i, vx, vy, OWN_M + 0.2);
            for (const e of EXTRA) {
              const x0 = ax[i] + (r0 + e) * vx;
              const y0 = ay[i] + (r0 + e) * vy;
              const x = clampX(i, x0);
              const y = clampY(i, y0);
              // (the stem r0 already clears the own dot; only a spot the stage edge pulled back needs a check)
              if ((x !== x0 || y !== y0) && !spotOk(i, x, y)) continue;
              const mv = near(i, x, y);
              if (mv < 0) continue;
              const L = hyp(x - ax[i], y - ay[i]);
              xs.push(x);
              ys.push(y);
              es.push(mv);
              bs.push(stemCost(L, steepW) + ANG_W * (1 + (L > 1e-6 ? (y - ay[i]) / L : 0)) * 0.5 + mv);
            }
          }
        }
      }
      // cheapest first (stable for equal costs)
      const idx = bs.map((_, m) => m).sort((p, q) => bs[p] - bs[q] || p - q);
      CX.push(idx.map((m) => xs[m]));
      CY.push(idx.map((m) => ys[m]));
      CB.push(idx.map((m) => bs[m]));
      CE.push(idx.map((m) => es[m]));
      if (i === sel)
        for (const m of idx) {
          CS.push(ss[m]);
          CK.push(ks[m]);
        }
      CU.push(CX[CX.length - 1].map(() => NaN));
      KX.push(NaN);
      KY.push(NaN);
      KU.push(NaN);
    }
    // the selected plate first (it takes the most room), then the most crowded pins
    const crowd = ids.map((i) => ids.reduce((m, k) => m + (k !== i && hyp(ax[k] - ax[i], ay[k] - ay[i]) < 60 ? 1 : 0), 0));
    const ord = ids.map((_, q) => q).sort((p, q) => Number(ids[q] === sel) - Number(ids[p] === sel) || crowd[q] - crowd[p] || ids[p] - ids[q]);
    // warm: where each plate is drawn now is a candidate too (if it is a legal spot)
    if (warm)
      ids.forEach((i, q) => {
        if (!prevOk[i]) return;
        const x = NX[i];
        const y = NY[i];
        if (ownPen(i, x, y, OWN_MIN) > 0 || wallPen(i, x, y) > 0.5) return;
        if (i === sel) {
          if (!keptSide) return;
          const t = Math.atan2(y - ay[i], x - ax[i]) + Math.PI / 2;
          KU[q] = selUnary(x, y, keptSide, Math.abs(t > Math.PI ? t - 2 * Math.PI : t) / (Math.PI / 36)) - (mode === 'repair' ? TIDY_KEEP : KEEP_BONUS + SEL_KEEP);
        } else KU[q] = unaryAt(i, x, y) - (mode === 'repair' ? TIDY_KEEP : KEEP_BONUS);
        KX[q] = x;
        KY[q] = y;
      });
    const cur: number[] = ids.map(() => -2); // -2 none, -1 kept where it is, else a candidate
    const seated: boolean[] = ids.map(() => false);
    const unaryOf = (q: number, m: number) => {
      if (m === -1) return KU[q];
      let u = CU[q][m];
      if (u !== u) {
        const i = ids[q];
        u = CE[q][m] + (i === sel ? selUnary(CX[q][m], CY[q][m], CS[m], CK[m]) : unaryAt(i, CX[q][m], CY[q][m]));
        CU[q][m] = u;
      }
      return u;
    };
    const sideOf = (m: number): Side => (m === -1 ? (keptSide as Side) : CS[m]);
    /** Put plate q at choice m. */
    const seat = (q: number, m: number) => {
      const i = ids[q];
      cur[q] = m;
      X[i] = m === -1 ? KX[q] : m >= 0 ? CX[q][m] : homeX[i];
      Y[i] = m === -1 ? KY[q] : m >= 0 ? CY[q][m] : homeY[i];
      if (i === sel && m >= -1) {
        selSide = sideOf(m);
        selTag = selTagAt(X[i], Y[i], selSide);
      }
    };
    /** Plate q's best choice against the plates already seated (staying allowed or not). Returns true if it changed. */
    const pick = (q: number, keepOk: boolean) => {
      const i = ids[q];
      const isSel = i === sel;
      let best = -2;
      let bc = Infinity;
      const tryAt = (m: number, x: number, y: number) => {
        let c = unaryOf(q, m);
        if (c >= bc) return;
        const tb = isSel ? selTagAt(x, y, sideOf(m)) : null;
        for (let r = 0; r < ids.length && c < bc; r++) if (r !== q && seated[r]) c += pairCost(i, x, y, ids[r], tb);
        if (c < bc) {
          bc = c;
          best = m;
        }
      };
      if (isSel) selTag = null; // (its own tag is not in the way of itself)
      if (keepOk && KU[q] === KU[q]) tryAt(-1, KX[q], KY[q]);
      const xs = CX[q];
      const ys = CY[q];
      const bs = CB[q];
      for (let m = 0; m < xs.length; m++) {
        if (bs[m] >= bc) break;
        tryAt(m, xs[m], ys[m]);
      }
      const ch = best !== cur[q];
      seat(q, best);
      return ch;
    };
    /** One search: greedy (with staying allowed, plates that can stay are seated first), then sweeps. Leaves the layout in X/Y, cur and selSide/selTag. */
    const search = (keepOk: boolean) => {
      selTag = null;
      for (let q = 0; q < ids.length; q++) {
        seated[q] = false;
        cur[q] = -2;
      }
      // (a warm frame seats the plates that can stay first; a tidy repair seats them in the cold order,
      // so the selected plate and the crowded ones get the best spots and the rest fit round them)
      if (keepOk && mode === 'step')
        for (const q of ord)
          if (KU[q] === KU[q]) {
            seat(q, -1);
            seated[q] = true;
          }
      for (const q of ord) {
        if (seated[q]) continue;
        pick(q, keepOk);
        seated[q] = true;
      }
      for (let sweep = 0; sweep < 3; sweep++) {
        let changed = false;
        for (const q of ord) if (pick(q, keepOk)) changed = true;
        if (!changed) break;
      }
    };
    let keptAll = false;
    if (warm) {
      search(true);
      keptAll = cur.every((m) => m === -1);
    } else search(false);
    for (let i = 0; i < n; i++)
      if (!live[i]) {
        X[i] = homeX[i];
        Y[i] = homeY[i];
      }
    if (sel >= 0) {
      homeX[sel] = X[sel];
      homeY[sel] = Y[sel];
    }

    /**
     * Plate-plate backstop: plates that still overlap one already fixed (least mobile first) move to the
     * nearest free ring spot, preferring spots that cover nothing. Bounded search. The rings are centred on
     * (OX, OY) when given (a warm frame passes where each plate was drawn, so the move a reader sees is the
     * shortest one), else on where the plate is now.
     */
    const guarantee = (withTag: boolean, g: number, OX: number[] = X, OY: number[] = Y) => {
      let bad = false;
      for (let i = 0; i < n && !bad; i++) {
        if (!live[i]) continue;
        if (withTag && tagPen(i, X[i], Y[i]) > GAP + 0.2) bad = true;
        for (let j = i + 1; j < n; j++) if (live[j] && pairPen(i, X[i], Y[i], j, g) > g - FINAL_GAP) bad = true;
      }
      if (!bad) return;
      const order = [...Array(n).keys()].filter((i) => live[i]).sort((a, b) => mob[a] - mob[b] || a - b);
      const fixed: number[] = [];
      for (const i of order) {
        const hits = (x: number, y: number) => (withTag && tagPen(i, x, y) > 0) || fixed.some((j) => pairPen(i, x, y, j, g) > 0);
        if (mob[i] > 0 && hits(X[i], Y[i])) {
          // (a plate the stage edge has already caught may stay as far out as it is: insisting on a spot
          // fully inside could send it a long way round)
          const w0 = Math.max(0.01, wallPen(i, X[i], Y[i]));
          let bx = X[i];
          let by = Y[i];
          let firstR = -1; // the first ring with any spot off the fixed plates (-1: none found yet)
          let clean = false; // the spot taken is off its own dot and no further out of the stage
          let ownOk = false; // the spot taken is at least off its own dot
          for (let r = 0.5; r < 200 && !clean; r += r < 20 ? 1 : 3) {
            // (warm: a spot off its own dot near the first free ring will do, rather than a long way round)
            if (warm && ownOk && r > firstR + GUAR_SLACK) break;
            let bc = Infinity;
            let bRank = 3;
            let cxx = 0;
            let cyy = 0;
            for (let a = 0; a < 24; a++) {
              const t = (a / 24) * Math.PI * 2;
              const x = OX[i] + r * Math.cos(t);
              const y = OY[i] + r * Math.sin(t);
              if (hits(x, y)) continue;
              const own = ownPen(i, x, y, OWN_MIN) <= 0;
              const ok = own && wallPen(i, x, y) <= w0;
              if (firstR >= 0 && !ok) continue;
              // (clean spots first, then spots off its own dot, then any; among equals the one covering least)
              const rank = ok ? 0 : own ? 1 : 2;
              const c = softPen(i, x, y) * 5 + hyp(x - homeX[i], y - homeY[i]) * 0.01;
              if (rank < bRank || (rank === bRank && c < bc)) {
                bc = c;
                bRank = rank;
                cxx = x;
                cyy = y;
              }
            }
            if (bRank < 3 && (firstR < 0 || bRank === 0)) {
              bx = cxx;
              by = cyy;
              clean = bRank === 0;
              ownOk = bRank <= 1;
              if (firstR < 0) firstR = r;
            }
          }
          X[i] = bx;
          Y[i] = by;
        }
        fixed.push(i);
      }
    };

    /**
     * The free spot nearest to (cx, cy), at most rMax away, for plate i: off every other plate (but
     * `except`), off its own dot and inside the stage. Rings of 24 spots; null if there is none.
     */
    const nearestFree = (i: number, cx: number, cy: number, rMax: number, except: number): [number, number] | null => {
      for (let r = 0; r <= rMax; r += r < 12 ? 1 : 2) {
        const na = r === 0 ? 1 : 24;
        let bc = Infinity;
        let bx = 0;
        let by = 0;
        for (let a = 0; a < na; a++) {
          const t = (a / na) * Math.PI * 2;
          const x = cx + r * Math.cos(t);
          const y = cy + r * Math.sin(t);
          if (ownPen(i, x, y, OWN_MIN) > 0 || wallPen(i, x, y) > 0.01) continue;
          let hit = false;
          for (let j = 0; j < n && !hit; j++) if (j !== i && j !== except && live[j] && pairPen(i, x, y, j, HARD_GAP) > 0) hit = true;
          if (hit) continue;
          const c = softPen(i, x, y);
          if (c < bc) {
            bc = c;
            bx = x;
            by = y;
          }
        }
        if (bc < Infinity) return [bx, by];
      }
      return null;
    };

    /**
     * Drift plate i toward (tx, ty) by swinging around its dot (and changing the stem) at most `step`
     * px, onto free ground only, and only while that lowers its cost. Returns true if it moved.
     */
    const relaxOne = (i: number, tx: number, ty: number, step: number) => {
      const cx0 = X[i] - ax[i];
      const cy0 = Y[i] - ay[i];
      const gx = tx - ax[i];
      const gy = ty - ay[i];
      if (hyp(gx - cx0, gy - cy0) < 0.05) return false;
      const r0 = hyp(cx0, cy0) || 1e-6;
      const rT = hyp(gx, gy) || 1e-6;
      const a0 = Math.atan2(cy0, cx0);
      let da = Math.atan2(gy, gx) - a0;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      // (a step is taken only if it lowers the plate's cost in the search's own terms, so a warm call
      // that starts from this layout finds nothing better nearby and keeps it)
      const costAt = (x: number, y: number) => {
        let c = unaryAt(i, x, y);
        for (let j = 0; j < n; j++) if (j !== i && live[j]) c += pairCost(i, x, y, j, null);
        return c;
      };
      const c0 = costAt(X[i], Y[i]);
      const tryXY = (x: number, y: number) => {
        if (hyp(x - X[i], y - Y[i]) < 0.02) return false;
        if (platePen(i, x, y, GAP) > 0.1) return false;
        if (!spotOk(i, x, y)) return false;
        // (nor deeper under the selected tag: the glide could not follow it there)
        if (tagPen(i, x, y) > tagPen(i, X[i], Y[i]) + 1e-9) return false;
        if (costAt(x, y) > c0 - 1e-6) return false;
        X[i] = x;
        Y[i] = y;
        return true;
      };
      for (const f of [1, 0.4]) {
        const dA = Math.sign(da) * Math.min(Math.abs(da), (step * f) / Math.max(r0, 8));
        const dR = Math.sign(rT - r0) * Math.min(Math.abs(rT - r0), step * f);
        const at = (a: number, r: number) => tryXY(ax[i] + r * Math.cos(a), ay[i] + r * Math.sin(a));
        if (at(a0 + dA, r0 + dR)) return true;
        if (dA !== 0 && at(a0 + dA, r0)) return true;
        if (dR !== 0 && at(a0, r0 + dR)) return true;
      }
      return false;
    };

    if (!keptAll) {
      // (on a warm frame the selected tag is left to the tag push below: a target found by jumping
      // past the tag could not be glided to, and the plates round it would dodge a plate that never comes)
      guarantee(!(warm && mode === 'step'), GAP);
      // plates that moved to a new spot (all of them on a cold call) drift back toward their stands while that is free
      const moving = ids.filter((i, q) => cur[q] !== -1 && i !== sel);
      for (let it = 0; it < 20; it++) {
        let moved = false;
        for (const i of moving) if (relaxOne(i, homeX[i], homeY[i], 6)) moved = true;
        if (!moved) break;
      }
      for (let it = 0; it < 40; it++) {
        let moved = false;
        for (const i of moving) if (relaxOne(i, homeX[i], homeY[i], 1.5)) moved = true;
        if (!moved) break;
      }
    }

    /* ---------- warm: glide from where the plates are drawn now toward the target ---------- */
    if (warm && mode === 'step') {
      const TX = X.slice();
      const TY = Y.slice();
      for (let i = 0; i < n; i++) {
        if (live[i] && prevOk[i]) {
          X[i] = NX[i];
          Y[i] = NY[i];
        }
      }
      const SX = X.slice();
      const SY = Y.slice();
      // The selected plate keeps its drawn spot (and tag side) against a target at most SEL_HOLD px away
      // while that spot is sound: off its own dot, the stage edge, other plates and visible dots, its stem
      // past no dot, its tag on the stage and off the dots. The reader is looking at it, and two near spots
      // it could swap between as the plates round it adjust would make it shimmer.
      if (sel >= 0 && !fresh && keptSide && prevOk[sel] && hyp(TX[sel] - X[sel], TY[sel] - Y[sel]) <= SEL_HOLD) {
        const x = X[sel];
        const y = Y[sel];
        const tb = selTagAt(x, y, keptSide);
        let sound = ownPen(sel, x, y, OWN_MIN) <= 0 && wallPen(sel, x, y) <= 0 && clipOf(tb) <= 0.5;
        for (let k = 0; k < n && sound; k++) {
          if (k === sel || !live[k]) continue;
          if (pairPen(sel, x, y, k, WARM_GAP) > 0) sound = false;
          else if (op[k] >= 0.25 && (dotPen(sel, x, y, ax[k], ay[k], DOT_R + 0.5) > 0 || boxPen(ax[k], ay[k], DOT_R + 0.5, tb[0], tb[1], tb[2], tb[3]) > 0)) sound = false;
          else if (op[k] >= 0.25 && far8[sel * n + k] && segDist(ax[sel], ay[sel], x, y, ax[k], ay[k]) < DOT_R) sound = false;
        }
        if (sound) {
          TX[sel] = x;
          TY[sel] = y;
          selSide = keptSide;
        }
      }
      const stepOf = (i: number) => (fresh ? EVENT_STEP : op[i] < 0.3 ? FAINT_STEP : i === sel ? SEL_STEP : STEP);
      // hard first: off its own dot (radially)
      const keepOwn = (i: number) => {
        if (ownPen(i, X[i], Y[i], OWN_MIN) <= 0) return;
        const vx = X[i] - ax[i];
        const vy = Y[i] - ay[i];
        const d = hyp(vx, vy);
        const ux0 = d > 1e-6 ? vx / d : 0;
        const uy0 = d > 1e-6 ? vy / d : -1;
        const r = minStem(i, ux0, uy0, DOT_R + OWN_MIN + 0.2);
        X[i] = ax[i] + ux0 * r;
        Y[i] = ay[i] + uy0 * r;
      };
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        keepOwn(i);
      }
      // a plate the stage edge has caught moves back in, by at most MOVE_CAP and never onto another
      // plate (it would shove it); what is left the glide does
      for (let i = 0; i < n; i++) {
        if (!live[i] || wallPen(i, X[i], Y[i]) <= 0) continue;
        const cx = clampX(i, X[i]) - X[i];
        const cy = clampY(i, Y[i]) - Y[i];
        const w = hyp(cx, cy);
        for (const f of [1, 0.5, 0.25]) {
          const k = (Math.min(w, fresh ? EVENT_STEP : MOVE_CAP) / w) * f;
          const x = X[i] + cx * k;
          const y = Y[i] + cy * k;
          // (nor deeper under the selected tag: the tag push would only push it back out, every frame)
          let free = ownPen(i, x, y, OWN_MIN) <= 0 && tagPen(i, x, y) <= tagPen(i, X[i], Y[i]) + 1e-9;
          for (let j = 0; j < n && free; j++) if (j !== i && live[j] && pairPen(i, x, y, j, WARM_GAP) > pairPen(i, X[i], Y[i], j, WARM_GAP) + 1e-9) free = false;
          if (free) {
            X[i] = x;
            Y[i] = y;
            break;
          }
        }
      }
      /**
       * One plate's glide: straight to the target if it is within a step; otherwise the free step that
       * gets closest to it (around the dot, straight, or one of 16 directions), never onto another
       * plate, deeper under the selected tag, onto its own dot or out of the stage.
       */
      const glideOne = (i: number) => {
        // (what the stage edge already moved it this frame counts against the step)
        const step = fresh || op[i] < 0.3 ? stepOf(i) : Math.min(stepOf(i), MOVE_CAP - hyp(X[i] - SX[i], Y[i] - SY[i]));
        if (step <= 0.05) return;
        const dx = TX[i] - X[i];
        const dy = TY[i] - Y[i];
        const d = hyp(dx, dy);
        if (d < 0.05) return;
        const t0 = tagPen(i, X[i], Y[i]);
        if (t0 > 0 && i !== sel) return; // (under the selected tag: the tag push below moves it)
        const w0 = wallPen(i, X[i], Y[i]);
        const d0 = dotsPen(i, X[i], Y[i]);
        if (d <= DEAD && platePen(i, X[i], Y[i], WARM_GAP) <= 0 && t0 <= 0) return;
        const ok = (x: number, y: number) => {
          if (ownPen(i, x, y, OWN_MIN) > 0) return false;
          // (a newly selected plate may shove the others, but only so far)
          const allow = i === sel && fresh ? FRESH_SHOVE : 0;
          for (let j = 0; j < n; j++) {
            if (j === i || !live[j]) continue;
            const a = pairPen(i, x, y, j, GLIDE_GAP);
            if (a > allow && a > pairPen(i, X[i], Y[i], j, GLIDE_GAP) + 1e-9) return false;
          }
          if (i !== sel) {
            const tp = tagPen(i, x, y);
            if (tp > 0 && tp > t0 + 1e-9) return false;
          }
          if (wallPen(i, x, y) > w0 + 1e-9) return false;
          // (nor further onto another dot: on its way a plate goes round the dots, not over them; the
          // selected plate heads straight for its target, which keeps both it and its tag off the dots)
          if (i !== sel && dotsPen(i, x, y) > d0 + 1e-9) return false;
          return true;
        };
        // (the selected plate takes its last few px at once: arriving in one move, it cannot hover between two spots)
        if ((d <= step || (i === sel && d <= SEL_SNAP && step >= SEL_STEP)) && ok(TX[i], TY[i])) {
          X[i] = TX[i];
          Y[i] = TY[i];
          return;
        }
        let bx = X[i];
        let by = Y[i];
        let bs = d - 0.3; // a step must get at least this much closer
        const consider = (x: number, y: number) => {
          const s = hyp(TX[i] - x, TY[i] - y);
          if (s < bs && ok(x, y)) {
            bs = s;
            bx = x;
            by = y;
          }
        };
        // around the dot (never closer to it than the shortest stem), then straight, then any direction
        const cx0 = X[i] - ax[i];
        const cy0 = Y[i] - ay[i];
        const r0 = hyp(cx0, cy0);
        const rT = hyp(TX[i] - ax[i], TY[i] - ay[i]);
        const a0 = Math.atan2(cy0, cx0);
        let da = Math.atan2(TY[i] - ay[i], TX[i] - ax[i]) - a0;
        if (da > Math.PI) da -= 2 * Math.PI;
        if (da < -Math.PI) da += 2 * Math.PI;
        const len = Math.abs(da) * Math.max(r0, rT, 8) + Math.abs(rT - r0);
        const k = Math.min(1, step / Math.max(len, 1e-6));
        // (also a little wider round the dot, to get past a plate in the way)
        for (const wide of [0, 3, 6]) {
          const a = a0 + da * k;
          const vx = Math.cos(a);
          const vy = Math.sin(a);
          const r = Math.max(r0 + (rT - r0) * k, minStem(i, vx, vy, DOT_R + OWN_MIN + 0.2)) + wide;
          let x = ax[i] + r * vx;
          let y = ay[i] + r * vy;
          const e = hyp(x - X[i], y - Y[i]);
          if (e > step) {
            x = X[i] + ((x - X[i]) * step) / e;
            y = Y[i] + ((y - Y[i]) * step) / e;
          }
          consider(x, y);
        }
        const g = Math.min(1, step / d);
        consider(X[i] + dx * g, Y[i] + dy * g);
        for (let a = 0; a < 16; a++) consider(X[i] + step * DIR_X[a], Y[i] + step * DIR_Y[a]);
        X[i] = bx;
        Y[i] = by;
      };
      const GX = X.slice(); // (where each plate starts its glide)
      const GY = Y.slice();
      if (sel >= 0) glideOne(sel);
      selTag = sel >= 0 ? selTagAt(X[sel], Y[sel], selSide) : null;
      for (const q of ord) if (ids[q] !== sel) glideOne(ids[q]);
      // A plate does not creep toward a target that another plate still covers and did not leave this
      // frame: it could only edge round it, and from the new spot its target may point back, so it
      // would swing to and fro and never settle. It waits instead (the tidy at rest sorts it out).
      if (!fresh)
        for (let i = 0; i < n; i++) {
          if (!live[i] || i === sel || hyp(X[i] - GX[i], Y[i] - GY[i]) < 0.05) continue;
          // (only from a clean spot: a plate on a dot, under the selected tag or caught by the edge goes on)
          if (dotsPen(i, GX[i], GY[i]) > 0 || tagPen(i, GX[i], GY[i]) > 0 || wallPen(i, GX[i], GY[i]) > 0) continue;
          let held = false;
          for (let j = 0; j < n && !held; j++)
            if (j !== i && live[j] && hyp(X[j] - GX[j], Y[j] - GY[j]) < 0.05 && pairPen(i, TX[i], TY[i], j, 0) > 0) held = true;
          if (!held) continue;
          let free = true;
          for (let j = 0; j < n && free; j++)
            if (j !== i && live[j] && pairPen(i, GX[i], GY[i], j, GLIDE_GAP) > pairPen(i, X[i], Y[i], j, GLIDE_GAP) + 1e-9) free = false;
          if (free) {
            X[i] = GX[i];
            Y[i] = GY[i];
          }
        }
      // Plates still under the selected tag move out of it, a little a frame. Not on the frame the
      // selection changes: that frame has already moved plates by up to EVENT_STEP, and a push on top
      // of it can cascade (tag pushes plate A into plate B, which the hard push then throws 40 px).
      // The plates under the new tag start leaving on the next frame instead.
      if (selTag && !fresh) {
        for (let i = 0; i < n; i++) {
          // (such a plate did not glide this frame: one pull per frame, never two that disagree)
          if (!live[i] || i === sel) continue;
          const t = selTag;
          const needs = [t[2] + GAP - (X[i] - hw[i]), X[i] + hw[i] + GAP - t[0], t[3] + GAP - (Y[i] - top[i]), Y[i] + bot[i] + GAP - t[1]];
          const pen = Math.min(needs[0], needs[1], needs[2], needs[3]);
          if (pen <= 0) continue;
          const lim = Math.max(0, MOVE_CAP - hyp(X[i] - SX[i], Y[i] - SY[i]));
          if (lim <= 0) continue;
          // (a plate is never pushed past the stage edge, or further past it than it already is: the
          // stage edge would only pull it back in next frame)
          const w0 = Math.max(wallPen(i, X[i], Y[i]), INSET);
          let bk = 0;
          let bc = Infinity;
          let bOff = true;
          for (let q = 0; q < 4; q++) {
            // (judged by where the plate ends up once clear, which stays the same while it is on its
            // way, so the next frame carries on the same way; a way that ends off the stage only if
            // every way does; a way that leaves the plate on a stem longer than REST_STEM costs 2 a px,
            // so the push goes sideways rather than stretch the stem frame after frame)
            const x = X[i] + PX[q] * needs[q];
            const y = Y[i] + PY[q] * needs[q];
            const off = wallPen(i, x, y) > w0 + 1e-9;
            const c = needs[q] + platePen(i, x, y, GAP) * 3 + wallPen(i, x, y) * 6 + ownPen(i, x, y, OWN_MIN) * 6 + Math.max(0, hyp(x - ax[i], y - ay[i]) - REST_STEM) * 2;
            if ((bOff && !off) || (off === bOff && c < bc)) {
              bc = c;
              bk = q;
              bOff = off;
            }
          }
          // (a plate caught between the tag and the stage edge waits; the tidy at rest moves it)
          let m = Math.min(needs[bk], lim);
          while (m > 0.05 && wallPen(i, X[i] + PX[bk] * m, Y[i] + PY[bk] * m) > w0 + 1e-9) m = Math.max(0, m - Math.max(0.1, (wallPen(i, X[i] + PX[bk] * m, Y[i] + PY[bk] * m) - w0)));
          if (m <= 0.05) continue;
          X[i] += PX[bk] * m;
          Y[i] += PY[bk] * m;
          keepOwn(i);
        }
      }
      // hard: plates apart (the shortest way; the selected plate never moves)
      for (let it = 0; it < 30; it++) {
        let moved = false;
        // (own-dot clearance first in every sweep, so the plate-plate push is the last thing that moves a plate)
        for (let i = 0; i < n; i++) if (live[i] && mob[i] > 0) keepOwn(i);
        for (let i = 0; i < n; i++) {
          if (!live[i]) continue;
          for (let j = i + 1; j < n; j++) {
            if (!live[j]) continue;
            const pen = pairPen(i, X[i], Y[i], j, HARD_GAP);
            if (pen <= 0.05) continue;
            const mi = mob[i];
            const mj = mob[j];
            if (mi + mj === 0) continue;
            const needs = [
              X[i] - X[j] + hw[i] + hw[j] + HARD_GAP,
              X[j] - X[i] + hw[i] + hw[j] + HARD_GAP,
              Y[i] + bot[i] + HARD_GAP - (Y[j] - top[j]),
              Y[j] + bot[j] + HARD_GAP - (Y[i] - top[i]),
            ];
            /** The cheapest of the four ways apart when plate j takes the share fj of the push. */
            const wayFor = (fj: number) => {
              let bk = 0;
              let bc = Infinity;
              for (let q = 0; q < 4; q++) {
                const m = needs[q] + 0.01;
                const xj = X[j] + PX[q] * m * fj;
                const yj = Y[j] + PY[q] * m * fj;
                const xi = X[i] - PX[q] * m * (1 - fj);
                const yi = Y[i] - PY[q] * m * (1 - fj);
                const c =
                  m +
                  (fj > 0 ? ownPen(j, xj, yj, OWN_MIN) * 6 + hyp(xj - TX[j], yj - TY[j]) * 0.05 : 0) +
                  (fj < 1 ? ownPen(i, xi, yi, OWN_MIN) * 6 + hyp(xi - TX[i], yi - TY[i]) * 0.05 : 0);
                if (c < bc) {
                  bc = c;
                  bk = q;
                }
              }
              return bk;
            };
            let fj = mj / (mi + mj);
            let bk = wayFor(fj);
            // (against a plate that never moves, the selected one, a push that would carry the other plate
            // past LEAP this frame, counting what it already moved, is split half and half: neither leaps)
            const k = mi === 0 ? j : mj === 0 ? i : -1;
            if (k >= 0 && op[k] >= 0.3 && needs[bk] + hyp(X[k] - SX[k], Y[k] - SY[k]) > LEAP) {
              fj = 0.5;
              bk = wayFor(fj);
            }
            const m = needs[bk] + 0.01;
            let sj = m * fj;
            let si = m - sj;
            // (on a selection change a plate already moved nearly LEAP passes the rest of its share of the
            // push to the other plate, if that one can move: nothing should leap on the event frame)
            if (fresh && mi > 0 && mj > 0) {
              const left = (k: number) => (op[k] < 0.3 ? Infinity : Math.max(0, LEAP - 1 - hyp(X[k] - SX[k], Y[k] - SY[k])));
              const bj = left(j);
              const bi = left(i);
              if (sj > bj && si < bi) {
                const e = Math.min(sj - bj, bi - si);
                sj -= e;
                si += e;
              } else if (si > bi && sj < bj) {
                const e = Math.min(si - bi, bj - sj);
                si -= e;
                sj += e;
              }
            }
            X[j] += PX[bk] * sj;
            Y[j] += PY[bk] * sj;
            X[i] -= PX[bk] * si;
            Y[i] -= PY[bk] * si;
            moved = true;
          }
        }
        if (!moved) break;
      }
      guarantee(false, HARD_GAP, SX, SY);
      // no leaps: a plate pushed far takes the free spot nearest to where it was instead (bounded search)
      for (let i = 0; i < n; i++) {
        if (!live[i] || i === sel || op[i] < 0.3) continue;
        const D = hyp(X[i] - SX[i], Y[i] - SY[i]);
        if (D <= Math.max(JUMP_LIM, stepOf(i) + 1)) continue;
        let found = false;
        // (first a spot clear of the selected tag too; failing that, for a leap past LEAP, one within
        // LEAP that the tag still covers, so the plate leaves from under it over a few frames instead)
        for (let pass = 0; pass < 2 && !found; pass++) {
          if (pass === 1 && D <= LEAP) break;
          const rMax = pass === 0 ? Math.min(D - 2, 40) - 0.01 : LEAP;
          for (let r = 0; r <= rMax && !found; r += r < 12 ? 1 : 2) {
            let bc = Infinity;
            let bx = 0;
            let by = 0;
            const na = r === 0 ? 1 : 24;
            for (let a = 0; a < na; a++) {
              const t = (a / na) * Math.PI * 2;
              const x = SX[i] + r * Math.cos(t);
              const y = SY[i] + r * Math.sin(t);
              if (platePen(i, x, y, HARD_GAP) > 0 || ownPen(i, x, y, OWN_MIN) > 0 || wallPen(i, x, y) > 0.01) continue;
              const tp = tagPen(i, x, y);
              if (pass === 0 && tp > 0) continue;
              const c = softPen(i, x, y) + 0.01 * hyp(x - TX[i], y - TY[i]) + tp * 10;
              if (c < bc) {
                bc = c;
                bx = x;
                by = y;
              }
            }
            if (bc < Infinity) {
              X[i] = bx;
              Y[i] = by;
              found = true;
            }
          }
        }
        // On a selection change nothing may move further than LEAP. If no free spot is that close, the
        // newly selected plate gives way instead, this frame only (it glides on to its spot after).
        if (!found && fresh && sel >= 0 && D > LEAP) {
          const spot = nearestFree(i, SX[i], SY[i], LEAP, sel);
          if (spot) {
            X[i] = spot[0];
            Y[i] = spot[1];
            if (pairPen(sel, X[sel], Y[sel], i, HARD_GAP) > 0) {
              const back = nearestFree(sel, X[sel], Y[sel], 80, -1);
              if (back) {
                X[sel] = back[0];
                Y[sel] = back[1];
              }
            }
          }
        }
      }
      // Sub-pixel hold: a plate that would move less than SNAP px stays exactly where it is drawn, if that
      // keeps it HARD_GAP off every plate, clear of its own dot and no more than SNAP further into the
      // stage edge, the selected tag or another dot. Offsets are rounded to 0.1 px, so two rules that each
      // move a plate by a rounding step (the stage edge one way, its own dot the other) would otherwise walk
      // it along for ever on a still globe. The selected plate goes first (its tag moves with it).
      if (!fresh) {
        const holdOrder = sel >= 0 ? [sel, ...ids.filter((i) => i !== sel)] : ids;
        for (const i of holdOrder) {
          if (!prevOk[i]) continue;
          const x = NX[i];
          const y = NY[i];
          const d = hyp(X[i] - x, Y[i] - y);
          if (d === 0 || d > SNAP) continue;
          if (ownPen(i, x, y, OWN_MIN - SNAP) > 0 || wallPen(i, x, y) > wallPen(i, X[i], Y[i]) + SNAP) continue;
          if (dotsPen(i, x, y) > dotsPen(i, X[i], Y[i]) + SNAP) continue;
          if (i === sel) {
            if (clipOf(selTagAt(x, y, selSide)) > clipOf(selTagAt(X[i], Y[i], selSide)) + SNAP) continue;
          } else if (tagPen(i, x, y) > tagPen(i, X[i], Y[i]) + SNAP) continue;
          let free = true;
          for (let j = 0; j < n && free; j++) if (j !== i && live[j] && pairPen(i, x, y, j, HARD_GAP) > 0) free = false;
          if (!free) continue;
          X[i] = x;
          Y[i] = y;
          if (i === sel) selTag = selTagAt(x, y, selSide);
        }
      }
      // the no-overlap backstop once more, as the very last move of the frame (it does nothing unless two
      // plates are closer than FINAL_GAP, which the no-leaps fallback above could in principle cause)
      guarantee(false, HARD_GAP, SX, SY);
    }
  }

  /* ---------- quiet tags ---------- */
  // (a new quiet name waits for a frame in which its own plate does not move against its dot, and then
  // needs room to spare: names popping up on gliding plates are noise)
  const stillAt = (i: number) => !warm || !prevOk[i] || hyp(X[i] - NX[i], Y[i] - NY[i]) <= 0.05;
  const sides: Side[] = [];
  const tags: boolean[] = [];
  const placed: Box[] = [];
  if (sel >= 0) {
    selTag = selTagAt(X[sel], Y[sel], selSide);
    placed.push(selTag);
  }
  for (let i = 0; i < n; i++) {
    sides.push(i === sel ? selSide : (warm && prevSide(i)) || defaultSide(i));
    tags.push(i === sel);
  }
  /**
   * Does quiet tag box b of pin i fit: on the stage, off every plate, dot and tag already placed, with
   * this much to spare? A negative margin (a tag that is showing keeps showing) may eat into the
   * clear space round dots and tags and the stage inset, never into a plate.
   */
  const fits = (i: number, b: Box, margin: number) => {
    if (bounds && clipOf(b) > Math.max(0, -margin * (INSET - 0.5) / TAG_DOT)) return false;
    const pm = Math.max(0, margin);
    for (let k = 0; k < n; k++) {
      if (!live[k]) continue;
      if (k !== i) {
        if (X[k] - hw[k] < b[2] + pm && b[0] < X[k] + hw[k] + pm && Y[k] - top[k] < b[3] + pm && b[1] < Y[k] + bot[k] + pm) return false;
      }
      if (boxPen(ax[k], ay[k], DOT_R + TAG_DOT + margin, b[0], b[1], b[2], b[3]) > 0) return false;
    }
    for (const t of placed) if (t[0] < b[2] + TAG_GAP + margin && b[0] < t[2] + TAG_GAP + margin && t[1] < b[3] + TAG_GAP + margin && b[1] < t[3] + TAG_GAP + margin) return false;
    return true;
  };
  const order = [...Array(n).keys()]
    .filter((i) => live[i] && i !== sel)
    .sort((a, b) => Number(prevTag(b)) - Number(prevTag(a)) || depthOf(b) - depthOf(a) || a - b);
  for (const i of order) {
    const wasOn = prevTag(i);
    if (depthOf(i) < (wasOn ? 0.045 : 0.06)) continue;
    const first = wasOn ? sides[i] : defaultSide(i);
    // (in an ordinary warm frame a showing name that no longer fits on its side hides; it never jumps
    // across its plate. The hovered pin is the exception: the hover rule below picked its side in prev,
    // so its name stays on whichever side it fits; judged on that side alone it would hide and come back
    // every other frame)
    const hovered = wasOn && i === hov;
    const tries: Side[] = wasOn && warm && mode === 'step' && !hovered ? [first] : [first, first === 'left' ? 'right' : 'left'];
    for (const side of tries) {
      const keep = wasOn && (side === first || hovered);
      if (!keep && warm && mode === 'step' && !stillAt(i)) continue;
      const margin = keep ? -TAG_DOT : warm && mode === 'step' ? TAG_ON_WARM : TAG_ON_COLD;
      const b = tagBoxAt(i, X[i], Y[i], side, false);
      if (fits(i, b, margin)) {
        sides[i] = side;
        tags[i] = true;
        placed.push(b);
        break;
      }
    }
  }

  /* ---------- hover overlay ---------- */
  // The hovered tag picks its side; nothing else changes. First rule: it does not cover the selected plate
  // or tag when the other side avoids that without leaving the stage or covering more plates. Otherwise
  // the cheaper side by cost: off the stage, over the selected plate or tag, over other plates and dots.
  if (hov >= 0) {
    const look = (side: Side) => {
      const b = tagBoxAt(hov, X[hov], Y[hov], side, true, HOVER_SCALE);
      let c = clipOf(b) * 1000;
      let onSel = false;
      let plates = 0;
      // (the hovered tag is drawn on top of everything: covering the selected plate or tag is the worst case)
      if (selTag) {
        const a = ovArea(b, selTag);
        if (a > 0) {
          c += HOVER_SEL_C + a / 5;
          onSel = true;
        }
      }
      for (let k = 0; k < n; k++) {
        if (!live[k]) continue;
        if (k !== hov) {
          const a = ovArea(b, [X[k] - hw[k], Y[k] - top[k], X[k] + hw[k], Y[k] + bot[k]]);
          if (a > 0) c += (k === sel ? HOVER_SEL_C : 0) + a / 10;
          if (a > 0 && k === sel) onSel = true;
          if (a > 0 && k !== sel && op[k] >= 0.3) plates++;
        }
        c += boxPen(ax[k], ay[k], DOT_R + 1, b[0], b[1], b[2], b[3]) * 4;
      }
      const off = !!bounds && Math.max(bounds.x0 - b[0], b[2] - bounds.x1, bounds.y0 - b[1], b[3] - bounds.y1) > 0;
      return { c, onSel, plates, off };
    };
    const cur = sides[hov];
    const other: Side = cur === 'left' ? 'right' : 'left';
    const A = look(cur);
    const B = look(other);
    if (A.onSel && !B.onSel && !B.off && B.plates <= A.plates) sides[hov] = other;
    else if (B.onSel && !A.onSel && !A.off && A.plates <= B.plates) sides[hov] = cur;
    else if (B.c < A.c - 1) sides[hov] = other;
  }

  return anchors.map((_, i) => ({
    dx: round1((live[i] ? X[i] : homeX[i]) - ax[i]),
    dy: round1((live[i] ? Y[i] : homeY[i]) - ay[i]),
    side: sides[i],
    tag: tags[i],
  }));
}
