/**
 * Interactive layer of the atlas map (React island, hydrated client:visible).
 *
 * Receives pins that <AtlasMap> already projected at build time, so there is
 * no map maths in the browser. Renders, over the static base map (children):
 * - the great-circle routes and leader lines (one SVG, same viewBox)
 * - one pin per stop, in stop order: a <button> that opens a card next to it
 *   (Figma Map/Pin 55:1572 + Map/Popover 55:2551)
 * - the key (Figma Map/Legend 55:2521)
 * - variant "full": a stop list synced with the pins (hover / focus either
 *   one and the other lights up, with the route)
 *
 * Before hydration (and without JS) pins and rows are plain links to the stop
 * pages. Keyboard: Tab walks the pins in stop order, Enter / Space opens the
 * card, Tab moves into it, Esc closes it and returns focus to the pin.
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import type { LayoutKey, MapStopData, NameRun } from './types';

interface Props {
  stops: MapStopData[];
  /** viewBox size of the base map */
  width: number;
  height: number;
  variant: 'compact' | 'full';
  /** unique prefix for element ids (two maps can share a page) */
  idPrefix: string;
  /** static base map SVG rendered by AtlasMap.astro */
  children?: ReactNode;
}

const LAYOUTS: LayoutKey[] = ['xl', 'lg', 'md', 'sm'];
const ROUTE_LABEL = { origin: 'Origin', migration: 'Migration', media: 'Media' } as const;
// The pin's resting radius when active (36px), used to place the card off it.
const ACTIVE_RADIUS = 18;

interface CardPos {
  left: number;
  top: number;
  arrow: number;
  below: boolean;
}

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

function pinStyle(stop: MapStopData): CSSProperties {
  const vars: Record<string, string> = {};
  for (const key of LAYOUTS) {
    vars[`--x-${key}`] = `${stop.pins[key].x}%`;
    vars[`--y-${key}`] = `${stop.pins[key].y}%`;
  }
  return vars as CSSProperties;
}

function pinLabel(stop: MapStopData) {
  const research = stop.status === 'todo' ? ' (research in progress)' : '';
  return `Stop ${stop.num}: ${stop.region}, ${stop.localName.text}${research}`;
}

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/* ---------- Card (Map/Popover) ---------- */

function StopCard({
  stop,
  id,
  cardRef,
  pos,
  onClose,
}: {
  stop: MapStopData;
  id: string;
  cardRef: RefObject<HTMLDivElement | null>;
  pos: CardPos | null;
  onClose: () => void;
}) {
  const nameId = `${id}-name`;
  const meta = [stop.localName.latin, stop.localName.language].filter(Boolean).join(' · ');
  const style: CSSProperties = pos
    ? ({ left: `${pos.left}px`, top: `${pos.top}px`, '--arrow': `${pos.arrow}px` } as CSSProperties)
    : { left: 0, top: 0, visibility: 'hidden' };

  return (
    <div
      ref={cardRef}
      id={id}
      className={cx('atlas-card', pos?.below && 'is-below')}
      role="group"
      aria-labelledby={nameId}
      style={style}
    >
      <p className="atlas-card__kicker t-mono-label">
        {stop.num} · {stop.region}
      </p>
      <h3 className="atlas-card__name t-h2" id={nameId}>
        <Runs runs={stop.localName.runs} />
      </h3>
      {meta && <p className="atlas-card__meta t-small">{meta}</p>}
      <p className="atlas-card__summary t-small">{stop.summary}</p>
      {(stop.era || stop.hasVideo || stop.route === 'origin' || stop.status === 'todo') && (
        <ul className="atlas-card__tags" aria-label="Details">
          {stop.route === 'origin' && <li className="atlas-badge atlas-badge--sage">Origin</li>}
          {stop.era && <li className="atlas-badge atlas-badge--sage">{stop.era}</li>}
          {stop.hasVideo && (
            <li className="atlas-badge atlas-badge--outline">
              <svg className="atlas-badge__icon" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
                <path d="M2 1.2v7.6L8.6 5z" />
              </svg>
              Video
            </li>
          )}
          {stop.status === 'todo' && <li className="atlas-badge atlas-badge--outline">Research in progress</li>}
        </ul>
      )}
      <a className="atlas-card__link" href={stop.href} aria-label={`Open stop: ${stop.region}, ${stop.title}`}>
        <span className="atlas-card__link-label">Open stop</span>
        <span className="atlas-card__link-arrow" aria-hidden="true">
          →
        </span>
      </a>
      <button type="button" className="atlas-card__close" aria-label={`Close ${stop.region}`} onClick={onClose}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" />
        </svg>
      </button>
      <svg className="atlas-card__pointer" viewBox="0 0 14 8" width="14" height="8" aria-hidden="true">
        <path className="atlas-card__pointer-fill" d="M0 0H14L7 7Z" />
        <path className="atlas-card__pointer-edge" d="M0.5 0.5L7 7L13.5 0.5" />
      </svg>
    </div>
  );
}

