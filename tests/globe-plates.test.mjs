/**
 * Globe map: the numbered tram-stop plates (node --test, no dependencies).
 *
 * Runs the real placement code (placePins in globe-geo.ts, which calls globe-place.ts) for the real
 * stops, at four map sizes measured on the site (two phones, a tablet, a desktop), in two ways:
 *  - still views: a grid of globe turns plus every stop's own view, with no stop or each stop
 *    selected, laid out from scratch (a "cold" call, as on page load);
 *  - motion: the idle sway, drags and the tween to a picked stop, drawn frame by frame through a
 *    mirror of the map's frame loop in GlobeMap.tsx (each frame starts from the last one; once the
 *    globe stops the plates settle, then get one tidy call, then settle again; hovering a globe at
 *    rest moves nothing).
 *
 * The hard rule: two plates that can be seen never overlap, fixing included, at the size each is
 * drawn (the selected plate 1.28x, the others 0.8 + 0.2 x depth; a hovered plate is checked at its
 * own size, since hovering moves nothing). Then: a still view is a fixed point, a hover only turns
 * the hovered name, bad `prev` input is survived, the idle sway never jumps and fades out to rest at
 * home after two periods, the loop comes to rest, the tidy call is quick, and a few reader problems
 * (counted over the still views) do not grow.
 *
 * Node strips the TypeScript types, so globe-geo.ts is imported directly. It imports the
 * world-atlas JSON without an import attribute (Vite allows that, Node does not), so a small
 * load hook hands JSON files to Node as plain modules.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

registerHooks({
  // the site's modules import each other without an extension (Vite allows that, Node does not)
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {}
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      const source = `export default ${readFileSync(new URL(url), 'utf8')};`;
      return { format: 'module', source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const {
  placePins,
  focusRotation,
  clamp,
  PLATE,
  ORIGIN_PLATE,
  SELECTED_SCALE,
  PITCH_LIMIT,
  HOME_FOCUS,
  swayOffset,
  SWAY_MS,
  SWAY_PERIODS,
  SWAY_DEG,
} = await import('../src/components/map/globe-geo.ts');

/* ---------- the stops, as the site builds them ---------- */

/** The top-level `key: value` of a stop file (enough YAML for the fields used here). */
const field = (text, key) => text.match(new RegExp(`^${key}:\\s*(.+?)\\s*(?:#.*)?$`, 'm'))?.[1];

/** Every stop file except the template, in `order`. */
const dir = new URL('../src/content/stops/', import.meta.url);
const stops = readdirSync(dir)
  .filter((f) => f.endsWith('.yaml') && !f.startsWith('_'))
  .map((f) => {
    const text = readFileSync(new URL(f, dir), 'utf8');
    const [, lat, lng] = field(text, 'coords').match(/lat:\s*(-?[\d.]+),\s*lng:\s*(-?[\d.]+)/);
    return { id: f.replace(/\.yaml$/, ''), order: +field(text, 'order'), region: field(text, 'region'), route: field(text, 'route'), lat: +lat, lng: +lng };
  })
  .sort((a, b) => a.order - b.order);
const N = stops.length;
const origin = stops.findIndex((s) => s.route === 'origin');

/* ---------- map sizes, as measured on the site ---------- */

