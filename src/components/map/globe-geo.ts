/**
 * Globe maths for <GlobeMap>, shared by the server render and the browser
 * (pure functions, no DOM access).
 *
 * Orthographic projection in a fixed 1000 × 1000 viewBox: the sphere has
 * radius R = 400 around (500, 500). The 100-unit margin holds the flight arcs,
 * which rise up to 24 % of R above the surface, and the atmosphere glow.
 * CSS decides how big the viewBox is drawn (and how much of it the page
 * crops), so nothing here depends on the screen size except the pin
 * de-cluttering, which works in CSS px. Arcs keep their full height only
 * away from the horizon (see keepLift).
 *
 * Land and borders: Natural Earth 1:110m (world-atlas countries-110m, which
 * carries both the land and the countries objects).
 */
import { geoDistance, geoGraticule, geoInterpolate, geoOrthographic, geoPath, geoRotation } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Feature, LineString } from 'geojson';
import world from 'world-atlas/countries-110m.json';
import type { GlobeStop } from './types';
import { placeBadges, type Bounds, type Placement, type TagWidths } from './globe-place';

export { PLATE, ORIGIN_PLATE, SELECTED_SCALE, type Bounds, type Placement, type TagWidths } from './globe-place';

export const VIEW = 1000;
export const C = VIEW / 2;
export const R = 400;

/** d3 `projection.rotate()` angles [λ, φ]: the point (−λ, −φ) faces the viewer. */
export type Rotation = [number, number];

/**
 * Home view: the South China Sea, between the origin and its nearest stops.
 * The browser turns the globe so this point sits in the middle of the visible
 * part of the sphere (see focusRotation); HOME is that rotation for the
 * desktop /map/ layout, used for the server render.
 */
export const HOME_FOCUS = { lng: 118, lat: 18 };
export const HOME: Rotation = [-104, -18];
export const PITCH_LIMIT = 60;
/** Mean Earth radius, for the "km from the origin" line on the cards. */
const EARTH_KM = 6371;

const RAD = Math.PI / 180;

const topology = world as unknown as Topology;
const LAND = feature(topology, topology.objects.land as GeometryCollection);
const BORDERS = mesh(topology, topology.objects.countries as GeometryCollection, (a, b) => a !== b);
const GRATICULE = geoGraticule().step([15, 15])();
const EQUATOR: Feature<LineString> = {
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates: [[-180, 0], [-90, 0], [0, 0], [90, 0], [180, 0]] },
};

const projection = geoOrthographic().scale(R).translate([C, C]).precision(0.7);
const path = geoPath(projection).digits(1);
// Graticule, equator and borders are faint: a coarser resampling keeps the
// page and every frame lighter without a visible difference.
const coarseProjection = geoOrthographic().scale(R).translate([C, C]).precision(2.5);
const coarsePath = geoPath(coarseProjection).digits(1);

/** Faint sea labels printed on the globe (decoration, aria-hidden). */
export const SEA_LABELS = [
  { text: 'Pacific Ocean', lng: 166, lat: 6 },
  { text: 'Indian Ocean', lng: 80, lat: -14 },
] as const;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const clampPitch = (phi: number) => clamp(phi, -PITCH_LIMIT, PITCH_LIMIT);
/** Longitude difference wrapped into (−180, 180]. */
export const wrap180 = (d: number) => {
  let x = d % 360;
  if (x > 180) x -= 360;
  if (x <= -180) x += 360;
  return x;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/* ---------- Routes ---------- */

export interface RouteGeo {
  id: string;
  kind: 'migration' | 'media';
  /** samples along the great circle from the origin, [lng, lat] */
  points: [number, number][];
  /** position of each sample along the arc, 0 → 1 */
  t: number[];
  /** height of each sample above the ground as a fraction of R: 0 at both ends, h at the middle */
  bump: number[];
  /** the same great circle on the ground (its "shadow") */
  ground: Feature<LineString>;
  /** great-circle distance from the origin, km */
  km: number;
}

/** One flight arc from the origin stop to every other stop. */
export function buildRoutes(stops: GlobeStop[]): RouteGeo[] {
  const origin = stops.find((s) => s.route === 'origin') ?? stops[0];
  if (!origin) return [];
  const a: [number, number] = [origin.lng, origin.lat];
  return stops
    .filter((s) => s.id !== origin.id)
    .map((s) => {
      const b: [number, number] = [s.lng, s.lat];
      const d = geoDistance(a, b); // radians
      // Height grows with distance (short hops stay low), capped for the Pacific crossings.
      const h = Math.min(0.24, 0.45 * d);
      const n = clamp(Math.ceil(d / RAD / 1.25), 12, 96);
      const at = geoInterpolate(a, b);
      const points: [number, number][] = [];
      const ts: number[] = [];
      const bump: number[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        points.push(at(t) as [number, number]);
        ts.push(t);
        bump.push(h * Math.sin(Math.PI * t));
      }
      return {
        id: s.id,
        kind: s.route === 'media' ? 'media' : 'migration',
        points,
        t: ts,
        bump,
        ground: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [a, b] } },
        km: Math.round((d * EARTH_KM) / 10) * 10,
      };
    });
}