/* ---------- Legend (Map/Legend) ---------- */

function Legend({ hasMedia, hasTodo }: { hasMedia: boolean; hasTodo: boolean }) {
  return (
    <div className="atlas-legend" role="group" aria-label="Map key">
      <p className="atlas-legend__title t-mono-label" aria-hidden="true">
        Routes
      </p>
      <ul className="atlas-legend__group">
        <li className="atlas-legend__row">
          <svg className="atlas-legend__key" viewBox="0 0 40 4" width="40" height="4" aria-hidden="true">
            <path className="atlas-legend__line" d="M1.5 2H38.5" />
          </svg>
          Migration route
        </li>
        {hasMedia && (
          <li className="atlas-legend__row">
            <svg className="atlas-legend__key" viewBox="0 0 40 4" width="40" height="4" aria-hidden="true">
              <path className="atlas-legend__line atlas-legend__line--dotted" d="M1.5 2H38.5" />
            </svg>
            Media route
          </li>
        )}
      </ul>
      <ul className="atlas-legend__group atlas-legend__group--stops">
        <li className="atlas-legend__row">
          <svg className="atlas-legend__key" viewBox="0 0 40 16" width="40" height="16" aria-hidden="true">
            <circle className="atlas-legend__dot" cx="20" cy="8" r="6" />
          </svg>
          Stop
        </li>
        {hasTodo && (
          <li className="atlas-legend__row">
            <svg className="atlas-legend__key" viewBox="0 0 40 16" width="40" height="16" aria-hidden="true">
              <circle className="atlas-legend__dot atlas-legend__dot--todo" cx="20" cy="8" r="5.25" />
            </svg>
            Research in progress
          </li>
        )}
      </ul>
    </div>
  );
}

/* ---------- Island ---------- */