// px: CSS px per viewBox unit; bounds: the part of the frame that can be seen (CSS px); vc: where the
// middle of that part sits (focusRotation's offset). Tag widths: the name tags as laid out (CSS px at
// 1x, lead = the selected or hovered name, quiet = the others), for the stops in `order`; if the stops
// change, the code's own estimate (tagWidth in globe-geo.ts) is used instead.
const LEAD = [91, 110, 74, 70, 64, 57, 114, 63, 88];
const QUIET = [82, 99, 65, 62, 56, 50, 103, 55, 78];
const LEAD_H = 26;
const sizes = [
  { name: 'map 1440', px: 1.0836, bounds: { x0: 274.1, x1: 1061.4, y0: 154.8, y1: 928.8 }, vc: { x: 0.1912, y: 0 } },
  { name: 'home 768', px: 0.6455, bounds: { x0: 213.7, x1: 604.9, y0: 102.7, y1: 542.7 }, vc: { x: 0.2889, y: 0 } },
  { name: 'map 390', px: 0.4193, bounds: { x0: 14.6, x1: 404.6, y0: 14.6, y1: 404.6 }, vc: { x: 0, y: 0 } },
  { name: 'home 360', px: 0.3483, bounds: { x0: 12.1, x1: 336.1, y0: 12.1, y1: 336.1 }, vc: { x: 0, y: 0 } },
];
const tagWidths = LEAD.length === N ? { lead: LEAD, quiet: QUIET } : undefined;
const leadW = (i) => (tagWidths ? LEAD[i] : Math.round(stops[i].region.length * 7.4 + 20));

const homeOf = (cfg) => focusRotation(HOME_FOCUS.lng, HOME_FOCUS.lat, cfg.vc);
const focusOf = (cfg, i) => focusRotation(stops[i].lng, stops[i].lat, cfg.vc);
const place = (cfg, rot, o = {}) => placePins(rot, stops, { px: cfg.px, bounds: cfg.bounds, tagWidths, selected: -1, hover: -1, ...o });

/* ---------- drawn geometry (mirrors globe-map.css) ---------- */

const opacity = (depth) => clamp((depth - 0.02) / 0.16, 0, 1);
/** The drawn scale: the selected plate 1.28 (it replaces the depth scale), the others 0.8 + 0.2 x depth. */
const scaleOf = (pin, i, sel) => (i === sel ? SELECTED_SCALE : 0.8 + 0.2 * clamp(pin.depth, 0, 1));

/** A plate's box in CSS px at the size it is drawn, fixing included. */
function plateBox(cfg, pin, i, sel) {
  const p = i === origin ? ORIGIN_PLATE : PLATE;
  const s = scaleOf(pin, i, sel);
  const x = pin.x * cfg.px + pin.dx;
  const y = pin.y * cfg.px + pin.dy;
  return [x - p.w * s, y - p.top * s, x + p.w * s, y + p.bottom * s];
}

/** Overlap of two boxes in px, or null; offsets are rounded to 0.1 px, so allow 0.15. */
function overlap(a, b, tol = 0.15) {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > tol && h > tol ? [w, h] : null;
}

/** Every pair of plates (any pin in front of the horizon, faint ones included) that overlap. */
function clashes(cfg, pins, sel) {
  const out = [];
  for (let i = 0; i < N; i++) {
    if (!(pins[i].depth > 0.02)) continue;
    const a = plateBox(cfg, pins[i], i, sel);
    for (let j = i + 1; j < N; j++) {
      if (!(pins[j].depth > 0.02)) continue;
      const o = overlap(a, plateBox(cfg, pins[j], j, sel));
      if (o) out.push(`${stops[i].id}/${stops[j].id} ${o[0].toFixed(1)}x${o[1].toFixed(1)}`);
    }
  }
  return out;
}

const same = (a, b) => a.length === b.length && a.every((p, i) => p.dx === b[i].dx && p.dy === b[i].dy && p.side === b[i].side && p.tag === b[i].tag);
const differs = (a, b) => !same(a, b);
const fmt = (rot) => rot.map((v) => Math.round(v)).join(',');

/* ---------- the frame loop (mirror of GlobeMap.tsx) ---------- */

const SETTLE_FRAMES = 120; // GlobeMap.tsx
const DT = 1000 / 60;