/* ---------- Scene ---------- */

export interface PinPlacement {
  /** true location, viewBox units */
  x: number;
  y: number;
  /** 1 facing the viewer, 0 on the horizon, below 0 behind the globe */
  depth: number;
  /** badge centre relative to the location, CSS px (the badge stands on a short stem) */
  dx: number;
  dy: number;
  /** which side of the badge its name tag goes on */
  side: 'left' | 'right';
  /** the name tag fits without covering another pin or tag, so it can stay on */
  tag: boolean;
}

export interface Scene {
  land: string;
  borders: string;
  graticule: string;
  equator: string;
  /**
   * Same order as the routes passed in. `near`: the part of the arc on the
   * side facing you; `far`: the part that has gone over the horizon but still
   * shows above the limb (drawn fainter); `all`: both, for the travelling light.
   */
  routes: { near: string; far: string; all: string; ground: string }[];
  /** same order as the stops passed in */
  pins: PinPlacement[];
  /** same order as SEA_LABELS */
  labels: { x: number; y: number; depth: number }[];
}


function projectPoint(rotate: (p: [number, number]) => [number, number], lng: number, lat: number) {
  const [l, p] = rotate([lng, lat]);
  const cp = Math.cos(p * RAD);
  return {
    sx: cp * Math.sin(l * RAD),
    sy: Math.sin(p * RAD),
    depth: cp * Math.cos(l * RAD),
  };
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * How much of its lift an arc keeps where it runs near the horizon.
 * Lifted arcs are pushed out radially, and near the limb "radially" points
 * sideways on screen: an arc climbing from, landing on, or running along the
 * limb would swing out past it and fold back (the Hawaiʻi arc tied a knot
 * there in the home view). So the parts of an arc within ~35° of the horizon
 * (either side) come down towards the ground. Continuous in the rotation, so
 * arcs never pop as the globe turns; arcs facing you keep their full height.
 */
const keepLift = (depth: number) => smoothstep(0, 0.6, Math.abs(depth));

/** A lifted arc as SVG path data, without the parts hidden behind the sphere. */
function arcPaths(route: RouteGeo, rotate: (p: [number, number]) => [number, number]) {
  let near = '';
  let far = '';
  let all = '';
  let prev: 'near' | 'far' | null = null;
  let prevPt = '';
  const last = route.points.length - 1;
  const ks = keepLift(projectPoint(rotate, ...route.points[0]).depth);
  const km = keepLift(projectPoint(rotate, ...route.points[last >> 1]).depth);
  const ke = keepLift(projectPoint(rotate, ...route.points[last]).depth);
  for (let i = 0; i <= last; i++) {
    const [lng, lat] = route.points[i];
    const t = route.t[i];
    // the lesser of a ramp between the two ends and a curve through start,
    // middle and end: short arcs lying along the limb flatten as a whole
    const ramp = ks + (ke - ks) * smoothstep(0, 1, t);
    const curve = ks * (1 - t) ** 2 + 2 * km * t * (1 - t) + ke * t * t;
    const k = 1 + route.bump[i] * Math.min(ramp, curve);
    const { sx, sy, depth } = projectPoint(rotate, lng, lat);
    // Behind the sphere AND inside its outline = hidden. Lifted points just past
    // the horizon still show above the limb, once they clear it by a few units:
    // a low arc grazing the limb would otherwise leave a sliver that hooks back.
    const state = depth > 0 ? 'near' : k * Math.hypot(sx, sy) > 1.012 ? 'far' : null;
    const pt = `${round1(C + R * k * sx)},${round1(C - R * k * sy)}`;
    if (state) {
      all += `${prev ? 'L' : 'M'}${pt}`;
      if (state === 'near') near += prev === 'near' ? `L${pt}` : prev === 'far' ? `M${prevPt}L${pt}` : `M${pt}`;
      else far += prev === 'far' ? `L${pt}` : prev === 'near' ? `M${prevPt}L${pt}` : `M${pt}`;
    }
    prev = state;
    prevPt = pt;
  }
  return { near, far, all };
}

/** Estimated width of a pin's full-size name tag in CSS px (13px Inter semibold + padding). */
export const tagWidth = (text: string) => Math.round(text.length * 7.4 + 20);

/** How the pins are laid out for one frame (all optional). */
export interface PinOptions {
  /** CSS px per viewBox unit (the server assumes 1): how crowded the plates are, which tags fit */
  px?: number;
  /** the visible part of the globe's frame in CSS px (the page may crop it): plates and tags stay inside */
  bounds?: Bounds;
  /** the selected stop's index, or -1: its plate is drawn bigger and the others make room for it */
  selected?: number;
  /** the hovered or focused stop's index, or -1: its tag shows; hovering moves nothing */
  hover?: number;
  /** the name tags' measured widths in CSS px at 1x; estimated from the text when missing */
  tagWidths?: TagWidths;
  /** the previous frame's pins, so plates keep their places while the globe turns */
  prev?: Placement[];
  /** the selection `prev` was laid out for (-1 none): a change means the stop was just picked */
  prevSelected?: number;
  /** the globe is still and `prev` has settled: the layout may be tidied (see PlaceInput.rest) */
  rest?: boolean;
}

/** Where each stop's pin and plate go for one rotation. */
export function placePins(rot: Rotation, stops: GlobeStop[], opts: PinOptions = {}): PinPlacement[] {
  const { px = 1, bounds, selected = -1, hover = -1, tagWidths, prev, prevSelected, rest } = opts;
  const rotate = geoRotation([rot[0], rot[1], 0]) as (p: [number, number]) => [number, number];
  const anchors = stops.map((s) => {
    const { sx, sy, depth } = projectPoint(rotate, s.lng, s.lat);
    return { x: round1(C + R * sx), y: round1(C - R * sy), depth: Math.round(depth * 1000) / 1000 };
  });
  const offsets = placeBadges({
    anchors,
    origin: stops.findIndex((s) => s.route === 'origin'),
    px,
    tagWidths: {
      // a quiet tag (smaller type) is about 0.88 of a full one
      lead: stops.map((s, i) => tagWidths?.lead[i] || tagWidth(s.region)),
      quiet: stops.map((s, i) => tagWidths?.quiet[i] || Math.round(tagWidth(s.region) * 0.88)),
    },
    bounds,
    selected,
    hover,
    prev: prev?.length === stops.length ? prev : undefined,
    prevSelected: prev?.length === stops.length ? (prevSelected ?? selected) : undefined,
    rest: rest && prev?.length === stops.length,
  });
  return anchors.map((a, i) => ({ ...a, ...offsets[i] }));
}

/** Everything drawn for one rotation; `pins` as in placePins. */
export function computeScene(rot: Rotation, stops: GlobeStop[], routes: RouteGeo[], pins: PinOptions = {}): Scene {
  projection.rotate([rot[0], rot[1], 0]);
  coarseProjection.rotate([rot[0], rot[1], 0]);
  const rotate = geoRotation([rot[0], rot[1], 0]) as (p: [number, number]) => [number, number];

  return {
    land: path(LAND) ?? '',
    borders: coarsePath(BORDERS) ?? '',
    graticule: coarsePath(GRATICULE) ?? '',
    equator: coarsePath(EQUATOR) ?? '',
    routes: routes.map((r) => ({ ...arcPaths(r, rotate), ground: path(r.ground) ?? '' })),
    pins: placePins(rot, stops, pins),
    labels: SEA_LABELS.map((l) => {
      const { sx, sy, depth } = projectPoint(rotate, l.lng, l.lat);
      return { x: round1(C + R * sx), y: round1(C - R * sy), depth };
    }),
  };
}

/**
 * Rotation that puts (lng, lat) at a given spot on the sphere instead of its
 * centre. `offset` is that spot as a fraction of the radius, x to the right
 * and y upwards (0, 0 = the centre). Used when the page crops the globe, so
 * the focused stop lands in the middle of the part you can see.
 */
export function focusRotation(lng: number, lat: number, offset = { x: 0, y: 0 }): Rotation {
  const latOnScreen = Math.asin(clamp(offset.y, -0.8, 0.8)) / RAD;
  const phi = clampPitch(latOnScreen - lat);
  // The pitch turns about the screen's vertical axis, so the sideways offset
  // only depends on the stop's own latitude: x / R = sin(shift) · cos(lat).
  const cosLat = Math.max(0.2, Math.cos(lat * RAD));
  const lambdaShift = Math.asin(clamp(offset.x / cosLat, -0.9, 0.9)) / RAD;
  return [-lng + lambdaShift, phi];
}

/** Angular distance between two rotations' view centres, degrees (for tween timing). */
export function rotationDistance(a: Rotation, b: Rotation) {
  return geoDistance([-a[0], -a[1]], [-b[0], -b[1]]) / RAD;
}

/* ---------- Idle sway ---------- */

/** Idle sway of the globe before the first interaction: amplitude, period, and how many periods it runs. */
export const SWAY_DEG = 26;
export const SWAY_MS = 26000;
export const SWAY_PERIODS = 2;
/**
 * Degrees the idle sway is away from home after `t` ms of swaying, or null once it is over.
 * The last period fades out linearly, so the globe eases back to home and stops there with no jump.
 */
export function swayOffset(t: number): number | null {
  if (t >= SWAY_MS * SWAY_PERIODS) return null;
  const fade = t <= SWAY_MS * (SWAY_PERIODS - 1) ? 1 : SWAY_PERIODS - t / SWAY_MS;
  return SWAY_DEG * fade * Math.sin((2 * Math.PI * t) / SWAY_MS);
}
