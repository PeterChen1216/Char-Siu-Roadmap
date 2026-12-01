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

/** How far a badge stands above its location, and the closest two badges may get (CSS px). */
const STEM = 18;
const MIN_GAP = 31;
/** The closest a badge may get to another pin's ground dot (CSS px, centre to centre). */
const DOT_GAP = 20;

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

/**
 * Stand each visible badge on a stem above its location, then push badges
 * apart where they would overlap (Guangdong and Hong Kong are 1° apart). The
 * origin moves least. Deterministic, so the same rotation always gives the
 * same layout and pins never jitter.
 */
function placeBadges(
  anchors: { x: number; y: number; depth: number }[],
  originIndex: number,
  px: number,
  tagWidths: number[],
  bounds?: { x0: number; x1: number },
  priority: number[] = [],
) {
  const pos = anchors.map((a) => ({ x: a.x * px, y: a.y * px - STEM }));
  const live = anchors.map((a) => a.depth > 0.02);
  for (let iter = 0; iter < 12; iter++) {
    let moved = false;
    for (let i = 0; i < pos.length; i++) {
      if (!live[i]) continue;
      for (let j = i + 1; j < pos.length; j++) {
        if (!live[j]) continue;
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d = Math.hypot(dx, dy);
        if (d >= MIN_GAP) continue;
        if (d < 1e-3) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const wi = i === originIndex ? 0.2 : 1;
        const wj = j === originIndex ? 0.2 : 1;
        const push = MIN_GAP - d;
        const ux = dx / d;
        const uy = dy / d;
        pos[i].x -= ux * push * (wi / (wi + wj));
        pos[i].y -= uy * push * (wi / (wi + wj));
        pos[j].x += ux * push * (wj / (wi + wj));
        pos[j].y += uy * push * (wj / (wi + wj));
        moved = true;
      }
    }
    // Keep badges off the ground dots, their own included: pushing Hong Kong
    // clear of Guangdong can otherwise land its badge right on top of a dot.
    // The pushes from all the dots a badge is too close to are summed, so two
    // that disagree (its own dot below, a neighbour's beside it) slide the
    // badge sideways instead of undoing each other.
    for (let i = 0; i < pos.length; i++) {
      if (!live[i]) continue;
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < anchors.length; j++) {
        if (!live[j]) continue;
        const gap = j === i ? STEM : DOT_GAP;
        let dx = pos[i].x - anchors[j].x * px;
        let dy = pos[i].y - anchors[j].y * px;
        let d = Math.hypot(dx, dy);
        if (d >= gap - 0.5) continue;
        if (d < 1e-3) {
          dx = 0;
          dy = -1;
          d = 1;
        }
        fx += (dx / d) * (gap - d);
        fy += (dy / d) * (gap - d);
      }
      if (fx || fy) {
        pos[i].x += fx;
        pos[i].y += fy;
        moved = true;
      }
    }
    if (!moved) break;
  }
  // Name tags: keep one on where it covers no other badge or tag (front-most
  // pins first), trying the preferred side, then the other. The hovered and
  // selected pins come first: CSS always shows their (scaled-up) tag, so the
  // quiet tags have to make room for it rather than slide underneath.
  type Box = [number, number, number, number];
  const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const lead = new Set(priority.filter((i) => i >= 0 && i < anchors.length && live[i]));
  const scaleOf = (i: number) => (lead.has(i) ? 1.28 : 1); // .is-sel scales the button and its tag
  const badgeBox = (i: number): Box => {
    const h = 15 * scaleOf(i);
    return [pos[i].x - h, pos[i].y - h, pos[i].x + h, pos[i].y + h];
  };
  const tagBox = (i: number, side: 'left' | 'right'): Box => {
    const s = scaleOf(i);
    const w = (tagWidths[i] ?? 80) * s;
    const gap = 21 * s - 2;
    const h = 11 * s;
    return side === 'right'
      ? [pos[i].x + gap, pos[i].y - h, pos[i].x + gap + w, pos[i].y + h]
      : [pos[i].x - gap - w, pos[i].y - h, pos[i].x - gap, pos[i].y + h];
  };
  const sides = anchors.map((a): 'left' | 'right' => (a.x > C + R * 0.45 ? 'left' : 'right'));
  const tags = anchors.map(() => false);
  const placed: Box[] = [];
  const byDepth = anchors.map((_, i) => i).sort((a, b) => anchors[b].depth - anchors[a].depth);
  const order = [...lead, ...byDepth.filter((i) => !lead.has(i))];
  for (const i of order) {
    const forced = lead.has(i);
    if (!forced && anchors[i].depth < 0.3) continue;
    let done = false;
    for (const side of [sides[i], sides[i] === 'left' ? 'right' : 'left'] as const) {
      const box = tagBox(i, side);
      const outside = !!bounds && (box[0] < bounds.x0 + 4 || box[2] > bounds.x1 - 4);
      const clash =
        outside ||
        placed.some((b) => hit(box, b)) ||
        anchors.some((_, j) => j !== i && live[j] && hit(box, badgeBox(j)));
      if (!clash) {
        sides[i] = side;
        tags[i] = true;
        placed.push(box);
        done = true;
        break;
      }
    }
    // shown regardless: keep the preferred side and reserve its room
    if (!done && forced) placed.push(tagBox(i, sides[i]));
  }
  return pos.map((p, i) => ({
    dx: round1(p.x - anchors[i].x * px),
    dy: round1(p.y - anchors[i].y * px),
    side: sides[i],
    tag: tags[i],
  }));
}

/** Estimated width of a pin's name tag in CSS px (13px Inter semibold + padding). */
export const tagWidth = (text: string) => Math.round(text.length * 7.4 + 20);

/**
 * Everything drawn for one rotation. `px` is CSS px per viewBox unit (the
 * server assumes 1); it only affects how far apart crowded badges are pushed
 * and which name tags fit. `bounds` is the visible horizontal range of the
 * globe's frame in CSS px (the page may crop it); name tags stay inside it.
 * `priority`: indexes of the stops whose tag is always shown (hovered,
 * selected); the other tags keep clear of them.
 */
export function computeScene(
  rot: Rotation,
  stops: GlobeStop[],
  routes: RouteGeo[],
  px = 1,
  bounds?: { x0: number; x1: number },
  priority: number[] = [],
): Scene {
  projection.rotate([rot[0], rot[1], 0]);
  coarseProjection.rotate([rot[0], rot[1], 0]);
  const rotate = geoRotation([rot[0], rot[1], 0]) as (p: [number, number]) => [number, number];

  const anchors = stops.map((s) => {
    const { sx, sy, depth } = projectPoint(rotate, s.lng, s.lat);
    return { x: round1(C + R * sx), y: round1(C - R * sy), depth: Math.round(depth * 1000) / 1000 };
  });
  const offsets = placeBadges(
    anchors,
    stops.findIndex((s) => s.route === 'origin'),
    px,
    stops.map((s) => tagWidth(s.region)),
    bounds,
    priority,
  );

  return {
    land: path(LAND) ?? '',
    borders: coarsePath(BORDERS) ?? '',
    graticule: coarsePath(GRATICULE) ?? '',
    equator: coarsePath(EQUATOR) ?? '',
    routes: routes.map((r) => ({ ...arcPaths(r, rotate), ground: path(r.ground) ?? '' })),
    pins: anchors.map((a, i) => ({ ...a, ...offsets[i] })),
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