/** draw() and its state: lastPins, lastSelected, the hover overlay and the 2-cycle check. */
class Site {
  constructor(cfg) {
    this.cfg = cfg;
    this.prev = undefined;
    this.lastSel = -1;
    this.d = { key: '', hover: -1, overlay: false, saved: null, back2: undefined, cycle: false };
    this.atRest = false;
    this.rests = []; // ms per tidy call
  }
  draw(rot, sel, hov, rest = false) {
    const { prev, d } = this;
    const t0 = performance.now();
    const fresh = place(this.cfg, rot, { selected: sel, hover: hov, prev, prevSelected: this.lastSel, rest });
    if (rest) this.rests.push(performance.now() - t0);
    let pins = fresh;
    const key = `${rot.join()}|${sel}`;
    d.overlay = !!prev && key === d.key && (d.overlay || (hov !== d.hover && this.atRest));
    if (d.overlay && prev) {
      pins = prev.slice();
      if (hov !== d.hover) {
        const was = d.hover;
        if (was >= 0) pins[was] = { ...pins[was], side: d.saved?.i === was ? d.saved.side : fresh[was].side };
        d.saved = hov >= 0 ? { i: hov, side: prev[hov].side } : null;
        if (hov >= 0) pins[hov] = { ...pins[hov], side: fresh[hov].side };
      }
    } else d.saved = null;
    d.key = key;
    d.hover = hov;
    const moved = !prev || differs(pins, prev);
    d.cycle = moved && !!d.back2 && same(pins, d.back2);
    d.back2 = prev;
    this.prev = pins;
    this.lastSel = sel;
    return moved;
  }
  /** One frame of motion (the globe turned). */
  move(rot, sel, hov = -1) {
    this.atRest = false;
    return this.draw(rot, sel, hov);
  }
  /**
   * The globe has stopped (`moved`: the last motion frame moved a plate): settle, tidy, settle.
   * `each(pins)` sees every drawn frame. Returns the frames each settle took and the tidy's slide.
   */
  stop(rot, sel, hov, moved, each) {
    const settle = (mv) => {
      let n = 0;
      while (mv && !this.d.cycle && n < SETTLE_FRAMES) {
        mv = this.draw(rot, sel, hov);
        each(this.prev);
        n++;
      }
      return n;
    };
    const first = settle(moved);
    const before = this.prev;
    const tidied = this.draw(rot, sel, hov, true);
    each(this.prev);
    const after = this.prev;
    const second = tidied ? settle(true) : 0;
    this.atRest = true;
    return { first, second, tidied, before, after };
  }
}

/* ---------- the views and motions ---------- */

/** Still views: every 30° of longitude across the pitch range, plus home and every stop's own view. */
function stillViews(cfg) {
  const views = [homeOf(cfg), ...stops.map((_, i) => focusOf(cfg, i))];
  for (let lng = -180; lng < 180; lng += 30) {
    for (let lat = -PITCH_LIMIT; lat <= PITCH_LIMIT; lat += 30) views.push([lng, lat]);
  }
  return views;
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** The motions: each is a list of frames { rot, sel, hov } ending where the globe stops. */
function motions(cfg) {
  const out = [];
  const home = homeOf(cfg);
  // drags from home in eight directions, 2° a frame for 40 frames, then let go
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const frames = [];
    for (let f = 1; f <= 40; f++) frames.push({ rot: [home[0] + 2 * a * f, clamp(home[1] + 2 * b * f, -PITCH_LIMIT, PITCH_LIMIT)], sel: -1, hov: -1 });
    out.push({ name: `drag ${a},${b}`, frames });
  }
  // picking a stop: the selection changes, then the globe tweens to the stop (as tweenTo does)
  for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) {
      if (a === b || (a + b) % 2) continue; // half the pairs keeps the run short; every stop is picked
      const from = focusOf(cfg, a);
      const to = focusOf(cfg, b);
      const dist = Math.hypot(wrap180(to[0] - from[0]), to[1] - from[1]);
      const frames = Math.round(clamp(560 + dist * 6.5, 700, 1300) / DT);
      const list = [];
      for (let f = 1; f <= frames; f++) {
        const e = easeInOut(f / frames);
        list.push({ rot: [from[0] + wrap180(to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e], sel: b, hov: -1 });
      }
      out.push({ name: `pick ${stops[a].id} → ${stops[b].id}`, start: { rot: from, sel: a }, frames: list });
    }
  }
  return out;
}

