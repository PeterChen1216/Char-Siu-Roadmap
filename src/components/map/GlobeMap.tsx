/**
 * Interactive globe (React island, hydrated client:visible). Replaces the flat
 * atlas map (Peter's feedback, 1 Dec 2026: "too plain, does not invite
 * interaction").
 *
 * - An orthographic globe drawn as SVG (maths in globe-geo.ts): shaded cream
 *   sea, paper-cut sage land, faint graticule and borders, atmosphere rim.
 * - Flight arcs from the origin to every stop, lifted off the surface, with
 *   their ground track as a dotted shadow and a light travelling along each.
 * - Pins: numbered tram-stop plates on short stems (origin = the reversed, larger plate;
 *   research still in progress = dashed frame),
 *   only on the side facing you; crowded badges are pushed apart.
 * - Drag to turn it (with a little inertia; on touch only sideways drags
 *   turn it, vertical drags scroll the page). Idle sway until the first
 *   interaction or for two periods (52 s), whichever comes first; none
 *   under prefers-reduced-motion.
 * - A Pause motion button (top left of the stage) stops the sway and holds
 *   the CSS loops; it is not shown under prefers-reduced-motion.
 * - Picking a stop (list row, chip, pin or keyboard) turns the globe so the
 *   stop sits in the middle of the visible part, and opens its card.
 *
 * Variants
 * - "full" (/map/): globe on the left (cropped by the page edge on desktop),
 *   header + stop list on the right; the card opens inside the list (a bottom
 *   sheet under 900px, which closes once you scroll past the map).
 * - "compact" (home): globe + stop chips (one sideways-scrolling row under
 *   760px, wrapped above), card beside the globe.
 *
 * The server renders the first frame (HOME rotation) so the page works
 * without JS: pins and rows are then plain links to the stop pages. After
 * hydration every frame is drawn imperatively (no React render per frame).
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
  FocusEvent as ReactFocusEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
} from 'react';
import {
  C,
  HOME,
  HOME_FOCUS,
  R,
  SEA_LABELS,
  VIEW,
  buildRoutes,
  clamp,
  clampPitch,
  computeScene,
  focusRotation,
  placePins,
  tagWidth,
  rotationDistance,
  swayOffset,
  wrap180,
  type Bounds,
  type PinOptions,
  type PinPlacement,
  type Rotation,
  type TagWidths,
} from './globe-geo';
import type { GlobeStop, NameRun } from './types';

interface Props {
  stops: GlobeStop[];
  variant: 'full' | 'compact';
  /** unique prefix for element ids */
  idPrefix: string;
  /** "full": the page header, shown above the stop list (static HTML from Astro) */
  children?: ReactNode;
}

const ROUTE_LABEL = { origin: 'Origin', migration: 'Migration', media: 'Media' } as const;
type RoutePart = 'near' | 'far' | 'all' | 'ground';
const MOBILE = '(max-width: 899.98px)';
const SETTLE_FRAMES = 120; // after the globe stops, plates may keep easing into place for up to ~2 s
const REST_MS = 220; // the tidy waits until the plates' last ease (--dur-base, 200 ms) has finished
const SLIDE_MS = 360; // a tidy slide (globe-map.css, [data-tidy]) ...
const SLIDE_PER_PX = 1.5; // ... longer for a plate that goes further than SLIDE_FROM px ...
const SLIDE_FROM = 40;
const SLIDE_MAX = 560; // ... up to this
const STOP_PX = 0.3; // a fling stops once the globe's middle turns slower than this many CSS px a frame

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const fmtKm = (km: number) => km.toLocaleString('en-US');

/* ---------- Pin placement → CSS ---------- */

/** Opacity of a pin from its depth: fades out over the last ~10° before the horizon. */
const pinOpacity = (depth: number) => clamp((depth - 0.02) / 0.16, 0, 1);

function pinVars(p: PinPlacement): Record<string, string> {
  const o = pinOpacity(p.depth);
  return {
    left: `${(p.x / VIEW) * 100}%`,
    top: `${(p.y / VIEW) * 100}%`,
    opacity: o.toFixed(3),
    visibility: o < 0.04 ? 'hidden' : 'visible',
    '--dx': `${p.dx}px`,
    '--dy': `${p.dy}px`,
    '--stem': `${Math.hypot(p.dx, p.dy).toFixed(1)}px`,
    '--stem-angle': `${((Math.atan2(p.dy, p.dx) * 180) / Math.PI).toFixed(1)}deg`,
    // nearer pins on top; pins shrink a little towards the horizon
    '--z': String(100 + Math.round(clamp(p.depth, 0, 1) * 100)),
    '--depth-scale': (0.8 + 0.2 * clamp(p.depth, 0, 1)).toFixed(3),
  };
}

function applyVars(el: HTMLElement, vars: Record<string, string>) {
  for (const key in vars) el.style.setProperty(key, vars[key]);
}

/** Two layouts differ (any plate moved, changed side or showed / hid its name). */
const differs = (a: PinPlacement[], b: PinPlacement[]) =>
  a.length !== b.length ||
  a.some((p, i) => p.dx !== b[i].dx || p.dy !== b[i].dy || p.side !== b[i].side || p.tag !== b[i].tag);

/* ---------- Small pieces ---------- */

function Runs({ runs }: { runs: NameRun[] }) {
  return (
    <>
      {runs.map((run, i) =>
        run.lang ? (
          <span key={i} lang={run.lang}>
            {run.text}
          </span>
        ) : (
          <Fragment key={i}>{run.text}</Fragment>
        ),
      )}
    </>
  );
}

function Badge({ stop, className }: { stop: GlobeStop; className?: string }) {
  return (
    <span
      className={cx(
        'globe-badge',
        stop.route === 'origin' && 'globe-badge--seal',
        stop.status === 'todo' && stop.route !== 'origin' && 'globe-badge--todo',
        className,
      )}
      aria-hidden="true"
    >
      {stop.num}
    </span>
  );
}