export default function MapCards({ stops, width, height, variant, idPrefix, children }: Props) {
  const [hydrated, setHydrated] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [cardPos, setCardPos] = useState<CardPos | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const pinRefs = useRef(new Map<string, HTMLButtonElement>());
  const activeRef = useRef<string | null>(null);
  activeRef.current = active;

  const cardId = `${idPrefix}-card`;
  const hi = hover ?? active;
  const hasMedia = stops.some((s) => s.route === 'media');
  const hasTodo = stops.some((s) => s.status === 'todo');

  useEffect(() => setHydrated(true), []);

  const close = useCallback((returnFocus: boolean) => {
    const id = activeRef.current;
    setActive(null);
    if (id && returnFocus) pinRefs.current.get(id)?.focus();
  }, []);

  // Esc and outside clicks close the card.
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      // the card itself, or this stop's own pin / list row (they toggle on click)
      if (cardRef.current?.contains(target) || target.closest?.(`[data-stop="${active}"]`)) return;
      close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const focus = document.activeElement;
      const inside = focus === pinRefs.current.get(active) || !!cardRef.current?.contains(focus);
      close(inside);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [active, close]);

  // Place the card above its pin (below when it does not fit above and there is more room
  // below), kept inside the map horizontally.
  useLayoutEffect(() => {
    if (!active) {
      setCardPos(null);
      return;
    }
    const place = () => {
      const canvas = canvasRef.current;
      const card = cardRef.current;
      const pin = pinRefs.current.get(active);
      if (!canvas || !card || !pin) return;
      const box = canvas.getBoundingClientRect();
      const p = pin.getBoundingClientRect();
      const x = p.left + p.width / 2 - box.left;
      const y = p.top + p.height / 2 - box.top;
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const margin = 8;
      const gap = 12;
      const left = Math.min(Math.max(x - w / 2, margin), Math.max(margin, box.width - w - margin));
      const above = y - ACTIVE_RADIUS - gap - h;
      const roomAbove = y - ACTIVE_RADIUS - gap - margin;
      const roomBelow = box.height - (y + ACTIVE_RADIUS + gap) - margin;
      const below = above < margin && roomBelow > roomAbove;
      const top = below ? y + ACTIVE_RADIUS + gap : above;
      const arrow = Math.min(Math.max(x - left, 16), w - 16);
      setCardPos({ left: Math.round(left), top: Math.round(top), arrow: Math.round(arrow), below });
    };
    place();
    const observer = new ResizeObserver(place);
    if (canvasRef.current) observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, [active]);

  const toggle = (id: string) => setActive((current) => (current === id ? null : id));

  const openFromList = (id: string) => {
    setActive(id);
    pinRefs.current.get(id)?.focus();
  };

  // Draw the highlighted route last so it sits on top.
  const routes = stops
    .filter((s) => s.routePath)
    .sort((a, b) => Number(a.id === hi) - Number(b.id === hi));

  return (
    <div className={cx('atlas-map__layout', `atlas-map__layout--${variant}`)}>
      <div className="atlas-map__stage">
        <div ref={canvasRef} className={cx('atlas-map__canvas', hi && 'has-hi')}>
          {children}

          <svg
            className="atlas-map__overlay"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
            focusable="false"
          >
            <g className="atlas-routes">
              {routes.map((s) => (
                <path
                  key={s.id}
                  d={s.routePath}
                  className={cx('atlas-route', `atlas-route--${s.route}`, hi === s.id && 'is-hi')}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
            {LAYOUTS.map((key) => (
              <g key={key} className={`atlas-leaders atlas-leaders--${key}`}>
                {stops.map((s) => {
                  const l = s.leaders[key];
                  if (!l) return null;
                  return (
                    <g key={s.id} className={cx('atlas-leader', hi === s.id && 'is-hi')}>
                      <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} vectorEffect="non-scaling-stroke" />
                      <circle cx={l.x1} cy={l.y1} r={l.r} vectorEffect="non-scaling-stroke" />
                    </g>
                  );
                })}
              </g>
            ))}
          </svg>

          <ol className="atlas-pins" aria-label="Pins on the map">
            {stops.map((s) => {
              const isActive = active === s.id;
              const className = cx(
                'atlas-pin',
                `atlas-pin--${s.status}`,
                s.labelLeft && 'atlas-pin--label-left',
                hi === s.id && 'is-hi',
                isActive && 'is-active',
              );
              const inner = (
                <>
                  <span className="atlas-pin__num" aria-hidden="true">
                    {s.num}
                  </span>
                  <span className="atlas-pin__label" aria-hidden="true">
                    {s.region}
                  </span>
                </>
              );
              return (
                <li
                  key={s.id}
                  className="atlas-pins__item"
                  onBlur={(event) => {
                    // Tabbing out of the pin + card closes it (its own list row toggles it instead).
                    const next = event.relatedTarget as Element | null;
                    if (!isActive || !next || event.currentTarget.contains(next)) return;
                    if (next.closest(`[data-stop="${s.id}"]`)) return;
                    setActive(null);
                  }}
                >
                  {hydrated ? (
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) pinRefs.current.set(s.id, el);
                        else pinRefs.current.delete(s.id);
                      }}
                      className={className}
                      style={pinStyle(s)}
                      data-stop={s.id}
                      aria-label={pinLabel(s)}
                      aria-expanded={isActive}
                      aria-controls={isActive ? cardId : undefined}
                      onClick={() => toggle(s.id)}
                      onMouseEnter={() => setHover(s.id)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(s.id)}
                      onBlur={() => setHover(null)}
                    >
                      {inner}
                    </button>
                  ) : (
                    <a className={className} href={s.href} style={pinStyle(s)} aria-label={`${pinLabel(s)}. Open the stop page`}>
                      {inner}
                    </a>
                  )}
                  {isActive && (
                    <StopCard stop={s} id={cardId} cardRef={cardRef} pos={cardPos} onClose={() => close(true)} />
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <Legend hasMedia={hasMedia} hasTodo={hasTodo} />
      </div>

      {variant === 'full' && (
        <div className="atlas-list-panel">
          <div className="atlas-list__head">
            <h2 className="atlas-list__title t-mono-label" id={`${idPrefix}-list-title`}>
              Stops on the map
            </h2>
            <p className="atlas-list__count t-mono-caption">{stops.length} stops</p>
          </div>
          <ol className="atlas-list" aria-labelledby={`${idPrefix}-list-title`}>
            {stops.map((s) => {
              const isActive = active === s.id;
              const className = cx('atlas-row', hi === s.id && 'is-hi', isActive && 'is-active');
              const inner = (
                <>
                  <span className={cx('atlas-row__num', `atlas-row__num--${s.status}`)}>{s.num}</span>
                  <span className="atlas-row__text">
                    <span className="atlas-row__region">{s.region}</span>
                    <span className="atlas-row__name">
                      <Runs runs={s.localName.runs} />
                    </span>
                  </span>
                  <span className={cx('atlas-badge', s.route === 'origin' ? 'atlas-badge--sage' : 'atlas-badge--outline')}>
                    {ROUTE_LABEL[s.route]}
                  </span>
                </>
              );
              return (
                <li key={s.id}>
                  {hydrated ? (
                    <button
                      type="button"
                      className={className}
                      data-stop={s.id}
                      aria-expanded={isActive}
                      aria-controls={isActive ? cardId : undefined}
                      onClick={() => (isActive ? close(false) : openFromList(s.id))}
                      onMouseEnter={() => setHover(s.id)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(s.id)}
                      onBlur={() => setHover(null)}
                    >
                      {inner}
                      <span className="sr-only">, show on the map</span>
                    </button>
                  ) : (
                    <a className={className} href={s.href}>
                      {inner}
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
