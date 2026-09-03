'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import type {Map as LeafletMap} from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {SensorReadingPoint} from '@/lib/api';

type Props = {
  readings: SensorReadingPoint[];
  label: string;
  emptyLabel: string;
};

/** Same PM2.5 bands the data portal colours its readings by. */
function bandColour(pm: number): string {
  if (pm <= 12) return '#21baca';
  if (pm <= 35.4) return '#f4b120';
  if (pm <= 55.4) return '#f47b20';
  if (pm <= 150.4) return '#e8593c';
  return '#8b1a3a';
}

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

export default function SensorTrackMap({readings, label, emptyLabel}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const [failed, setFailed] = useState(false);

  // Memoised: this is the effect's dependency, so a fresh array every render
  // would tear the map down and rebuild it on each parent update.
  const points = useMemo(
    () => readings.filter((reading) => reading.latitude != null && reading.longitude != null),
    [readings],
  );

  useEffect(() => {
    if (!points.length) return;
    let disposed = false;
    let observer: ResizeObserver | null = null;

    void (async () => {
      try {
        const L = (await import('leaflet')).default;
        const container = containerRef.current;
        if (disposed || !container) return;

        mapRef.current?.remove();
        resetMapContainer(container);

        const track = points.map(
          (reading) => [reading.latitude as number, reading.longitude as number] as [number, number],
        );
        const map = L.map(container, {
          scrollWheelZoom: false,
          zoomControl: true,
          attributionControl: false,
        });
        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
          maxZoom: 20,
        }).addTo(map);
        L.polyline(track, {color: '#011343', weight: 3, opacity: 0.35}).addTo(map);

        points.forEach((reading, index) => {
          const colour = bandColour(reading.pm2_5);
          L.circleMarker(track[index], {
            radius: 5,
            weight: 1.5,
            color: colour,
            fillColor: colour,
            fillOpacity: 0.95,
          })
            .bindTooltip(
              `${reading.pm2_5} µg/m³ · ${new Date(reading.time).toLocaleTimeString(undefined, {
                hour: '2-digit',
                minute: '2-digit',
              })}`,
              {direction: 'top'},
            )
            .addTo(map);
        });

        map.fitBounds(track, {padding: [24, 24]});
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
  }, [points]);

  if (!points.length || failed) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl bg-navy/[0.03] p-6 text-center text-sm text-navy/40">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={label}
      className="h-64 overflow-hidden rounded-2xl border border-navy/10 bg-navy/5"
    />
  );
}