function StopCard({
  stop,
  id,
  km,
  originRegion,
  cardRef,
  onClose,
  level,
}: {
  stop: GlobeStop;
  id: string;
  km?: number;
  originRegion?: string;
  cardRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** heading level of the local name: 2 under the /map/ h1, 3 inside the home section */
  level: 2 | 3;
}) {
  const nameId = `${id}-name`;
  const meta = [stop.localName.latin, stop.localName.language].filter(Boolean).join(' · ');
  const Name = level === 2 ? 'h2' : 'h3';
  return (
    <section ref={cardRef} id={id} className="globe-card" aria-labelledby={nameId} tabIndex={-1}>
      <p className="globe-card__kicker t-mono-label">
        {stop.num} · {stop.region}
      </p>
      <Name className="globe-card__name t-h2" id={nameId}>
        <Runs runs={stop.localName.runs} />
      </Name>
      {meta && <p className="globe-card__meta t-small">{meta}</p>}
      <ul className="globe-card__tags" aria-label="Details">
        <li className="globe-tag globe-tag--fill">{ROUTE_LABEL[stop.route]}</li>
        {stop.era && <li className="globe-tag globe-tag--fill">{stop.era}</li>}
        {stop.hasVideo && (
          <li className="globe-tag">
            <svg className="globe-tag__icon" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
              <path d="M2 1.2v7.6L8.6 5z" />
            </svg>
            Video
          </li>
        )}
        {stop.status === 'todo' && <li className="globe-tag">Research in progress</li>}
      </ul>
      <p className="globe-card__summary t-small">{stop.summary}</p>
      <div className="globe-card__foot">
        {km != null && originRegion && (
          <p className="globe-card__km t-mono-caption">
            {fmtKm(km)} km from {originRegion}
          </p>
        )}
        <a className="globe-card__link" href={stop.href} aria-label={`Open stop: ${stop.region}, ${stop.title}`}>
          <span className="globe-card__link-label">Open stop</span>
          <span className="globe-card__link-arrow" aria-hidden="true">
            →
          </span>
        </a>
      </div>
      <button type="button" className="globe-card__close" aria-label={`Close ${stop.region}`} onClick={onClose}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" />
        </svg>
      </button>
    </section>
  );
}

function Legend({ originRegion, hasMedia, level }: { originRegion?: string; hasMedia: boolean; level: 2 | 3 }) {
  const Title = level === 2 ? 'h2' : 'h3';
  return (
    <div className="globe-legend">
      <Title className="globe-legend__title t-mono-label">Key</Title>
      <ul className="globe-legend__list">
        <li>
          <svg className="globe-legend__line" viewBox="0 0 36 12" width="36" height="12" aria-hidden="true">
            <path className="globe-legend__casing" d="M2 10Q18 -2 34 10" />
            <path className="globe-legend__route" d="M2 10Q18 -2 34 10" />
          </svg>
          Migration route
        </li>
        {hasMedia && (
          <li>
            <svg
              className="globe-legend__line globe-legend__line--dotted"
              viewBox="0 0 36 12"
              width="36"
              height="12"
              aria-hidden="true"
            >
              <path className="globe-legend__casing" d="M2 10Q18 -2 34 10" />
              <path className="globe-legend__route" d="M2 10Q18 -2 34 10" />
            </svg>
            Media route
          </li>
        )}
        <li>
          <span className="globe-badge globe-badge--seal globe-badge--sm" aria-hidden="true">
            00
          </span>
          Origin
        </li>
        <li>
          <span className="globe-badge globe-badge--sm" aria-hidden="true">
            01
          </span>
          Stop
        </li>
      </ul>
      <p className="globe-legend__note t-mono-caption">
        Arcs are great circles from {originRegion ?? 'the origin'}, not exact travel paths · Land: Natural Earth 1:110m
      </p>
    </div>
  );
}

/* ---------- Island ---------- */

