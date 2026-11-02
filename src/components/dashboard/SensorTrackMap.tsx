'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import type {Map as LeafletMap} from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {addBasemap} from '@/lib/maps/basemap';
import {cn} from '@/lib/utils';

/** A reading to map: time (wall clock, parsed as UTC), position and PM2.5. */
export type TrackPoint = {t: number; lat: number | null; lon: number | null; pm: number};

type Props = {
  points: TrackPoint[];
  label: string;
  emptyLabel: string;
  /** Height class, `h-64` by default. */
  className?: string;
};

/** The report's per-sensor PM2.5 colours (same as the original report). */
export function bandColour(pm: number): string {
  if (pm <= 12) return '#21baca';
  if (pm <= 35.4) return '#f4b120';
  if (pm <= 55.4) return '#f47b20';
  if (pm <= 150.4) return '#e8593c';
  return '#8b1a3a';
}

export const TRACK_LEGEND = [
  {color: '#21baca', label: '≤12'},
  {color: '#f4b120', label: '≤35'},
  {color: '#f47b20', label: '≤55'},
  {color: '#e8593c', label: '≤150'},
  {color: '#8b1a3a', label: '>150'},
];

/**
 * Strict Mode remounts before the previous async init has returned its
 * cleanup, and Leaflet leaves `_leaflet_id` behind on the node — clear it so
 * a fresh map can bind to the same container instead of throwing.
 */
function resetMapContainer(element: HTMLElement) {
  const node = element as HTMLElement & {_leaflet_id?: number};
  if (node._leaflet_id != null) {
    delete node._leaflet_id;
    node.replaceChildren();
  }
}

const clock = (t: number) => (Number.isFinite(t) ? new Date(t).toISOString().slice(11, 16) : '');

/** One sensor's track: a faint line with every reading as a dot coloured by PM2.5. */
export default function SensorTrackMap({points, label, emptyLabel, className}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const [failed, setFailed] = useState(false);

  // Memoised: this is the effect's dependency, so a fresh array every render
  // would tear the map down and rebuild it on each parent update.
  const located = useMemo(
    () => points.filter((p): p is TrackPoint & {lat: number; lon: number} => p.lat != null && p.lon != null),
    [points],
  );

  useEffect(() => {
    if (!located.length) return;
    let disposed = false;
    let observer: ResizeObserver | null = null;

    void (async () => {
      try {
        const L = (await import('leaflet')).default;
        const container = containerRef.current;
        if (disposed || !container) return;

        mapRef.current?.remove();
        resetMapContainer(container);

        const track = located.map((p) => [p.lat, p.lon] as [number, number]);
        // Canvas: a sensor can have thousands of readings.
        const map = L.map(container, {scrollWheelZoom: false, zoomControl: true, preferCanvas: true});
        addBasemap(L, map);
        L.polyline(track, {color: '#011343', weight: 3, opacity: 0.35}).addTo(map);
        located.forEach((p, index) => {
          const colour = bandColour(p.pm);
          L.circleMarker(track[index], {radius: 5, weight: 1.5, color: colour, fillColor: colour, fillOpacity: 0.95})
            .bindTooltip(`${p.pm} µg/m³ · ${clock(p.t)}`, {direction: 'top'})
            .addTo(map);
        });

        // Trim stray GPS fixes so one bad point can't zoom the map out.
        const lats = track.map((p) => p[0]).sort((a, b) => a - b);
        const lons = track.map((p) => p[1]).sort((a, b) => a - b);
        const at = (list: number[], q: number) => list[Math.min(list.length - 1, Math.floor(q * (list.length - 1)))];
        map.fitBounds(
          [
            [at(lats, 0.005), at(lons, 0.005)],
            [at(lats, 0.995), at(lons, 0.995)],
          ],
          {padding: [24, 24], maxZoom: 17},
        );
        mapRef.current = map;

        // Leaflet needs a tick after layout to size correctly in Next.js, and
        // the report canvas reflows as sections above it render.
        requestAnimationFrame(() => {
          if (!disposed) map.invalidateSize();
        });
        observer = new ResizeObserver(() => {
          if (!disposed) map.invalidateSize();
        });
        observer.observe(container);
      } catch {
        if (!disposed) setFailed(true);
      }
    })();

    return () => {
      disposed = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [located]);

  if (!located.length || failed) {
    return (
      <div className={cn('flex items-center justify-center bg-navy/[0.03] p-6 text-center text-sm text-navy/40', className ?? 'h-64 rounded-2xl')}>
        {emptyLabel}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={label}
      className={cn('overflow-hidden bg-navy/5', className ?? 'h-64 rounded-2xl border border-navy/10')}
    />
  );
}
