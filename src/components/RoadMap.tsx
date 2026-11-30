import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type MapStop = {
  id: string;
  region: string;
  title: string;
  localName: string;
  route: 'origin' | 'migration' | 'media';
  status: string;
  lat: number;
  lng: number;
};

const ROUTE_COLOR: Record<MapStop['route'], string> = {
  origin: '#a13d34',
  migration: '#9a6037',
  media: '#557794',
};

const DESTINATION_ROUTE_COLOR: Record<string, string> = {
  'north-america': '#557794',
  malaysia: '#78815c',
  vietnam: '#937246',
  hawaii: '#6d8294',
  japan: '#a44f40',
  philippines: '#b37a42',
  taiwan: '#9a654f',
  'hong-kong': '#795b50',
};

/** Shift longitudes so routes across the Pacific don't wrap the long way round. */
function unwrap(originLng: number, lng: number) {
  let d = lng - originLng;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return originLng + d;
}

function greatCircleRoute(start: L.LatLng, end: L.LatLng) {
  const radians = Math.PI / 180;
  const degrees = 180 / Math.PI;
  const toVector = (point: L.LatLng) => {
    const lat = point.lat * radians;
    const lng = point.lng * radians;
    return [Math.cos(lat) * Math.cos(lng), Math.cos(lat) * Math.sin(lng), Math.sin(lat)];
  };
  const [x1, y1, z1] = toVector(start);
  const [x2, y2, z2] = toVector(end);
  const angle = Math.acos(Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2)));
  if (angle < 1e-6) return [start, end];

  const sinAngle = Math.sin(angle);
  const steps = Math.max(16, Math.ceil(angle * 32));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const startWeight = Math.sin((1 - t) * angle) / sinAngle;
    const endWeight = Math.sin(t * angle) / sinAngle;
    const x = startWeight * x1 + endWeight * x2;
    const y = startWeight * y1 + endWeight * y2;
    const z = startWeight * z1 + endWeight * z2;
    const lat = Math.atan2(z, Math.hypot(x, y)) * degrees;
    const lng = Math.atan2(y, x) * degrees;
    return L.latLng(lat, unwrap(start.lng, lng));
  });
}

export default function RoadMap({ stops, base }: { stops: MapStop[]; base: string }) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!el.current) return;
    const origin = stops.find((s) => s.route === 'origin');
    const map = L.map(el.current, {
      worldCopyJump: false,
      scrollWheelZoom: false,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
    }).setView(
      [origin?.lat ?? 20, origin?.lng ?? 120],
      2,
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 8,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const points: L.LatLngExpression[] = [];
    const routes: L.Polyline[] = [];
    const markers: { marker: L.CircleMarker; origin: boolean }[] = [];
    for (const s of stops) {
      const lng = origin ? unwrap(origin.lng, s.lng) : s.lng;
      const pos: L.LatLngExpression = [s.lat, lng];
      points.push(pos);

      if (origin && s.id !== origin.id) {
        const route = L.polyline(greatCircleRoute(L.latLng(origin.lat, origin.lng), L.latLng(pos)), {
          color: DESTINATION_ROUTE_COLOR[s.id] ?? ROUTE_COLOR[s.route],
          weight: 2,
          dashArray: '10 10',
          dashOffset: `${(routes.length * 3) % 14}`,
          lineCap: 'round',
          opacity: 0.85,
        }).bindTooltip(s.region, { sticky: true }).addTo(map);
        routes.push(route);
      }

      const marker = L.circleMarker(pos, {
        radius: s.route === 'origin' ? 4 : 3,
        color: '#fff',
        weight: 1.5,
        fillColor: ROUTE_COLOR[s.route],
        fillOpacity: s.status === 'todo' ? 0.45 : 1,
      }).addTo(map);
      markers.push({ marker, origin: s.route === 'origin' });

      const popup = document.createElement('div');
      const h = document.createElement('strong');
      h.textContent = s.localName ? `${s.region} · ${s.localName}` : s.region;
      const p = document.createElement('div');
      p.textContent = s.title;
      const a = document.createElement('a');
      a.href = `${base}stops/${s.id}/`;
      a.textContent = s.status === 'todo' ? 'Research in progress →' : 'Read the story →';
      popup.append(h, p, a);
      marker.bindPopup(popup);
      marker.bindTooltip(s.region);
    }
    // Fitting needs the container's real size. On a cold load the island can run before
    // layout settles (size 0), which makes fitBounds jump to max zoom over open ocean.
    // So fit only once the container has a size, and keep Leaflet's size in sync after.
    const bounds = points.length > 1 ? L.latLngBounds(points) : null;
    let fitted = false;
    const fit = () => {
      const { clientWidth, clientHeight } = el.current ?? { clientWidth: 0, clientHeight: 0 };
      if (clientWidth === 0 || clientHeight === 0) return;
      map.invalidateSize();
      if (!fitted && bounds) {
        map.fitBounds(bounds, { padding: [16, 16] });
        fitted = true;
      }
    };
    const updateDetail = () => {
      const detail = Math.max(0, Math.min(1, (map.getZoom() - 2) / 2));
      const weight = 1.5 + detail * 3.5;
      routes.forEach((route) => route.setStyle({
        weight,
        dashArray: map.getZoom() < 3 ? '8 9' : '14 12',
      }));
      markers.forEach(({ marker, origin: isOrigin }) => {
        marker.setRadius((isOrigin ? 4 : 3) + detail * 4);
        marker.setStyle({ weight: 1.25 + detail * 0.75 });
      });
    };
    fit();
    updateDetail();
    map.on('zoomend', updateDetail);
    const observer = new ResizeObserver(fit);
    observer.observe(el.current);

    return () => {
      observer.disconnect();
      map.off('zoomend', updateDetail);
      map.remove();
    };
  }, [stops, base]);

  return <div ref={el} className="roadmap" role="region" aria-label="Map of char siu roadmap stops" />;
}
