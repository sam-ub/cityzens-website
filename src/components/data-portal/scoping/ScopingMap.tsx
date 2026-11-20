'use client';

import {useEffect, useRef, useState} from 'react';
import type {LayerGroup, Map as LeafletMap} from 'leaflet';
import {addBasemap} from '@/lib/maps/basemap';
import {pm25Band} from '@/lib/aqi';
import type {ScopingCity, ScopingRun, SensorStats} from '@/lib/scoping';

/* Open sensors on the portal's basemap. Marker SHAPE is the network (AirQo a
   circle, OpenAQ a diamond), colour the average PM2.5 for the period, size how
   often it was over the WHO limit. Cityzens run routes can be drawn under them. */

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c] ?? c);
}

export function ScopingMap({
  city,
  stats,
  runs,
  showRuns,
  selectedId,
  onSelect,
}: {
  city: ScopingCity;
  stats: SensorStats[];
  runs: ScopingRun[];
  showRuns: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const framedFor = useRef<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const node = el.current;
    if (!node) return;
    void (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      leafletRef.current = L;
      const map = L.map(node, {zoomControl: true, scrollWheelZoom: true, preferCanvas: false});
      addBasemap(L, map);
      map.setView([city.lat, city.lon], city.zoom);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      requestAnimationFrame(() => {
        if (mapRef.current === map) map.invalidateSize();
      });
      setReady(true);
    })();
    const observer = new ResizeObserver(() => mapRef.current?.invalidateSize());
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // The map is created once; city changes re-frame it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();

    if (showRuns) {
      for (const run of runs) {
        if (run.path.length < 2) continue;
        L.polyline(run.path, {color: '#011343', weight: 3, opacity: 0.7, dashArray: '2 7', lineCap: 'round'})
          .bindTooltip(escapeHtml(run.name ?? 'Cityzens run'), {sticky: true})
          .addTo(layer);
      }
    }

    // Draw the selected marker last so it sits on top.
    const ordered = [...stats].sort((a, b) => Number(a.sensor.id === selectedId) - Number(b.sensor.id === selectedId));
    for (const s of ordered) {
      const band = s.avg == null ? null : pm25Band(s.avg);
      const color = band?.color ?? '#aab6c6';
      const ink = s.avg != null && s.avg > 12 && s.avg <= 55.4 ? '#011343' : '#ffffff';
      const size = 24 + Math.round(s.overShare * 20);
      const diamond = s.sensor.network === 'openaq';
      const selected = s.sensor.id === selectedId;
      const ring = selected ? '0 0 0 3px #fff, 0 0 0 5px #011343' : '0 0 0 2px #fff, 0 1px 4px rgba(1,19,67,.35)';
      const html =
        `<div style="width:${size}px;height:${size}px;background:${color};box-shadow:${ring};` +
        `border-radius:${diamond ? '4px' : '999px'};transform:${diamond ? 'rotate(45deg) scale(.86)' : 'none'};` +
        `display:flex;align-items:center;justify-content:center;">` +
        `<span style="font:700 10px Inter,sans-serif;color:${ink};transform:${diamond ? 'rotate(-45deg)' : 'none'}">` +
        `${s.avg == null ? '–' : Math.round(s.avg)}</span></div>`;
      L.marker([s.sensor.lat, s.sensor.lon], {
        icon: L.divIcon({html, className: 'scoping-marker', iconSize: [size, size], iconAnchor: [size / 2, size / 2]}),
        keyboard: true,
        title: `${s.sensor.name} (${s.sensor.network === 'openaq' ? 'OpenAQ' : 'AirQo'})`,
        zIndexOffset: selected ? 1000 : 0,
      })
        .on('click', () => onSelect(s.sensor.id))
        .addTo(layer);
    }

    if (framedFor.current !== city.key) {
      framedFor.current = city.key;
      const points = stats.map((s) => [s.sensor.lat, s.sensor.lon] as [number, number]);
      requestAnimationFrame(() => {
        if (!mapRef.current) return;
        map.invalidateSize();
        if (points.length >= 2) map.fitBounds(L.latLngBounds(points), {padding: [40, 40], maxZoom: 13});
        else map.setView([city.lat, city.lon], city.zoom);
      });
    }
  }, [ready, stats, runs, showRuns, selectedId, onSelect, city]);

  return <div ref={el} className="absolute inset-0 bg-[#e8edf4]" />;
}
