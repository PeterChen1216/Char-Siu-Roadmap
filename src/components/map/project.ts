/**
 * Build-time map maths for <AtlasMap>. Runs only in Astro frontmatter (never
 * shipped to the browser): projects Natural Earth land, the graticule, the
 * great-circle routes and the stop pins into a fixed SVG viewBox, then lays
 * the pins out for each container size so they never overlap.
 *
 * Projection: Natural Earth 1, rotated so the stops' longitude range sits in
 * the middle (Pacific-centred: Asia left, the Americas right), fitted to the
 * routes and pins with a margin.
 */
import { geoGraticule, geoNaturalEarth1, geoPath, type GeoProjection } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, LineString, Point } from 'geojson';

export type RouteKind = 'origin' | 'migration' | 'media';

export interface StopGeo {
  id: string;
  route: RouteKind;
  lat: number;
  lng: number;
}

/**
 * Pin layouts, one per container-width band. `minWidth` is the narrowest
 * rendered map width the layout must work at; `pin` is the pin diameter in
 * CSS px at that size. Separation is computed at minWidth, so pins never
 * overlap anywhere in the band. Keep in sync with the container queries in
 * atlas-map.css.
 */
export const PIN_LAYOUTS = [
  { key: 'xl', minWidth: 1000, pin: 28 },
  { key: 'lg', minWidth: 720, pin: 28 },
  { key: 'md', minWidth: 480, pin: 26 },
  { key: 'sm', minWidth: 300, pin: 24 },
] as const;
export type LayoutKey = (typeof PIN_LAYOUTS)[number]['key'];

/** A pin position as percentages of the map box (for CSS left/top). */
export interface PinPoint {
  x: number;
  y: number;
}

export interface Leader {
  /** anchor (true location) and pin centre, in viewBox units */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** anchor dot radius in viewBox units (3px at the layout's min width) */
  r: number;
}

export interface ProjectedStop {
  id: string;
  /** true location, viewBox units */
  anchor: { x: number; y: number };
  /** pin centre per layout, as % of the map box */
  pins: Record<LayoutKey, PinPoint>;
  /** leader line per layout when the pin had to move off its location */
  leaders: Partial<Record<LayoutKey, Leader>>;
  /** great-circle route from the origin, SVG path data (undefined for the origin) */
  routePath?: string;
}

export interface ProjectedMap {
  width: number;
  height: number;
  land: string;
  graticule: string;
  stops: ProjectedStop[];
  /** where to print the "Pacific Ocean" label, viewBox units (null if off-map) */
  oceanLabel: { x: number; y: number } | null;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** Longitude unwrapped into (ref - 180, ref + 180] so ranges never cross the seam. */
function unwrap(lng: number, ref: number) {
  let d = lng - ref;
  while (d > 180) d -= 360;
  while (d <= -180) d += 360;
  return ref + d;
}

/**
 * Push overlapping pins apart (deterministic: fixed iteration count, ties
 * broken by index) while a weak spring keeps each pin near its location.
 */
function relax(
  anchors: { x: number; y: number }[],
  minDist: number,
  bounds: { x0: number; y0: number; x1: number; y1: number },
) {
  const pts = anchors.map((a) => ({ ...a }));
  for (let iter = 0; iter < 600; iter++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        let dx = pts[j].x - pts[i].x;
        let dy = pts[j].y - pts[i].y;
        let d = Math.hypot(dx, dy);
        if (d >= minDist) continue;
        if (d < 1e-6) {
          const angle = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          d = 1;
        }
        const push = (minDist - d) / 2 + 0.01;
        const ux = dx / d;
        const uy = dy / d;
        pts[i].x -= ux * push;
        pts[i].y -= uy * push;
        pts[j].x += ux * push;
        pts[j].y += uy * push;
        moved = true;
      }
    }
    // weak pull back towards the true location
    for (let i = 0; i < pts.length; i++) {
      pts[i].x += (anchors[i].x - pts[i].x) * 0.02;
      pts[i].y += (anchors[i].y - pts[i].y) * 0.02;
      pts[i].x = Math.min(bounds.x1, Math.max(bounds.x0, pts[i].x));
      pts[i].y = Math.min(bounds.y1, Math.max(bounds.y0, pts[i].y));
    }
    if (!moved && iter > 10) break;
  }
  return pts;
}