/**
 * Runs every motion through the loop. `each(pins, ctx)` sees every drawn frame; returns per-stop
 * records (settle frames, tidy) for the loop tests.
 */
function runMotions(cfg, each = () => {}) {
  const ends = [];
  for (const m of motions(cfg)) {
    const site = new Site(cfg);
    const start = m.start ?? { rot: homeOf(cfg), sel: -1 };
    // start from a view at rest, as the site does
    site.stop(start.rot, start.sel, -1, site.move(start.rot, start.sel), () => {});
    let moved = false;
    for (const fr of m.frames) {
      moved = site.move(fr.rot, fr.sel, fr.hov);
      each(site.prev, { motion: m.name, rot: fr.rot, sel: fr.sel });
    }
    const last = m.frames.at(-1);
    const end = site.stop(last.rot, last.sel, -1, moved, (pins) => each(pins, { motion: `${m.name} (stopped)`, rot: last.rot, sel: last.sel }));
    ends.push({ ...end, motion: m.name, rests: site.rests, rot: last.rot, sel: last.sel, site });
  }
  return ends;
}

/* ---------- tests ---------- */

test('the stops load from the content files', () => {
  assert.ok(stops.length >= 9, `found ${stops.length} stops`);
  assert.ok(origin >= 0, 'one stop is the origin');
  for (const s of stops) assert.ok(s.region && Number.isFinite(s.lat) && Number.isFinite(s.lng), `${s.id} has a region and coords`);
});