export default function GlobeMap({ stops, variant, idPrefix, children }: Props) {
  const routes = useMemo(() => buildRoutes(stops), [stops]);
  // First frame: identical on the server and on the client's hydration render.
  const initial = useMemo(() => computeScene(HOME, stops, routes), [stops, routes]);
  const origin = stops.find((s) => s.route === 'origin');
  const kmById = useMemo(() => new Map(routes.map((r) => [r.id, r.km])), [routes]);
  const hasMedia = stops.some((s) => s.route === 'media');

  const [hydrated, setHydrated] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [engaged, setEngaged] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [paused, setPaused] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLOListElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const landRef = useRef<SVGPathElement>(null);
  const bordersRef = useRef<SVGPathElement>(null);
  const graticuleRef = useRef<SVGPathElement>(null);
  const equatorRef = useRef<SVGPathElement>(null);
  const routeRefs = useRef<(SVGGElement | null)[]>([]);
  const routeEls = useRef<[SVGPathElement, RoutePart][][]>([]);
  const labelRefs = useRef<(SVGTextElement | null)[]>([]);
  const pinRefs = useRef<(HTMLLIElement | null)[]>([]);
  const cardRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const afterSelect = useRef<{ focusCard: boolean; reveal: boolean; showGlobe: boolean } | null>(null);

  // Motion state lives in refs: it changes every frame and never re-renders React.
  const rot = useRef<Rotation>([HOME[0], HOME[1]]);
  // HOME adjusted to this layout's crop (set once the globe is measured)
  const home = useRef<Rotation>([HOME[0], HOME[1]]);
  const settled = useRef(false);
  const px = useRef(1); // CSS px per viewBox unit
  const bounds = useRef<Bounds | undefined>(undefined); // visible part of the frame, CSS px
  const tagWidths = useRef<TagWidths | undefined>(undefined); // name tags as laid out, CSS px at 1x
  const tagWidthsVersion = useRef(0); // bumped on every measure
  const selectedIndex = useRef(-1); // the selected stop's index: its (bigger) plate gets room
  const hoverIndex = useRef(-1); // the hovered or focused stop's index: its tag shows, nothing moves
  const lastPins = useRef<PinPlacement[] | undefined>(undefined); // the previous frame's plates, kept from frame to frame
  const lastSelected = useRef(-1); // the selection lastPins was laid out for
  // What the last frame was drawn for: `geo` = rotation, size and crop (the globe itself);
  // `key` = geo plus everything else the plates depend on except hover.
  // `saved`: the side the hovered tag had before the hover, put back when the hover ends.
  // `back2`: the plates two draws ago; `cycle`: this draw went back to them (a swing between two
  // layouts, which counts as settled).
  const drawn = useRef({
    geo: '',
    key: '',
    hover: -1,
    overlay: false,
    saved: null as null | { i: number; side: PinPlacement['side'] },
    back2: undefined as PinPlacement[] | undefined,
    cycle: false,
  });
  const motion = useRef({
    raf: 0,
    last: 0,
    tween: null as null | { from: Rotation; to: Rotation; start: number; dur: number },
    vel: null as null | Rotation,
    sway: false,
    swayT: 0,
    dragging: false,
    inView: true,
    reduced: false,
    touched: false, // the user has turned the globe or picked a stop
    settle: 0, // frames drawn since the globe stopped, while the plates settle
    tidy: true, // the plates have not been tidied since they last moved
    atRest: false, // still, settled and tidied: from here a hover moves nothing
    restTimer: 0, // the tidy, waiting for the last ease to finish
    tidyTimer: 0, // ends the slower tidy slide
  });

  const cardId = `${idPrefix}-card`;
  const descId = `${idPrefix}-desc`;
  // /map/: the island sits right under the page h1; home: inside an h2 section
  const headingLevel = variant === 'full' ? 2 : 3;
  const hi = hover ?? selected;
  // Every arc starts at the origin, so highlighting it dims none of them.
  const dimRoutes = !!hi && stops.find((s) => s.id === hi)?.route !== 'origin';
  const selectedStop = stops.find((s) => s.id === selected) ?? null;

  /* ----- drawing ----- */

  /**
   * Draws the current frame. Returns true if a plate moved, so the caller can keep drawing until
   * they settle. `rest`: the globe is still and the plates have settled, so they may be tidied.
   */
  const draw = useCallback((rest = false) => {
    const b = bounds.current;
    const k = px.current;
    const r = rot.current;
    const d = drawn.current;
    const sel = selectedIndex.current;
    const hov = hoverIndex.current;
    const prev = lastPins.current;
    const pinOpts: PinOptions = {
      px: k,
      bounds: b,
      selected: sel,
      hover: hov,
      tagWidths: tagWidths.current,
      prev,
      prevSelected: lastSelected.current,
      rest,
    };
    const geo = [r[0], r[1], k, b?.x0, b?.x1, b?.y0, b?.y1].join();
    let pins: PinPlacement[];
    if (geo === d.geo) {
      // The globe has not moved (the plates are settling, or hover or selection changed): plates only.
      pins = placePins(r, stops, pinOpts);
    } else {
      const scene = computeScene(r, stops, routes, pinOpts);
      pins = scene.pins;
      landRef.current?.setAttribute('d', scene.land);
      bordersRef.current?.setAttribute('d', scene.borders);
      graticuleRef.current?.setAttribute('d', scene.graticule);
      equatorRef.current?.setAttribute('d', scene.equator);
      scene.routes.forEach((route, i) => {
        for (const [el, part] of routeEls.current[i] ?? []) el.setAttribute('d', route[part]);
      });
      scene.labels.forEach((l, i) => {
        const el = labelRefs.current[i];
        if (!el) return;
        el.setAttribute('x', String(l.x));
        el.setAttribute('y', String(l.y));
        // Half the label's width in viewBox units (11-unit mono caps, 0.42em
        // tracking): a label the page crop or the globe's edge would cut
        // ("…OCEAN", "PACIFIC OC…") is hidden.
        const half = SEA_LABELS[i].text.length * 5.6;
        const inSphere = Math.hypot(Math.abs(l.x - C) + half, l.y - C) <= R - 8;
        const whole = inSphere && (!b || ((l.x - half) * k >= b.x0 + 8 && (l.x + half) * k <= b.x1 - 8));
        el.style.opacity = whole ? clamp((l.depth - 0.35) / 0.3, 0, 1).toFixed(3) : '0';
      });
    }
    // Hovering a globe at rest moves nothing: every plate keeps its place and its tag, and only
    // the hovered tag picks its side (and goes back to its old side when the hover ends). This
    // holds until the globe moves or the selection changes. (A hover while the plates are still
    // settling just joins in: the layout then takes the fresh frame as it is.)
    const key = `${geo}|${sel}|${tagWidthsVersion.current}`;
    d.overlay = !!prev && key === d.key && (d.overlay || (hov !== d.hover && motion.current.atRest));
    if (d.overlay && prev) {
      const fresh = pins;
      pins = prev.slice();
      if (hov !== d.hover) {
        const was = d.hover;
        if (was >= 0) pins[was] = { ...pins[was], side: d.saved?.i === was ? d.saved.side : fresh[was].side };
        d.saved = hov >= 0 ? { i: hov, side: prev[hov].side } : null;
        if (hov >= 0) pins[hov] = { ...pins[hov], side: fresh[hov].side };
      }
    } else d.saved = null;
    d.geo = geo;
    d.key = key;
    d.hover = hov;
    const moved = !prev || differs(pins, prev);
    d.cycle = moved && !!d.back2 && !differs(pins, d.back2);
    d.back2 = prev;
    lastPins.current = pins;
    lastSelected.current = sel;
    pins.forEach((p, i) => {
      const el = pinRefs.current[i];
      if (!el) return;
      applyVars(el, pinVars(p));
      el.dataset.label = p.side;
      el.dataset.tag = p.tag ? 'on' : 'off';
    });
    return moved;
  }, [stops, routes]);

  const tick = useCallback(
    (now: number) => {
      const m = motion.current;
      m.raf = 0;
      clearTimeout(m.restTimer); // a new frame puts off the tidy (it is scheduled again once settled)
      m.restTimer = 0;
      const dt = m.last ? Math.min(now - m.last, 64) : 16;
      m.last = now;
      let again = false;
      if (m.tween) {
        const t = clamp((now - m.tween.start) / m.tween.dur, 0, 1);
        const e = easeInOut(t);
        const { from, to } = m.tween;
        rot.current = [from[0] + wrap180(to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
        if (t >= 1) {
          m.tween = null;
          // Only the settle-in tween (which ends at home) leaves the sway on:
          // carry on swaying from home instead of stopping the loop.
          if (m.sway) {
            m.swayT = 0;
            again = true;
          }
        } else again = true;
      } else if (m.vel) {
        rot.current = [rot.current[0] + m.vel[0] * dt, clampPitch(rot.current[1] + m.vel[1] * dt)];
        const decay = Math.exp(-dt / 420);
        m.vel = [m.vel[0] * decay, m.vel[1] * decay];
        // stop at 0.004°/ms, or sooner on a small globe (under STOP_PX a frame the plates only creep)
        const stopBelow = Math.max(0.004, STOP_PX / (((Math.PI / 180) * R * px.current) * 16.7));
        if (Math.hypot(m.vel[0], m.vel[1]) < stopBelow) m.vel = null;
        else again = true;
      } else if (m.sway && m.inView && !m.dragging) {
        m.swayT += dt;
        const off = swayOffset(m.swayT);
        const [l, p] = home.current;
        if (off === null) {
          m.sway = false; // two periods done: rest at home (the settle and tidy below take over)
          rot.current = [l, p];
        } else {
          rot.current = [l - off, p];
          again = true;
        }
      }
      let moved = draw();
      const d = drawn.current;
      if (again) {
        m.settle = 0;
        m.tidy = true;
        m.atRest = false;
      } else if (m.reduced && !m.dragging) {
        // no creeping under reduced motion: let the plates settle at once (the tidy follows in its own task)
        for (let n = 0; moved && !d.cycle && n < SETTLE_FRAMES; n++) moved = draw();
        if (m.tidy) restSoon();
        else m.atRest = true;
      } else if (moved && !d.cycle && m.settle < SETTLE_FRAMES) {
        // The globe has stopped: keep laying the plates out until they stay put (or swing between two layouts).
        m.settle++;
        again = true;
      } else if (m.dragging) {
        // held still mid-drag: settled, but not tidied until the drag ends
      } else if (m.tidy) restSoon();
      else m.atRest = true;
      if (again) m.raf = requestAnimationFrame(tick);
      else m.last = 0;
    },
    // (restSoon, below, is a function declaration: it only reads refs and the stable draw and kick)
    [draw],
  );

  /**
   * Once the plates have settled and their last ease has finished: one look at the whole layout.
   * If laying it out afresh reads better (plates that wandered while the globe turned), they slide
   * there, a little slower, and slower again the further a plate goes.
   */
  function restSoon() {
    const m = motion.current;
    clearTimeout(m.restTimer);
    m.restTimer = window.setTimeout(
      () => {
        m.restTimer = 0;
        if (m.dragging || m.raf || !m.tidy) return; // moving again: the loop schedules it once settled
        m.tidy = false;
        const frame = frameRef.current;
        const before = lastPins.current;
        if (frame) frame.dataset.tidy = '';
        if (!draw(true)) {
          if (frame) delete frame.dataset.tidy;
          m.atRest = true;
          return;
        }
        let longest = SLIDE_MS;
        lastPins.current?.forEach((p, i) => {
          const was = before?.[i];
          const far = was ? Math.hypot(p.dx - was.dx, p.dy - was.dy) : 0;
          const ms = far > SLIDE_FROM ? Math.min(SLIDE_MAX, Math.round(SLIDE_MS + far * SLIDE_PER_PX)) : SLIDE_MS;
          longest = Math.max(longest, ms);
          pinRefs.current[i]?.style.setProperty('--slide', `${ms}ms`);
        });
        clearTimeout(m.tidyTimer);
        m.tidyTimer = window.setTimeout(() => {
          if (frame) delete frame.dataset.tidy;
        }, longest + 60);
        m.settle = 0;
        if (m.reduced) {
          const d = drawn.current;
          for (let n = 0, moved = true; moved && n < SETTLE_FRAMES; n++) moved = draw() && !d.cycle;
          m.atRest = true;
        } else kick();
      },
      m.reduced ? 0 : REST_MS,
    );
  }

  const kick = useCallback(() => {
    const m = motion.current;
    if (!m.raf) m.raf = requestAnimationFrame(tick);
  }, [tick]);

  /** Draw now (something other than the rotation changed); if a plate moved, let the plates settle. */
  const redraw = useCallback(() => {
    if (draw()) {
      const m = motion.current;
      m.settle = 0;
      m.tidy = true;
      if (!drawn.current.overlay) m.atRest = false; // a hover on a globe at rest leaves it at rest
      kick();
    }
  }, [draw, kick]);

  /** The user turned the globe or picked a stop: stop the idle sway, hide the hint. */
  const engage = useCallback(() => {
    motion.current.sway = false;
    motion.current.touched = true;
    setEngaged(true);
  }, []);

  /**
   * Pause motion: stops the idle sway and holds the CSS loops in the stage (travelling lights,
   * ripples, the hint's nudge). Play lets the loops run again; the sway stays off. Turning the
   * globe and flying to a stop still work while paused, since the reader starts those.
   */
  const togglePause = () => {
    const stage = stageRef.current;
    if (!stage) return;
    if (paused) delete stage.dataset.paused;
    else {
      motion.current.sway = false;
      stage.dataset.paused = '';
    }
    setPaused(!paused);
  };

  const tweenTo = useCallback(
    (to: Rotation, dur?: number) => {
      const m = motion.current;
      m.vel = null;
      const from: Rotation = [rot.current[0], rot.current[1]];
      const target: Rotation = [from[0] + wrap180(to[0] - from[0]), clampPitch(to[1])];
      if (m.reduced) {
        m.tween = null;
        rot.current = target;
      } else {
        const dist = rotationDistance(from, target);
        m.tween = { from, to: target, start: performance.now(), dur: dur ?? clamp(560 + dist * 6.5, 700, 1300) };
      }
      kick();
    },
    [kick],
  );

  /**
   * Where the focused stop should land: the middle of the part of the sphere
   * you can actually see (the page crops the globe on desktop), as a fraction
   * of the radius from the sphere's centre.
   */
  const visibleCentre = useCallback(() => {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return { x: 0, y: 0 };
    const s = stage.getBoundingClientRect();
    const f = frame.getBoundingClientRect();
    const r = f.width * (R / VIEW);
    if (r <= 0) return { x: 0, y: 0 };
    const ccx = f.left + f.width / 2;
    const ccy = f.top + f.height / 2;
    const x = (Math.max(s.left, ccx - r) + Math.min(s.right, ccx + r)) / 2;
    const y = (Math.max(s.top, ccy - r) + Math.min(s.bottom, ccy + r)) / 2;
    return { x: (x - ccx) / r, y: (ccy - y) / r };
  }, []);

  const focusOn = useCallback(
    (id: string) => {
      const stop = stops.find((s) => s.id === id);
      if (stop) tweenTo(focusRotation(stop.lng, stop.lat, visibleCentre()));
    },
    [stops, tweenTo, visibleCentre],
  );

  /* ----- selection ----- */

  const select = useCallback(
    (id: string, source: 'pin' | 'row' | 'chip', event: ReactMouseEvent<HTMLElement>) => {
      engage();
      const keyboard = event.detail === 0;
      triggerRef.current = event.currentTarget;
      const mobile = window.matchMedia(MOBILE).matches;
      afterSelect.current = {
        // A pin opens a card somewhere else on the page: take keyboard users there.
        focusCard: keyboard && source === 'pin',
        // Scroll the card into view if it opened (partly) off screen: from a
        // pin, or from a row low in the /map/ list on desktop (the globe is
        // sticky there, so it stays in view). Not for the mobile bottom sheet.
        reveal: (source === 'pin' || (source === 'row' && variant === 'full')) && !(variant === 'full' && mobile),
        // On a phone (pin or row): bring the globe into view, clear of the bottom sheet, to watch it turn.
        showGlobe: variant === 'full' && mobile,
      };
      setSelected(id);
      focusOn(id);
    },
    [engage, focusOn, variant],
  );

  const close = useCallback((returnFocus: boolean) => {
    setSelected(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const toggle = (id: string, source: 'pin' | 'row' | 'chip', event: ReactMouseEvent<HTMLElement>) => {
    if (selected === id && source !== 'pin') close(false);
    else select(id, source, event);
  };

  /* ----- effects ----- */

  // Hydrated: switch links to buttons, collect the route paths, start the idle sway.
  useLayoutEffect(() => {
    routeEls.current = routeRefs.current.map((g) =>
      g
        ? Array.from(g.querySelectorAll<SVGPathElement>('[data-part]')).map(
            (el): [SVGPathElement, RoutePart] => [el, el.dataset.part as RoutePart],
          )
        : [],
    );
    const m = motion.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    m.reduced = reduce.matches;
    m.sway = !m.reduced;
    setReduced(m.reduced);
    const onReduce = () => {
      m.reduced = reduce.matches;
      if (m.reduced) m.sway = false;
      setReduced(m.reduced);
    };
    reduce.addEventListener('change', onReduce);
    setHydrated(true);
    kick();
    return () => {
      reduce.removeEventListener('change', onReduce);
      cancelAnimationFrame(m.raf);
      clearTimeout(m.tidyTimer);
      clearTimeout(m.restTimer);
      m.raf = 0;
    };
  }, [kick]);

  // Every React commit (hover, selection, links → buttons) redraws once so new
  // elements pick up the current frame, the selected plate gets room and the
  // hovered tag picks a side.
  useLayoutEffect(() => {
    selectedIndex.current = selected ? stops.findIndex((s) => s.id === selected) : -1;
    hoverIndex.current = hover ? stops.findIndex((s) => s.id === hover) : -1;
    if (hydrated) redraw();
  });

  // Measure the name tags as laid out (the estimate from the text can be a few px short, and
  // the caption size changes with the screen), so plates keep clear of the real tag. Each tag
  // is measured in both styles: full size (hovered, selected) and quiet (data-tag="on",
  // smaller type). The attribute is put back before anything is painted.
  const measureTags = useCallback(() => {
    const lead: number[] = [];
    const quiet: number[] = [];
    stops.forEach((s, i) => {
      const li = pinRefs.current[i];
      const label = li?.querySelector<HTMLElement>('.globe-pin__label');
      const was = li?.dataset.tag;
      if (li && label) {
        delete li.dataset.tag;
        lead[i] = label.offsetWidth;
        li.dataset.tag = 'on';
        quiet[i] = label.offsetWidth;
        if (was === undefined) delete li.dataset.tag;
        else li.dataset.tag = was;
      }
      lead[i] ||= tagWidth(s.region);
      quiet[i] ||= Math.round(lead[i] * 0.88);
    });
    tagWidths.current = { lead, quiet };
    tagWidthsVersion.current++;
  }, [stops]);
  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => {
      if (!live) return;
      measureTags();
      redraw();
    });
    return () => {
      live = false;
    };
  }, [measureTags, redraw]);

  // Size of the drawn globe (CSS px per viewBox unit) for drag speed and pin spacing.
  useEffect(() => {
    const frame = frameRef.current;
    const stage = stageRef.current;
    if (!frame || !stage) return;
    const ro = new ResizeObserver(() => {
      measureTags();
      const f = frame.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      if (f.width > 0) {
        px.current = f.width / VIEW;
        frame.style.setProperty('--u', (VIEW / f.width).toFixed(4));
        bounds.current = { x0: s.left - f.left, x1: s.right - f.left, y0: s.top - f.top, y1: s.bottom - f.top };
        // Home for this layout; on first measure, settle from the server's view into it.
        home.current = focusRotation(HOME_FOCUS.lng, HOME_FOCUS.lat, visibleCentre());
        const m = motion.current;
        if (!settled.current) {
          settled.current = true;
          // (instant under reduced motion: tweenTo jumps)
          if (!m.touched && !m.tween && !m.dragging) tweenTo(home.current, 1100);
        }
      }
      redraw();
    });
    ro.observe(frame);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [redraw, tweenTo, visibleCentre, measureTags]);

  // Pause the idle sway, and the CSS loops (travelling lights, ripples), while
  // the globe itself is off screen: the stage, not the whole island, which on
  // a phone also holds the long stop list below the globe.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const io = new IntersectionObserver(([entry]) => {
      motion.current.inView = entry.isIntersecting;
      if (entry.isIntersecting) {
        delete stage.dataset.offscreen;
        kick();
      } else stage.dataset.offscreen = '';
    });
    io.observe(stage);
    return () => io.disconnect();
  }, [kick]);

  // Drag to turn. Mouse/pen: any direction. Touch: the stage has
  // touch-action: pan-y, so vertical swipes scroll the page (the browser
  // cancels our pointer) and only sideways drags turn the globe.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const m = motion.current;
    let start: null | { id: number; x: number; y: number; rot: Rotation; touch: boolean } = null;
    let dragging = false;
    let suppressClick = false;
    let samples: { t: number; l: number; p: number }[] = [];

    const end = (withInertia: boolean, at = 0) => {
      const last = samples[samples.length - 1];
      // no fling if the pointer rested before letting go
      if (dragging && withInertia && !m.reduced && samples.length > 1 && at - last.t < 80) {
        const first = samples.find((s) => last.t - s.t <= 90) ?? samples[0];
        const dt = last.t - first.t;
        if (dt > 0) {
          const v: Rotation = [(last.l - first.l) / dt, (last.p - first.p) / dt];
          if (Math.hypot(v[0], v[1]) > 0.01) {
            m.vel = [clamp(v[0], -1.2, 1.2), clamp(v[1], -0.6, 0.6)];
            kick();
          }
        }
      }
      if (dragging) setGrabbing(false);
      const wasDragging = dragging;
      start = null;
      dragging = false;
      m.dragging = false;
      samples = [];
      if (wasDragging) {
        // the plates may have settled while the globe was held still: tidy them now it is let go
        m.tidy = true;
        m.atRest = false;
        kick();
      }
    };

    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      suppressClick = false;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, rot: [rot.current[0], rot.current[1]], touch: e.pointerType === 'touch' };
      // grabbing a moving globe stops it
      if (m.vel || m.tween) {
        m.vel = null;
        m.tween = null;
        start.rot = [rot.current[0], rot.current[1]];
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!dragging) {
        if (Math.hypot(dx, dy) < (start.touch ? 8 : 4)) return;
        if (start.touch && Math.abs(dy) > Math.abs(dx)) {
          start = null; // a scroll, not a turn
          return;
        }
        dragging = true;
        m.dragging = true;
        engage();
        setGrabbing(true);
        try {
          stage.setPointerCapture(e.pointerId);
        } catch {
          /* pointer already gone */
        }
        // restart from here so the globe does not jump by the threshold
        start = { ...start, x: e.clientX, y: e.clientY, rot: [rot.current[0], rot.current[1]] };
        return;
      }
      e.preventDefault();
      const k = 180 / Math.PI / (R * px.current); // degrees per CSS px at the centre
      const l = start.rot[0] + (e.clientX - start.x) * k;
      const p = clampPitch(start.rot[1] - (e.clientY - start.y) * k);
      rot.current = [l, p];
      samples.push({ t: e.timeStamp, l, p });
      if (samples.length > 12) samples.shift();
      m.settle = 0;
      m.tidy = true;
      m.atRest = false;
      kick();
    };
    const onUp = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      if (dragging) suppressClick = true;
      end(true, e.timeStamp);
    };
    const onCancel = (e: PointerEvent) => {
      if (start && e.pointerId === start.id) end(false);
    };
    // Touch pointers start implicitly captured by the element under the finger
    // (the sphere's SVG). Taking the capture for the stage fires
    // lostpointercapture on that element, which bubbles up here: only a lost
    // capture on the stage itself ends the drag.
    const onLostCapture = (e: PointerEvent) => {
      if (e.target === stage) onCancel(e);
    };
    // A drag that ends on a pin must not also click it. A keyboard activation (Enter / Space,
    // detail 0) is never the drag's click: a touch drag sends none, so it still gets through.
    const onClick = (e: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      if (e.detail === 0) return;
      e.stopPropagation();
      e.preventDefault();
    };

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onCancel);
    stage.addEventListener('lostpointercapture', onLostCapture);
    stage.addEventListener('click', onClick, true);
    return () => {
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onCancel);
      stage.removeEventListener('lostpointercapture', onLostCapture);
      stage.removeEventListener('click', onClick, true);
    };
  }, [engage, kick]);

  // Esc closes the card; focus goes back to whatever opened it when focus was
  // in the card, on that control, or on the globe.
  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const active = document.activeElement;
      close(!!active && (active === document.body || !!rootRef.current?.contains(active)));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected, close]);

  // Phones: the bottom sheet is fixed to the screen, so it closes once the reader scrolls past
  // the whole island (on to the notes and the footer). The root, not the stage: the sheet stays
  // open while they scroll down the stop list below the globe.
  useEffect(() => {
    const root = rootRef.current;
    if (!selected || variant !== 'full' || !root) return;
    const io = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry.isIntersecting && window.matchMedia(MOBILE).matches) close(false);
    });
    io.observe(root);
    return () => io.disconnect();
  }, [selected, variant, close]);

  // After a selection renders: move focus / scroll the card or the globe into view.
  useLayoutEffect(() => {
    const todo = afterSelect.current;
    if (!todo || !selected) return;
    afterSelect.current = null;
    const card = cardRef.current;
    const smooth = motion.current.reduced ? 'auto' : 'smooth';
    if (todo.focusCard && card) card.focus({ preventScroll: true });
    if (todo.reveal && card) card.scrollIntoView({ block: 'nearest', behavior: smooth });
    if (todo.showGlobe && stageRef.current) {
      const r = stageRef.current.getBoundingClientRect();
      // The sheet is still sliding in (a transform), so take its resting top from its layout height.
      const sheetTop = card ? window.innerHeight - card.offsetHeight : window.innerHeight;
      // the globe is mostly scrolled away (a row low in the list) ...
      const offScreen = r.bottom < r.height * 0.35;
      // ... or the stop, turned to the middle of the stage, and its plate below it would sit under the sheet
      const underSheet = r.top + r.height / 2 + 48 > sheetTop;
      if (offScreen || underSheet) stageRef.current.scrollIntoView({ block: 'start', behavior: smooth });
    }
  }, [selected]);

  // Home: keep the pressed chip in view in the sideways-scrolling chip row (below 760px). Only the
  // row scrolls, never the page (so not scrollIntoView); the last 48px of the row fade out.
  const showChip = useCallback((chip: HTMLElement) => {
    const row = chipsRef.current;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const r = row.getBoundingClientRect();
    const c = chip.getBoundingClientRect();
    const start = r.left + parseFloat(getComputedStyle(row).paddingLeft);
    const end = r.right - 48;
    const by = c.left < start ? c.left - start : c.right > end ? c.right - end : 0;
    if (by) row.scrollTo({ left: row.scrollLeft + by, behavior: motion.current.reduced ? 'auto' : 'smooth' });
  }, []);
  useEffect(() => {
    if (variant !== 'compact' || !selected) return;
    const chip = chipsRef.current?.querySelector<HTMLElement>(`[data-stop="${selected}"]`);
    if (chip) showChip(chip);
  }, [selected, variant, showChip]);

  /* ----- keyboard on the globe ----- */

  const onGlobeKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 45 : 15;
    let delta: Rotation | null = null;
    if (event.key === 'ArrowLeft') delta = [step, 0];
    else if (event.key === 'ArrowRight') delta = [-step, 0];
    else if (event.key === 'ArrowUp') delta = [0, -step * 0.66];
    else if (event.key === 'ArrowDown') delta = [0, step * 0.66];
    else if (event.key === 'Home') {
      event.preventDefault();
      engage();
      tweenTo(home.current);
      return;
    }
    if (!delta) return;
    event.preventDefault();
    engage();
    if (event.repeat) {
      // A held key turns the globe a third of a step per repeat. Restarting the eased tween on every
      // repeat never gets past its slow start, while its target runs on past 180° and flips round.
      const m = motion.current;
      m.tween = null;
      m.vel = null;
      rot.current = [rot.current[0] + delta[0] / 3, clampPitch(rot.current[1] + delta[1] / 3)];
      m.settle = 0;
      m.tidy = true;
      m.atRest = false;
      kick();
      return;
    }
    const base = motion.current.tween?.to ?? rot.current;
    tweenTo([base[0] + delta[0], base[1] + delta[1]], 320);
  };

  /* ----- render helpers ----- */

  const hoverProps = (id: string) => ({
    onPointerEnter: (e: ReactPointerEvent) => {
      if (e.pointerType !== 'touch') setHover(id);
    },
    onPointerLeave: () => setHover((h) => (h === id ? null : h)),
    // keyboard focus only: focus handed back after a tap or click (closing a card) highlights nothing
    onFocus: (e: ReactFocusEvent<HTMLElement>) => {
      if (e.currentTarget.matches(':focus-visible')) setHover(id);
    },
    onBlur: () => setHover((h) => (h === id ? null : h)),
  });

  const card = (stop: GlobeStop) => (
    <StopCard
      stop={stop}
      id={cardId}
      km={kmById.get(stop.id)}
      originRegion={origin?.region}
      cardRef={cardRef}
      onClose={() => close(true)}
      level={headingLevel}
    />
  );

  const stage = (
    <div ref={stageRef} className="globe__stage">
      <div ref={frameRef} className="globe__frame">
        <svg className="globe__svg" viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id={`${idPrefix}-sea`} cx="0.56" cy="0.36" r="0.7">
              <stop offset="0" className="globe-stop--sea-0" />
              <stop offset="0.55" className="globe-stop--sea-1" />
              <stop offset="0.85" className="globe-stop--sea-2" />
              <stop offset="1" className="globe-stop--sea-3" />
            </radialGradient>
            <radialGradient id={`${idPrefix}-shade`} cx="0.56" cy="0.38" r="0.62">
              <stop offset="0.55" className="globe-stop--shade-0" />
              <stop offset="1" className="globe-stop--shade-1" />
            </radialGradient>
            <radialGradient id={`${idPrefix}-shine`} cx="0.6" cy="0.3" r="0.42">
              <stop offset="0" className="globe-stop--shine-0" />
              <stop offset="1" className="globe-stop--shine-1" />
            </radialGradient>
            <radialGradient id={`${idPrefix}-air`} cx={C} cy={C} r={R * 1.16} gradientUnits="userSpaceOnUse">
              <stop offset={R / (R * 1.16) - 0.004} className="globe-stop--air-0" />
              <stop offset={R / (R * 1.16)} className="globe-stop--air-1" />
              <stop offset="0.93" className="globe-stop--air-2" />
              <stop offset="1" className="globe-stop--air-3" />
            </radialGradient>
            <clipPath id={`${idPrefix}-clip`}>
              <circle cx={C} cy={C} r={R} />
            </clipPath>
            <filter id={`${idPrefix}-glow`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
          </defs>

          <circle className="globe__air" cx={C} cy={C} r={R * 1.16} fill={`url(#${idPrefix}-air)`} />
          <g clipPath={`url(#${idPrefix}-clip)`}>
            <circle className="globe__sea" cx={C} cy={C} r={R} fill={`url(#${idPrefix}-sea)`} />
            <path ref={graticuleRef} className="globe__graticule" d={initial.graticule} />
            <path ref={equatorRef} className="globe__equator" d={initial.equator} />
            {SEA_LABELS.map((l, i) => (
              <text
                key={l.text}
                ref={(el) => {
                  labelRefs.current[i] = el;
                }}
                className="globe__sea-label"
                x={initial.labels[i].x}
                y={initial.labels[i].y}
                textAnchor="middle"
                style={{ opacity: clamp((initial.labels[i].depth - 0.35) / 0.3, 0, 1) }}
                suppressHydrationWarning
              >
                {l.text}
              </text>
            ))}
            {/* paper-cut land: a soft offset copy underneath reads as a cast shadow */}
            <g className="globe__land-group">
              <use href={`#${idPrefix}-land`} className="globe__land-shadow" transform="translate(1.5 3)" />
              <path ref={landRef} id={`${idPrefix}-land`} className="globe__land" d={initial.land} />
            </g>
            <path ref={bordersRef} className="globe__borders" d={initial.borders} />
            <circle className="globe__shade" cx={C} cy={C} r={R} fill={`url(#${idPrefix}-shade)`} />
            <circle className="globe__shine" cx={C} cy={C} r={R} fill={`url(#${idPrefix}-shine)`} />
          </g>
          <circle className="globe__rim" cx={C} cy={C} r={R} />

          <g className="globe__routes">
            {routes.map((r, i) => (
              <g
                key={r.id}
                ref={(el) => {
                  routeRefs.current[i] = el;
                }}
                className={cx('globe-route', `globe-route--${r.kind}`, hi === r.id && 'is-hi')}
                style={{ '--i': i, '--dur': `${(3.2 + r.km / 4000).toFixed(2)}s` } as CSSProperties}
              >
                <path
                  data-part="ground"
                  className="globe-route__ground"
                  d={initial.routes[i].ground}
                  suppressHydrationWarning
                />
                <path data-part="far" className="globe-route__far" d={initial.routes[i].far} suppressHydrationWarning />
                <path
                  data-part="near"
                  className="globe-route__glow"
                  d={initial.routes[i].near}
                  filter={`url(#${idPrefix}-glow)`}
                  suppressHydrationWarning
                />
                <path
                  data-part="near"
                  className="globe-route__casing"
                  d={initial.routes[i].near}
                  suppressHydrationWarning
                />
                <path
                  data-part="near"
                  className="globe-route__line"
                  d={initial.routes[i].near}
                  suppressHydrationWarning
                />
                <path
                  data-part="all"
                  className="globe-route__trail"
                  d={initial.routes[i].all}
                  pathLength={100}
                  suppressHydrationWarning
                />
                <path
                  data-part="all"
                  className="globe-route__spark"
                  d={initial.routes[i].all}
                  pathLength={100}
                  suppressHydrationWarning
                />
              </g>
            ))}
          </g>
        </svg>

        {hydrated && (
          <div
            className="globe__surface"
            tabIndex={0}
            role="application"
            aria-roledescription="globe"
            aria-label="Globe. Arrow keys turn it, Shift turns it further, Home resets the view."
            aria-describedby={descId}
            onKeyDown={onGlobeKey}
            onFocus={engage}
          />
        )}

        <ol className="globe__pins" aria-label="Pins on the globe">
          {stops.map((s, i) => {
            const p = initial.pins[i];
            const isSel = selected === s.id;
            const label = `Stop ${s.num}: ${s.region}, ${s.localName.text}${s.status === 'todo' ? ' (research in progress)' : ''}`;
            const inner = (
              <>
                <Badge stop={s} className="globe-pin__badge" />
                <span className="globe-pin__label" aria-hidden="true">
                  {s.region}
                </span>
              </>
            );
            return (
              <li
                key={s.id}
                ref={(el) => {
                  pinRefs.current[i] = el;
                }}
                className={cx(
                  'globe-pin',
                  s.route === 'origin' && 'globe-pin--origin',
                  hi === s.id && 'is-hi',
                  isSel && 'is-sel',
                )}
                style={pinVars(p) as CSSProperties}
                data-label={p.side}
                data-tag={p.tag ? 'on' : 'off'}
                suppressHydrationWarning
              >
                <span className="globe-pin__dot" aria-hidden="true" />
                <span className="globe-pin__stem" aria-hidden="true" />
                {hydrated ? (
                  <button
                    type="button"
                    className="globe-pin__button"
                    data-stop={s.id}
                    aria-label={label}
                    aria-pressed={isSel}
                    aria-controls={isSel ? cardId : undefined}
                    onClick={(e) => toggle(s.id, 'pin', e)}
                    {...hoverProps(s.id)}
                  >
                    {inner}
                  </button>
                ) : (
                  <a className="globe-pin__button" href={s.href} aria-label={`${label}. Open the stop page`}>
                    {inner}
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <p className={cx('globe__hint', engaged && 'is-gone')} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" className="globe__hint-icon">
          <path d="M4 12h16M4 12l4-4M4 12l4 4M20 12l-4-4M20 12l-4 4" />
        </svg>
        <span>Drag to spin</span>
        <span className="globe__hint-more">· pick a stop to fly there</span>
      </p>
      {hydrated && !reduced && (
        <button type="button" className="globe__pause" onClick={togglePause}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            {paused ? <path d="M4.5 2.8v10.4L13 8z" /> : <path d="M4 3h2.6v10H4zM9.4 3H12v10H9.4z" />}
          </svg>
          {paused ? 'Play motion' : 'Pause motion'}
        </button>
      )}
      {hydrated && (
        <button
          type="button"
          className={cx('globe__home', engaged && 'is-shown')}
          tabIndex={engaged ? 0 : -1}
          aria-hidden={!engaged}
          onClick={() => tweenTo(home.current)}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M3.2 6.2A5.2 5.2 0 1 1 2.9 10" />
            <path d="M2.6 2.8v3.6h3.6" />
          </svg>
          Back to {origin?.region ?? 'the start'}
        </button>
      )}
    </div>
  );

  const description = (
    <p className="sr-only" id={descId}>
      Interactive globe with {stops.length} stops
      {origin ? ` and an arc from ${origin.region} to each of the others` : ''}. Drag it or use the arrow keys to turn it.
      Choosing a stop turns the globe to it and opens its card; Escape closes the card.
    </p>
  );

  const rows = (
    <ol className="globe-list" aria-label="Stops">
      {stops.map((s) => {
        const isSel = selected === s.id;
        const inner = (
          <>
            <Badge stop={s} />
            <span className="globe-row__text">
              <span className="globe-row__region">{s.region}</span>
              <span className="globe-row__name">
                <Runs runs={s.localName.runs} />
              </span>
            </span>
            <span className="globe-row__meta">
              {s.era && <span className="globe-row__era">{s.era}</span>}
              <span className="globe-row__route">{ROUTE_LABEL[s.route]}</span>
            </span>
          </>
        );
        return (
          <li key={s.id} className={cx('globe-list__item', isSel && 'is-sel')}>
            {hydrated ? (
              <button
                type="button"
                className={cx('globe-row', hi === s.id && 'is-hi')}
                data-stop={s.id}
                aria-pressed={isSel}
                aria-controls={isSel ? cardId : undefined}
                onClick={(e) => toggle(s.id, 'row', e)}
                {...hoverProps(s.id)}
              >
                {inner}
                <span className="sr-only">, show on the globe</span>
              </button>
            ) : (
              <a className="globe-row" href={s.href}>
                {inner}
              </a>
            )}
            {isSel && card(s)}
          </li>
        );
      })}
    </ol>
  );

  if (variant === 'full') {
    return (
      <div
        ref={rootRef}
        className={cx('globe', 'globe--full', hydrated && 'is-live', grabbing && 'is-grabbing', dimRoutes && 'has-hi')}
      >
        {children && <div className="globe__head">{children}</div>}
        {stage}
        <div className="globe__panel">
          {description}
          {rows}
          <Legend originRegion={origin?.region} hasMedia={hasMedia} level={headingLevel} />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={cx('globe', 'globe--compact', hydrated && 'is-live', grabbing && 'is-grabbing', dimRoutes && 'has-hi')}
    >
      {description}
      {stage}
      <ol ref={chipsRef} className="globe-chips" aria-label="Stops" onFocus={(e) => showChip(e.target)}>
        {stops.map((s) => {
          const isSel = selected === s.id;
          const inner = (
            <>
              <Badge stop={s} className="globe-badge--sm" />
              <span>{s.region}</span>
            </>
          );
          return (
            <li key={s.id}>
              {hydrated ? (
                <button
                  type="button"
                  className={cx('globe-chip', hi === s.id && 'is-hi')}
                  data-stop={s.id}
                  aria-pressed={isSel}
                  aria-controls={isSel ? cardId : undefined}
                  onClick={(e) => toggle(s.id, 'chip', e)}
                  {...hoverProps(s.id)}
                >
                  {inner}
                </button>
              ) : (
                <a className="globe-chip" href={s.href}>
                  {inner}
                </a>
              )}
            </li>
          );
        })}
      </ol>
      <div className="globe__aside">
        {selectedStop ? (
          card(selectedStop)
        ) : (
          <div className="globe-intro">
            <p className="globe-intro__kicker t-mono-label">{stops.length} stops · one journey</p>
            <p className="globe-intro__title">Every arc starts in {origin?.region ?? 'one kitchen'}.</p>
            <p className="globe-intro__body t-small">
              Drag the globe to follow the arcs across Asia and the Pacific. Pick a stop below and the globe flies
              there and opens its card.
            </p>
            <Legend originRegion={origin?.region} hasMedia={hasMedia} level={headingLevel} />
          </div>
        )}
      </div>
    </div>
  );
}