export function projectMap({
  topology,
  stops,
  width,
  height,
  padding = { top: 56, right: 72, bottom: 56, left: 64 },
  context = [[94, 16]],
}: {
  topology: Topology;
  stops: StopGeo[];
  width: number;
  height: number;
  padding?: { top: number; right: number; bottom: number; left: number };
  /** [lng, lat] points to keep in view besides the stops and routes */
  context?: [number, number][];
}): ProjectedMap {
  const origin = stops.find((s) => s.route === 'origin') ?? stops[0];

  // Centre the projection on the middle of the stops' longitude range.
  const lngs = stops.map((s) => unwrap(s.lng, origin.lng));
  const centre = (Math.min(...lngs) + Math.max(...lngs)) / 2;

  const routeLines: Feature<LineString>[] = stops
    .filter((s) => s.id !== origin.id)
    .map((s) => ({
      type: 'Feature',
      properties: { id: s.id },
      geometry: {
        type: 'LineString',
        coordinates: [
          [origin.lng, origin.lat],
          [s.lng, s.lat],
        ],
      },
    }));
  const points: Feature<Point>[] = stops.map((s) => ({
    type: 'Feature',
    properties: { id: s.id },
    geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
  }));
  // Extra places that must stay in view so the westernmost stops don't sit on the edge.
  const contextPoints: Feature<Point>[] = context.map(([lng, lat]) => ({
    type: 'Feature',
    properties: {},
    geometry: { type: 'Point', coordinates: [lng, lat] },
  }));
  const fitTarget: FeatureCollection<Geometry> = {
    type: 'FeatureCollection',
    features: [...routeLines, ...points, ...contextPoints],
  };

  const projection: GeoProjection = geoNaturalEarth1()
    .rotate([-centre, 0])
    .fitExtent(
      [
        [padding.left, padding.top],
        [width - padding.right, height - padding.bottom],
      ],
      fitTarget,
    );

  // Centre the fitted content in the box (fitExtent aligns to one axis).
  const fittedPath = geoPath(projection);
  const [[bx0, by0], [bx1, by1]] = fittedPath.bounds(fitTarget);
  const [tx, ty] = projection.translate();
  projection.translate([
    tx + (padding.left + (width - padding.right) - (bx0 + bx1)) / 2,
    ty + (padding.top + (height - padding.bottom) - (by0 + by1)) / 2,
  ]);

  // Land and graticule are clipped to the box (keeps the SVG small).
  const clipped = geoNaturalEarth1()
    .rotate(projection.rotate())
    .scale(projection.scale())
    .translate(projection.translate())
    .clipExtent([
      [-2, -2],
      [width + 2, height + 2],
    ]);
  const clippedPath = geoPath(clipped).digits(1);
  const path = geoPath(projection).digits(1);

  const landObject = topology.objects.land as GeometryCollection;
  const land = clippedPath(feature(topology, landObject)) ?? '';
  const graticule = clippedPath(geoGraticule().step([30, 30])()) ?? '';

  const anchors = stops.map((s) => {
    const p = projection([s.lng, s.lat]) ?? [0, 0];
    return { x: p[0], y: p[1] };
  });

  const layouts = PIN_LAYOUTS.map((layout) => {
    const unitsPerPx = width / layout.minWidth;
    const r = (layout.pin / 2) * unitsPerPx;
    const edge = r + 4 * unitsPerPx;
    const pts = relax(anchors, (layout.pin + 6) * unitsPerPx, {
      x0: edge,
      y0: edge,
      x1: width - edge,
      y1: height - edge,
    });
    return { layout, pts, unitsPerPx, r };
  });

  const projected: ProjectedStop[] = stops.map((s, i) => {
    const pins = {} as Record<LayoutKey, PinPoint>;
    const leaders: Partial<Record<LayoutKey, Leader>> = {};
    for (const { layout, pts, unitsPerPx, r } of layouts) {
      const p = pts[i];
      pins[layout.key] = { x: round((p.x / width) * 100, 3), y: round((p.y / height) * 100, 3) };
      const moved = Math.hypot(p.x - anchors[i].x, p.y - anchors[i].y);
      if (moved > r * 0.6) {
        leaders[layout.key] = {
          x1: round(anchors[i].x, 1),
          y1: round(anchors[i].y, 1),
          x2: round(p.x, 1),
          y2: round(p.y, 1),
          r: round(3 * unitsPerPx, 1),
        };
      }
    }
    const routeLine = routeLines.find((l) => l.properties?.id === s.id);
    return {
      id: s.id,
      anchor: { x: round(anchors[i].x, 1), y: round(anchors[i].y, 1) },
      pins,
      leaders,
      routePath: routeLine ? (path(routeLine) ?? undefined) : undefined,
    };
  });

  // "Pacific Ocean" sits in open water between the Philippines and Hawaiʻi,
  // west enough to stay clear of the key (bottom-right) down to 720px wide.
  const ocean = projection([164, 8]);
  const oceanLabel =
    ocean && ocean[0] > 80 && ocean[0] < width - 80 && ocean[1] > 40 && ocean[1] < height - 40
      ? { x: round(ocean[0], 1), y: round(ocean[1], 1) }
      : null;

  return { width, height, land, graticule, stops: projected, oceanLabel };
}
