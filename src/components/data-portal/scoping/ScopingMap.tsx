'use client';

import {useEffect, useRef, useState} from 'react';
import type {DivIcon, LayerGroup, Map as LeafletMap, Marker} from 'leaflet';
import {addBasemap} from '@/lib/maps/basemap';
import {pm25Band} from '@/lib/aqi';
import {observationIconSvg} from '@/lib/observation-icons';
import {featureLabel, type ObservationMatch, type ScopingCity, type ScopingRun, type SensorStats} from '@/lib/scoping';

/* Open sensors on the portal's basemap. Marker SHAPE is the network (AirQo a
   circle, OpenAQ a diamond), colour the average PM2.5 for the period, size how
   often it was over the WHO limit. Cityzens run routes can be drawn under them,
   and Cityzens app observations (the features ticked in the sidebar) as the
   same icons the runs view uses, under the sensors. Clicking an observation
   opens it in the side panel. */

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c] ?? c);
}

const OBSERVATION_ICON_PX = 18;
const SELECTED_OBSERVATION_PX = 30;

function observationIcon(L: typeof import('leaflet'), match: ObservationMatch, selected: boolean): DivIcon {
  // Negative wins when both groups matched, as in the runs view; the icon is
  // the first ticked feature of that group.
  const kind = match.negative.length ? 'negative' : 'positive';
  const tags = kind === 'negative' ? match.negative : match.positive;
  if (!selected) {
    const half = OBSERVATION_ICON_PX / 2;
    return L.divIcon({
      html: `<div style="line-height:0;filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)">${observationIconSvg(kind, tags, OBSERVATION_ICON_PX)}</div>`,
      className: 'scoping-observation',
      iconSize: [OBSERVATION_ICON_PX, OBSERVATION_ICON_PX],
      iconAnchor: [half, half],
    });
  }
  const size = SELECTED_OBSERVATION_PX;
  return L.divIcon({
    html:
      `<div style="width:${size}px;height:${size}px;border-radius:999px;background:#fff;` +
      `box-shadow:0 0 0 2.5px #011343,0 2px 6px rgba(1,19,67,.35);display:flex;align-items:center;justify-content:center">` +
      `${observationIconSvg(kind, tags, 20)}</div>`,
    className: 'scoping-observation',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function observationTitle(match: ObservationMatch) {
  return [...match.negative, ...match.positive].map(featureLabel).join(', ');
}

export function ScopingMap({
  city,
  stats,
  runs,
  showRuns,
  observations,
  selectedId,
  onSelect,
  selectedObservationId,
  onSelectObservation,
}: {
  city: ScopingCity;
  stats: SensorStats[];
  runs: ScopingRun[];
  showRuns: boolean;
  observations: ObservationMatch[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  selectedObservationId: number | null;
  onSelectObservation: (id: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  // Separate from the sensors' layer: picking a sensor must not rebuild what
  // can be a thousand observation markers. Picking an observation only swaps
  // the icons of the old and new pick.
  const observationLayerRef = useRef<LayerGroup | null>(null);
  const observationMarkers = useRef(new Map<number, {marker: Marker; match: ObservationMatch}>());
  const highlighted = useRef<number | null>(null);
  const onSelectObservationRef = useRef(onSelectObservation);
  onSelectObservationRef.current = onSelectObservation;
  const selectedObservationRef = useRef(selectedObservationId);
  selectedObservationRef.current = selectedObservationId;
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
      observationLayerRef.current = L.layerGroup().addTo(map);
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
      observationLayerRef.current = null;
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

  useEffect(() => {
    const L = leafletRef.current;
    const layer = observationLayerRef.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    observationMarkers.current.clear();
    const selected = selectedObservationRef.current;
    for (const match of observations) {
      const id = match.observation.id;
      const on = id === selected;
      const marker = L.marker([match.observation.lat, match.observation.lon], {
        icon: observationIcon(L, match, on),
        keyboard: false,
        title: observationTitle(match),
        // Under the sensors, except the one open in the panel.
        zIndexOffset: on ? 2000 : -1000,
      })
        .on('click', () => onSelectObservationRef.current(id))
        .addTo(layer);
      observationMarkers.current.set(id, {marker, match});
    }
    highlighted.current = selected;
  }, [ready, observations]);

  useEffect(() => {
    const L = leafletRef.current;
    if (!ready || !L || highlighted.current === selectedObservationId) return;
    const previous = highlighted.current == null ? undefined : observationMarkers.current.get(highlighted.current);
    if (previous) previous.marker.setIcon(observationIcon(L, previous.match, false)).setZIndexOffset(-1000);
    const next = selectedObservationId == null ? undefined : observationMarkers.current.get(selectedObservationId);
    if (next) next.marker.setIcon(observationIcon(L, next.match, true)).setZIndexOffset(2000);
    highlighted.current = selectedObservationId;
  }, [ready, selectedObservationId]);

  return <div ref={el} className="absolute inset-0 bg-[#e8edf4]" />;
}