test('still views: plates never overlap at their drawn size, with no stop or any stop selected', () => {
  const bad = [];
  for (const cfg of sizes) {
    for (const rot of stillViews(cfg)) {
      for (let sel = -1; sel < N; sel++) {
        for (const c of clashes(cfg, place(cfg, rot, { selected: sel }), sel)) bad.push(`${cfg.name} turn ${fmt(rot)} sel ${sel}: ${c}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('motion: plates never overlap in any drawn frame (drags, picks, settling, the tidy)', () => {
  const bad = [];
  for (const cfg of sizes) {
    runMotions(cfg, (pins, ctx) => {
      for (const c of clashes(cfg, pins, ctx.sel)) bad.push(`${cfg.name} ${ctx.motion} turn ${fmt(ctx.rot)}: ${c}`);
    });
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} frames with an overlap`);
});

test('a still view is where the plates come to rest: warm and tidy calls on it change nothing', () => {
  const bad = [];
  for (const cfg of sizes) {
    for (const rot of stillViews(cfg)) {
      for (let sel = -1; sel < N; sel++) {
        const cold = place(cfg, rot, { selected: sel });
        const warm = place(cfg, rot, { selected: sel, prev: cold, prevSelected: sel });
        const rest = place(cfg, rot, { selected: sel, prev: cold, prevSelected: sel, rest: true });
        if (differs(warm, cold)) bad.push(`${cfg.name} turn ${fmt(rot)} sel ${sel}: a warm call moves it`);
        if (differs(rest, cold)) bad.push(`${cfg.name} turn ${fmt(rot)} sel ${sel}: the tidy moves it`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('hovering a settled layout only turns the hovered name; so does hovering during the tidy', () => {
  const bad = [];
  for (const cfg of sizes) {
    stillViews(cfg).forEach((rot, v) => {
      for (let sel = -1; sel < N; sel++) {
        const P = place(cfg, rot, { selected: sel });
        const quiet = place(cfg, rot, { selected: sel, prev: P, prevSelected: sel, rest: true });
        for (let h = 0; h < N; h++) {
          if (h === sel || !(P[h].depth > 0.02)) continue;
          const z = place(cfg, rot, { selected: sel, hover: h, prev: P, prevSelected: sel });
          z.forEach((p, i) => {
            if (p.dx !== P[i].dx || p.dy !== P[i].dy || p.tag !== P[i].tag) bad.push(`${cfg.name} turn ${fmt(rot)} sel ${sel} hover ${h}: pin ${i} moved`);
            else if (i !== h && p.side !== P[i].side) bad.push(`${cfg.name} turn ${fmt(rot)} sel ${sel} hover ${h}: pin ${i} turned its name`);
          });
          // the tidy with a hover is the tidy without one, but for the hovered name's side (a third of
          // the views: it is the slowest call)
          if (v % 3 === 0) {
            const zr = place(cfg, rot, { selected: sel, hover: h, prev: P, prevSelected: sel, rest: true });
            if (zr.some((p, i) => p.dx !== quiet[i].dx || p.dy !== quiet[i].dy || p.tag !== quiet[i].tag || (i !== h && p.side !== quiet[i].side))) {
              bad.push(`${cfg.name} turn ${fmt(rot)} sel ${sel} hover ${h}: the tidy depends on hover`);
            }
          }
        }
      }
    });
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} problems`);
});

test('a bad prev is survived: no exception, valid plates, and an unusable prev counts as none', () => {
  const cfg = sizes[2];
  const rot = focusOf(cfg, N - 2);
  const sel = N - 2;
  const cold = place(cfg, rot, { selected: sel });
  const valid = (z) => Array.isArray(z) && z.length === N && z.every((p) => Number.isFinite(p.dx) && Number.isFinite(p.dy) && (p.side === 'left' || p.side === 'right') && typeof p.tag === 'boolean');
  const sparse = cold.slice();
  delete sparse[2];
  delete sparse[5];
  const cases = {
    // every entry unusable: the same as no prev at all
    'all null': [cold.map(() => null), true],
    'all undefined': [cold.map(() => undefined), true],
    'all {}': [cold.map(() => ({})), true],
    'all holes': [new Array(N), true],
    'NaN offsets': [cold.map((p) => ({ ...p, dx: NaN })), true],
    'string offsets': [cold.map((p) => ({ ...p, dx: String(p.dx) })), true],
    'far offsets': [cold.map((p) => ({ ...p, dx: 9999 })), true],
    'wrong length': [cold.slice(1), true],
    // usable, or partly usable
    'frozen': [Object.freeze(cold.map((p) => Object.freeze({ ...p }))), true],
    'two holes': [sparse, false],
  };
  for (const [name, [prev, likeCold]] of Object.entries(cases)) {
    for (const rest of [false, true]) {
      for (const prevSelected of [sel, undefined]) {
        let z;
        assert.doesNotThrow(() => (z = place(cfg, rot, { selected: sel, prev, prevSelected, rest })), `${name}${rest ? ', tidy' : ''}`);
        assert.ok(valid(z), `${name}${rest ? ', tidy' : ''}: valid output`);
        assert.deepEqual(clashes(cfg, z, sel), [], `${name}${rest ? ', tidy' : ''}: no overlap`);
        if (likeCold) assert.ok(same(z, cold), `${name}${rest ? ', tidy' : ''}${prevSelected === undefined ? ', no prevSelected' : ''}: same as no prev`);
      }
    }
  }
});

test('idle sway: no plate jumps more than 12 px in a frame', () => {
  const bad = [];
  for (const cfg of sizes) {
    const home = homeOf(cfg);
    const site = new Site(cfg);
    let last;
    // the whole sway at 60 fps: both periods, the fade-out included
    for (let f = 0; swayOffset(f * DT) !== null; f++) {
      site.move([home[0] - swayOffset(f * DT), home[1]], -1);
      const pins = site.prev;
      for (const c of clashes(cfg, pins, -1)) bad.push(`${cfg.name} sway frame ${f}: ${c}`);
      if (last) {
        pins.forEach((p, i) => {
          if (opacity(p.depth) < 0.04 || opacity(last[i].depth) < 0.04) return; // not drawn
          const step = Math.hypot(p.dx - last[i].dx, p.dy - last[i].dy);
          if (step > 12) bad.push(`${cfg.name} sway frame ${f}: ${stops[i].id} jumps ${step.toFixed(1)} px`);
        });
      }
      last = pins;
    }
  }
  assert.deepEqual(bad, []);
});

test('idle sway: fades out and ends at home after two periods', () => {
  const offs = [];
  for (let f = 0; swayOffset(f * DT) !== null; f++) offs.push(swayOffset(f * DT));
  assert.equal(swayOffset(0), 0, 'it starts at home');
  assert.equal(swayOffset(SWAY_MS * SWAY_PERIODS), null, 'it is over after two periods');
  const wide = offs.flatMap((o, f) => (Math.abs(o) <= SWAY_DEG ? [] : [`frame ${f}: ${o.toFixed(2)}°`]));
  assert.deepEqual(wide, [], 'never further than the amplitude');
  assert.ok(Math.abs(offs.at(-1)) <= 0.05, `the last frame is ${offs.at(-1).toFixed(3)}° from home`);
  // the fade never turns the globe faster than the first period does
  const period = Math.round(SWAY_MS / DT);
  const steps = offs.slice(1).map((o, f) => Math.abs(o - offs[f])); // steps[f]: frame f to f + 1
  const largest = Math.max(...steps.slice(0, period));
  const fast = steps.flatMap((s, f) => (s <= largest ? [] : [`frame ${f + 1}: ${s.toFixed(4)}° (largest ${largest.toFixed(4)}°)`]));
  assert.deepEqual(fast, []);
});

test('after the globe stops, the plates come to rest: settle, tidy, settle', (t) => {
  const frames = [];
  let tidied = 0;
  let crossed = 0;
  let ends = 0;
  const rests = [];
  for (const cfg of sizes) {
    for (const e of runMotions(cfg)) {
      ends++;
      frames.push(e.first + e.second);
      rests.push(...e.rests);
      if (e.tidied) {
        tidied++;
        // report only: does the tidy slide carry a plate across another? (eased, sampled)
        let worst = 0;
        for (let k = 1; k < 10; k++) {
          const mid = e.after.map((p, i) => ({ ...p, dx: e.before[i].dx + (p.dx - e.before[i].dx) * (k / 10), dy: e.before[i].dy + (p.dy - e.before[i].dy) * (k / 10) }));
          for (let i = 0; i < N; i++) {
            if (opacity(mid[i].depth) < 0.04) continue;
            for (let j = i + 1; j < N; j++) {
              if (opacity(mid[j].depth) < 0.04) continue;
              const o = overlap(plateBox(cfg, mid[i], i, e.sel), plateBox(cfg, mid[j], j, e.sel));
              if (o) worst = Math.max(worst, Math.min(...o));
            }
          }
        }
        if (worst > 2) crossed++;
      }
      // the tidy is idempotent: tidying the tidied layout again changes nothing
      const again = place(e.site.cfg, e.rot, { selected: e.sel, prev: e.after, prevSelected: e.sel, rest: true });
      assert.ok(same(again, e.after), `${cfg.name} ${e.motion}: a second tidy moves plates`);
    }
  }
  frames.sort((a, b) => a - b);
  const p95 = frames[Math.floor(frames.length * 0.95)];
  const max = frames.at(-1);
  t.diagnostic(`${ends} stops: settle frames p95 ${p95}, max ${max}; tidy moved plates after ${tidied}, crossing another plate on the way (> 2 px) in ${crossed}`);
  assert.ok(p95 <= 15, `settle frames p95 ${p95} (limit 15)`);
  assert.ok(max <= 60, `settle frames max ${max} (limit 60)`);

  // the tidy call runs once per stop on the main thread: keep it well under a few frames. Wall-clock
  // time depends on the machine and its load, so only the median is checked (one busy moment cannot
  // fail the run); the tail is reported.
  rests.sort((a, b) => a - b);
  t.diagnostic(`tidy call ms: p50 ${rests[rests.length >> 1].toFixed(2)}, p95 ${rests[Math.floor(rests.length * 0.95)].toFixed(2)}, max ${rests.at(-1).toFixed(2)}`);
  assert.ok(rests[rests.length >> 1] < 50, 'tidy call median under 50 ms');
});

test('reader problems in the still views do not grow (selected name, selected dot, hidden stems)', (t) => {
  const inBox = (x, y, b) => x > b[0] && x < b[2] && y > b[1] && y < b[3];
  const count = { selNameOnPlate: 0, selDotCovered: 0, stemHidden: 0 };
  for (const cfg of sizes) {
    for (const rot of stillViews(cfg)) {
      for (let sel = 0; sel < N; sel++) {
        const pins = place(cfg, rot, { selected: sel });
        // drawn parts of every pin that can be seen (30% opacity and up)
        const g = pins.map((p, i) => {
          if (opacity(p.depth) < 0.3) return null;
          const s = scaleOf(p, i, sel);
          const org = i === origin;
          const ax = p.x * cfg.px;
          const ay = p.y * cfg.px;
          const cx = ax + p.dx;
          const cy = ay + p.dy;
          const [bw, bh, h0] = org ? [17.5, 19.5, 18] : [14, 16, 16];
          const body = [cx - bw * s, cy - bh * s, cx + bw * s, cy + bh * s];
          const fix = [cx - 5 * s, cy - (h0 + 9.5) * s, cx + 5 * s, cy - (h0 - 0.5) * s];
          let tag = null;
          if (i === sel) {
            const gap = ((org ? 16 : 14) + 7) * s;
            const W = leadW(i) * s;
            const H = (LEAD_H / 2) * s;
            tag = p.side === 'right' ? [cx + gap, cy - H, cx + gap + W, cy + H] : [cx - gap - W, cy - H, cx - gap, cy + H];
          }
          return { i, ax, ay, cx, cy, body, fix, tag };
        });
        const seen = g.filter(Boolean);
        const S = g[sel];
        if (S) {
          if (seen.some((q) => q !== S && (overlap(S.tag, q.body, 0.5) || overlap(S.tag, q.fix, 0.5)))) count.selNameOnPlate++;
          if (seen.some((q) => q !== S && (inBox(S.ax, S.ay, q.body) || inBox(S.ax, S.ay, q.fix)))) count.selDotCovered++;
        }
        // a stem (dot to plate) mostly hidden under other plates
        let hidden = false;
        for (const p of seen) {
          const L = Math.hypot(p.cx - p.ax, p.cy - p.ay);
          if (L <= 5) continue;
          let outside = 0;
          let shown = 0;
          for (let k = 0; k < 60; k++) {
            const u = (5 + ((L - 5) * (k + 0.5)) / 60) / L;
            const x = p.ax + (p.cx - p.ax) * u;
            const y = p.ay + (p.cy - p.ay) * u;
            if (inBox(x, y, p.body) || inBox(x, y, p.fix)) continue;
            outside++;
            if (!seen.some((q) => q !== p && (inBox(x, y, q.body) || inBox(x, y, q.fix) || (q.tag && inBox(x, y, q.tag))))) shown++;
          }
          const out = (outside / 60) * (L - 5);
          if (out > 8 && (shown / 60) * (L - 5) < 0.4 * out) hidden = true;
        }
        if (hidden) count.stemHidden++;
      }
    }
  }
  // Counts when this test was written (of 4 sizes x 70 views x 9 selections = 2520: stemHidden 172, 6.8%),
  // re-measured when the Seattle stop was added (x 10 selections = 2800: stemHidden 196, 7.0%; its dot sits
  // a few px from Richmond on the small globes). Lower is better: if a change brings one down, lower its limit here too.
  const limit = { selNameOnPlate: 0, selDotCovered: 0, stemHidden: 196 };
  t.diagnostic(JSON.stringify(count));
  for (const k of Object.keys(limit)) assert.ok(count[k] <= limit[k], `${k}: ${count[k]} (was ${limit[k]})`);
});
