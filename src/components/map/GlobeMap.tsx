/**
 * Interactive globe (React island, hydrated client:visible). Replaces the flat
 * atlas map (Peter's feedback, 1 Dec 2026: "too plain, does not invite
 * interaction").
 *
 * - An orthographic globe drawn as SVG (maths in globe-geo.ts): shaded cream
 *   sea, paper-cut sage land, faint graticule and borders, atmosphere rim.
 * - Flight arcs from the origin to every stop, lifted off the surface, with
 *   their ground track as a dotted shadow and a light travelling along each.
 * - Pins: numbered badges standing on short stems (origin = square seal),
 *   only on the side facing you; crowded badges are pushed apart.
 * - Drag to turn it (with a little inertia; on touch only sideways drags
 *   turn it, vertical drags scroll the page). Idle sway until the first
 *   interaction, none under prefers-reduced-motion.
 * - Picking a stop (list row, chip, pin or keyboard) turns the globe so the
 *   stop sits in the middle of the visible part, and opens its card.
 *
 * Variants
 * - "full" (/map/): globe on the left (cropped by the page edge on desktop),
 *   header + stop list on the right; the card opens inside the list (a bottom
 *   sheet under 900px).
 * - "compact" (home): globe + a row of stop chips, card beside the globe.
 *
 * The server renders the first frame (HOME rotation) so the page works
 * without JS: pins and rows are then plain links to the stop pages. After
 * hydration every frame is drawn imperatively (no React render per frame).
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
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
  rotationDistance,
  wrap180,
  type PinPlacement,
  type Rotation,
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
const SWAY_DEG = 26; // idle sway amplitude
const SWAY_MS = 26000; // idle sway period
const MOBILE = '(max-width: 899.98px)';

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
            <path d="M2 10Q18 -2 34 10" />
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
              <path d="M2 10Q18 -2 34 10" />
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
  const initial = useMemo(() => computeScene(HOME, stops, routes, 1), [stops, routes]);
  const origin = stops.find((s) => s.route === 'origin');
  const kmById = useMemo(() => new Map(routes.map((r) => [r.id, r.km])), [routes]);
  const hasMedia = stops.some((s) => s.route === 'media');

  const [hydrated, setHydrated] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [engaged, setEngaged] = useState(false);
  const [grabbing, setGrabbing] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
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
  const bounds = useRef<{ x0: number; x1: number } | undefined>(undefined); // visible part of the frame, CSS px
  const priority = useRef<number[]>([]); // hovered + selected stop indexes: their tags claim room first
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

  const draw = useCallback(() => {
    const b = bounds.current;
    const k = px.current;
    const scene = computeScene(rot.current, stops, routes, k, b, priority.current);
    landRef.current?.setAttribute('d', scene.land);
    bordersRef.current?.setAttribute('d', scene.borders);
    graticuleRef.current?.setAttribute('d', scene.graticule);
    equatorRef.current?.setAttribute('d', scene.equator);
    scene.routes.forEach((r, i) => {
      for (const [el, part] of routeEls.current[i] ?? []) el.setAttribute('d', r[part]);
    });
    scene.labels.forEach((l, i) => {
      const el = labelRefs.current[i];
      if (!el) return;
      el.setAttribute('x', String(l.x));
      el.setAttribute('y', String(l.y));
      // Half the label's width in viewBox units (11-unit mono caps, 0.42em
      // tracking): a label the page crop would cut ("…OCEAN") is hidden.
      const half = SEA_LABELS[i].text.length * 5.6;
      const whole = !b || ((l.x - half) * k >= b.x0 + 8 && (l.x + half) * k <= b.x1 - 8);
      el.style.opacity = whole ? clamp((l.depth - 0.35) / 0.3, 0, 1).toFixed(3) : '0';
    });
    scene.pins.forEach((p, i) => {
      const el = pinRefs.current[i];
      if (!el) return;
      applyVars(el, pinVars(p));
      el.dataset.label = p.side;
      el.dataset.tag = p.tag ? 'on' : 'off';
    });
  }, [stops, routes]);

  const tick = useCallback(
    (now: number) => {
      const m = motion.current;
      m.raf = 0;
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
        if (Math.hypot(m.vel[0], m.vel[1]) < 0.004) m.vel = null;
        else again = true;
      } else if (m.sway && m.inView && !m.dragging) {
        m.swayT += dt;
        const [l, p] = home.current;
        rot.current = [l - SWAY_DEG * Math.sin((2 * Math.PI * m.swayT) / SWAY_MS), p];
        again = true;
      }
      draw();
      if (again) m.raf = requestAnimationFrame(tick);
      else m.last = 0;
    },
    [draw],
  );

  const kick = useCallback(() => {
    const m = motion.current;
    if (!m.raf) m.raf = requestAnimationFrame(tick);
  }, [tick]);

  /** The user turned the globe or picked a stop: stop the idle sway, hide the hint. */
  const engage = useCallback(() => {
    motion.current.sway = false;
    motion.current.touched = true;
    setEngaged(true);
  }, []);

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
        // Picking from the list on a phone: bring the globe back into view to watch it turn.
        showGlobe: variant === 'full' && mobile && source === 'row',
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
    const onReduce = () => {
      m.reduced = reduce.matches;
      if (m.reduced) m.sway = false;
    };
    reduce.addEventListener('change', onReduce);
    setHydrated(true);
    kick();
    return () => {
      reduce.removeEventListener('change', onReduce);
      cancelAnimationFrame(m.raf);
      m.raf = 0;
    };
  }, [kick]);

  // Every React commit (hover, selection, links → buttons) redraws once so new
  // elements pick up the current frame, and the hovered / selected tags get
  // first claim on room.
  useLayoutEffect(() => {
    priority.current = [...new Set([hover, selected])]
      .map((id) => (id ? stops.findIndex((s) => s.id === id) : -1))
      .filter((i) => i >= 0);
    if (hydrated) draw();
  });

  // Size of the drawn globe (CSS px per viewBox unit) for drag speed and pin spacing.
  useEffect(() => {
    const frame = frameRef.current;
    const stage = stageRef.current;
    if (!frame || !stage) return;
    const ro = new ResizeObserver(() => {
      const f = frame.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      if (f.width > 0) {
        px.current = f.width / VIEW;
        frame.style.setProperty('--u', (VIEW / f.width).toFixed(4));
        bounds.current = { x0: s.left - f.left, x1: s.right - f.left };
        // Home for this layout; on first measure, settle from the server's view into it.
        home.current = focusRotation(HOME_FOCUS.lng, HOME_FOCUS.lat, visibleCentre());
        const m = motion.current;
        if (!settled.current) {
          settled.current = true;
          // (instant under reduced motion: tweenTo jumps)
          if (!m.touched && !m.tween && !m.dragging) tweenTo(home.current, 1100);
        }
      }
      draw();
    });
    ro.observe(frame);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [draw, tweenTo, visibleCentre]);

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
      start = null;
      dragging = false;
      m.dragging = false;
      samples = [];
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
    // A drag that ends on a pin must not also click it.
    const onClick = (e: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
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
      if (r.bottom < r.height * 0.35) stageRef.current.scrollIntoView({ block: 'start', behavior: smooth });
    }
  }, [selected]);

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
    const base = motion.current.tween?.to ?? rot.current;
    tweenTo([base[0] + delta[0], base[1] + delta[1]], 320);
  };

  /* ----- render helpers ----- */

  const hoverProps = (id: string) => ({
    onPointerEnter: (e: ReactPointerEvent) => {
      if (e.pointerType !== 'touch') setHover(id);
    },
    onPointerLeave: () => setHover((h) => (h === id ? null : h)),
    onFocus: () => setHover(id),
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
      <ol className="globe-chips" aria-label="Stops">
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
