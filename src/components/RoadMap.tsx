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
  origin: '#b3261e',
  migration: '#c77700',
  media: '#2f6db5',
};

/** Shift longitudes so routes across the Pacific don't wrap the long way round. */
function unwrap(originLng: number, lng: number) {
  let d = lng - originLng;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return originLng + d;
}

export default function RoadMap({ stops, base }: { stops: MapStop[]; base: string }) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!el.current) return;
    const origin = stops.find((s) => s.route === 'origin');
    const map = L.map(el.current, { worldCopyJump: false, scrollWheelZoom: false }).setView(
      [origin?.lat ?? 20, origin?.lng ?? 120],
      2,
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 8,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const points: L.LatLngExpression[] = [];
    for (const s of stops) {
      const lng = origin ? unwrap(origin.lng, s.lng) : s.lng;
      const pos: L.LatLngExpression = [s.lat, lng];
      points.push(pos);

      if (origin && s.id !== origin.id) {
        L.polyline([[origin.lat, origin.lng], pos], {
          color: ROUTE_COLOR[s.route],
          weight: 2,
          dashArray: s.route === 'media' ? '6 6' : undefined,
          opacity: 0.8,
        }).addTo(map);
      }

      const marker = L.circleMarker(pos, {
        radius: s.route === 'origin' ? 9 : 7,
        color: '#fff',
        weight: 2,
        fillColor: ROUTE_COLOR[s.route],
        fillOpacity: s.status === 'todo' ? 0.45 : 1,
      }).addTo(map);

      const popup = document.createElement('div');
      const h = document.createElement('strong');
      h.textContent = `${s.region} · ${s.localName}`;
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
        map.fitBounds(bounds, { padding: [30, 30] });
        fitted = true;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el.current);

    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [stops, base]);

  return <div ref={el} className="roadmap" role="region" aria-label="Map of char siu roadmap stops" />;
}
