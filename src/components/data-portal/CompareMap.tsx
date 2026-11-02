'use client';

import {useEffect, useRef, useState, type ReactNode} from 'react';
import type {LayerGroup, Map as LeafletMap} from 'leaflet';
import {addBasemap} from '@/lib/maps/basemap';
import {observationIconSvg} from '@/lib/observation-icons';
import type {ObservationPoint} from '@/lib/runs/compare-data';

export type ColoredPoint = {lat: number; lon: number; color: string};

/** A hotspot section to draw over the route, and its numbered pin. */
export type MapHotspot = {
  rank: number;
  line: Array<[number, number]>;
  pin: [number, number];
  color: string;
  confirmed: boolean;
  /** Also high on another run in the comparison. */
  repeat: boolean;
  /** Only the worst few get a numbered pin; the rest are drawn without. */
  numbered: boolean;
  tooltip: string;
};

const OBS_LABEL: Record<ObservationPoint['kind'], string> = {
  positive: 'Positive',
  negative: 'Negative',
  neutral: 'Untagged',
};
/** Consecutive points further apart than this (metres) are not joined. */
const GAP_METRES = 150;

function metres(a: ColoredPoint, b: ColoredPoint): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * One run's map in the compare view: the chosen sensor's route coloured by
 * the active metric, start / finish labels and the run's observations.
 * The view is framed on `frame` (every sensor of the run) once, so switching
 * sensor or metric never moves the map.
 */
const NO_HOTSPOTS: MapHotspot[] = [];

export function CompareMap({
  route,
  frame,
  observations,
  hotspots = NO_HOTSPOTS,
  label,
  className,
  children,
}: {
  route: ColoredPoint[];
  frame: Array<[number, number]>;
  observations: ObservationPoint[];
  /** Drawn over the route when the hotspot view is on. */
  hotspots?: MapHotspot[];
  label: string;
  /** Replaces the default height (`h-[260px]`), e.g. for a taller report map. */
  className?: string;
  /** Overlays drawn on top of the map (sensor name, notes). */
  children?: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const framedRef = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const node = el.current;
    if (!node) return;
    void (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      leafletRef.current = L;
      const map = L.map(node, {zoomControl: false, scrollWheelZoom: false, preferCanvas: true});
      L.control.zoom({position: 'topright'}).addTo(map);
      addBasemap(L, map);
      map.setView([2, 18], 3);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      // The column can unmount before the next frame (e.g. opening a hotspot's run).
      requestAnimationFrame(() => {
        if (mapRef.current === map) map.invalidateSize();
      });
      setReady(true);
    })();
    const onResize = () => mapRef.current?.invalidateSize();
    window.addEventListener('resize', onResize);
    const observer = new ResizeObserver(onResize);
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      framedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();

    if (!framedRef.current && frame.length) {
      framedRef.current = true;
      // Trim stray GPS fixes so one bad point can't zoom the map out to a country.
      const lats = frame.map((p) => p[0]).sort((a, b) => a - b);
      const lons = frame.map((p) => p[1]).sort((a, b) => a - b);
      const at = (list: number[], q: number) => list[Math.min(list.length - 1, Math.floor(q * (list.length - 1)))];
      const bounds = L.latLngBounds([at(lats, 0.01), at(lons, 0.01)], [at(lats, 0.99), at(lons, 0.99)]);
      // Measure first: fitting before the column has its final width zooms in too far.
      requestAnimationFrame(() => {
        if (!mapRef.current) return;
        map.invalidateSize();
        map.fitBounds(bounds, {padding: [30, 30], maxZoom: 16});
      });
    }

    // White halo under the whole route, then coloured runs of equal colour.
    const halo: Array<Array<[number, number]>> = [];
    let current: Array<[number, number]> = [];
    for (let i = 0; i < route.length; i++) {
      if (i && metres(route[i - 1], route[i]) > GAP_METRES) {
        if (current.length > 1) halo.push(current);
        current = [];
      }
      current.push([route[i].lat, route[i].lon]);
    }
    if (current.length > 1) halo.push(current);
    for (const line of halo) L.polyline(line, {color: '#ffffff', weight: 9, opacity: 0.9, interactive: false}).addTo(layer);

    let run: Array<[number, number]> = [];
    let color = '';
    const flush = () => {
      if (run.length > 1) L.polyline(run, {color, weight: 5, opacity: 1, interactive: false, lineCap: 'round'}).addTo(layer);
    };
    for (let i = 0; i < route.length; i++) {
      const p = route[i];
      const gap = i > 0 && metres(route[i - 1], p) > GAP_METRES;
      if (gap || p.color !== color) {
        flush();
        run = gap || i === 0 ? [] : [run[run.length - 1]];
        color = p.color;
      }
      run.push([p.lat, p.lon]);
    }
    flush();

    const tag = (text: string, background: string) =>
      L.divIcon({
        className: 'cmp-tag',
        html: `<span style="background:${background}">${text}</span>`,
        iconSize: [0, 0],
      });
    if (route.length) {
      const first = route[0];
      const last = route[route.length - 1];
      L.marker([first.lat, first.lon], {icon: tag('START', '#2ea35b'), interactive: false}).addTo(layer);
      if (metres(first, last) > 60) {
        L.marker([last.lat, last.lon], {icon: tag('FINISH', '#011343'), interactive: false}).addTo(layer);
      }
    }

    // Hotspots over the route: white halo, band colour, dashed when one sensor only.
    for (const h of [...hotspots].reverse()) {
      if (h.line.length < 2) continue;
      L.polyline(h.line, {color: '#ffffff', weight: 12, opacity: 1, interactive: false, lineCap: 'round'}).addTo(layer);
      L.polyline(h.line, {
        color: h.color,
        weight: 7,
        opacity: 1,
        interactive: false,
        lineCap: h.confirmed ? 'round' : 'butt',
        dashArray: h.confirmed ? undefined : '9 8',
      }).addTo(layer);
    }

    // Every observation keeps its own category icon; nothing is grouped.
    for (const o of observations) {
      L.marker([o.lat, o.lon], {
        icon: L.divIcon({
          className: 'cmp-obs',
          html: observationIconSvg(o.kind, o.tags, 16),
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      })
        .bindTooltip([OBS_LABEL[o.kind], ...o.tags].join(' · '), {direction: 'top', offset: [0, -10]})
        .addTo(layer);
    }
    for (const h of hotspots) {
      if (!h.numbered) continue;
      L.marker(h.pin, {
        icon: L.divIcon({
          className: 'cmp-hs-pin',
          html: `<span>${h.rank}</span>${h.repeat ? '<i aria-hidden="true">↻</i>' : ''}`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
        title: `Hotspot ${h.rank}`,
        zIndexOffset: 800 - h.rank,
      })
        .bindTooltip(h.tooltip, {direction: 'top', offset: [0, -10]})
        .addTo(layer);
    }
  }, [ready, route, frame, observations, hotspots]);

  return (
    <div className={`compare-map relative overflow-hidden bg-[#f1f2f4] ${className ?? 'h-[260px]'}`}>
      <div ref={el} className="absolute inset-0" aria-label={label} />
      {children}
    </div>
  );
}
