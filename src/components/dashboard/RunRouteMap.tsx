'use client';

import {useEffect, useRef, useState} from 'react';
import type {LayerGroup, Map as LeafletMap} from 'leaflet';
import {Hand} from 'lucide-react';
import {cn} from '@/lib/utils';
import 'leaflet/dist/leaflet.css';

type Props = {
  /** Route points as GeoJSON [lng, lat] pairs, in running order. */
  coordinates: Array<[number, number]>;
  onChange: (coordinates: Array<[number, number]>) => void;
  /** Leaflet [lat, lng] of the selected hub's city, if it has one. */
  center?: [number, number] | null;
  readOnly?: boolean;
};

const WORLD_VIEW: [number, number] = [4, 18];
/**
 * A hand-drawn route is a handful of points, so numbering each one helps. An
 * imported route is a routing engine's full geometry — hundreds of points —
 * where per-point badges bury the line they are meant to annotate.
 */
const DENSE_ROUTE_POINTS = 25;

/**
 * React Strict Mode remounts before the previous async init has returned its
 * cleanup, and Leaflet leaves `_leaflet_id` on the DOM node — clear it so a
 * fresh map can bind to the same container instead of throwing.
 */
function resetMapContainer(element: HTMLElement) {
  const node = element as HTMLElement & {_leaflet_id?: number};
  if (node._leaflet_id != null) {
    delete node._leaflet_id;
    node.replaceChildren();
  }
}

export default function RunRouteMap({coordinates, onChange, center, readOnly = false}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const routeLayerRef = useRef<LayerGroup | null>(null);
  const onChangeRef = useRef(onChange);
  const coordinatesRef = useRef(coordinates);
  // Point count at the previous draw, used to tell a route that arrived all at
  // once (loaded for editing, or imported) from one being clicked out by hand.
  const previousCountRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  // Pan mode lets you move the map without every click dropping a point.
  const [panMode, setPanMode] = useState(false);
  const panModeRef = useRef(panMode);

  onChangeRef.current = onChange;
  coordinatesRef.current = coordinates;
  panModeRef.current = panMode;

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | null = null;

    async function start() {
      try {
        const L = (await import('leaflet')).default;
        const container = containerRef.current;
        if (disposed || !container) return;

        mapRef.current?.remove();
        resetMapContainer(container);

        const map = L.map(container, {
          center: WORLD_VIEW,
          zoom: 3,
          scrollWheelZoom: true,
          zoomControl: true,
        });
        // Standard OpenStreetMap raster tiles — no account or API key.
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19,
        }).addTo(map);
        map.getContainer().style.cursor = readOnly ? 'grab' : 'crosshair';
        if (!readOnly) {
          map.on('click', (event) => {
            if (panModeRef.current) return;
            onChangeRef.current([...coordinatesRef.current, [event.latlng.lng, event.latlng.lat]]);
          });
        }

        routeLayerRef.current = L.layerGroup().addTo(map);
        leafletRef.current = L;
        mapRef.current = map;

        // Leaflet needs a tick after layout to size correctly in Next.js, and
        // the form panel around it keeps resizing as fields are filled in.
        requestAnimationFrame(() => {
          if (!disposed) map.invalidateSize();
        });
        observer = new ResizeObserver(() => {
          if (!disposed) map.invalidateSize();
        });
        observer.observe(container);

        setReady(true);
      } catch (startError) {
        if (!disposed) {
          setError(startError instanceof Error ? startError.message : 'The map could not load.');
        }
      }
    }

    void start();

    return () => {
      disposed = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      leafletRef.current = null;
      setReady(false);
    };
  }, [readOnly]);

  useEffect(() => {
    const L = leafletRef.current;
    const layer = routeLayerRef.current;
    if (!L || !layer) return;

    layer.clearLayers();
    const points = coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);

    if (points.length > 1) {
      L.polyline(points, {color: '#e8593c', weight: 5, opacity: 0.9}).addTo(layer);
    }

    const endpointsOnly = readOnly && points.length > DENSE_ROUTE_POINTS;

    points.forEach((point, index) => {
      const isStart = index === 0;
      const isEnd = index === points.length - 1 && points.length > 1;
      if (endpointsOnly && !isStart && !isEnd) return;
      const label = isStart ? 'Start' : isEnd ? 'End' : String(index + 1);
      const background = isStart ? '#1f8a5b' : isEnd ? '#e8593c' : '#011343';
      const width = isStart || isEnd ? 42 : 24;
      const marker = L.marker(point, {
        draggable: !readOnly,
        title: readOnly ? label : `${label} — drag to adjust`,
        icon: L.divIcon({
          className: '',
          html: `<span style="display:flex;align-items:center;justify-content:center;width:${width}px;height:24px;border-radius:999px;border:2px solid #fff;background:${background};color:#fff;font:700 10px/1 Inter,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.35)">${label}</span>`,
          iconSize: [width, 24],
          iconAnchor: [width / 2, 12],
        }),
      }).addTo(layer);

      if (!readOnly) {
        marker.on('dragend', () => {
          const {lat, lng} = marker.getLatLng();
          onChangeRef.current(
            coordinatesRef.current.map((value, valueIndex) =>
              valueIndex === index ? ([lng, lat] as [number, number]) : value,
            ),
          );
        });
      }
    });

    const previousCount = previousCountRef.current;
    previousCountRef.current = points.length;

    // Frame the whole route, but only when it appears in one go. Fitting on
    // every change would yank the view after each click while drawing.
    const appearedAtOnce = previousCount === 0 && points.length > 1;
    if (points.length > 1 && (readOnly || appearedAtOnce)) {
      mapRef.current?.fitBounds(points, {padding: [32, 32]});
    }
  }, [coordinates, readOnly, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || readOnly) return;
    map.getContainer().style.cursor = panMode ? 'grab' : 'crosshair';
  }, [panMode, readOnly, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !center) return;
    // Only recentre while the route is empty, so drawing is never yanked away.
    if (coordinatesRef.current.length) return;
    map.flyTo(center, 13, {duration: 0.8});
  }, [center, ready]);

  return (
    <div>
      <div className="relative">
        <div
          ref={containerRef}
          className="h-96 overflow-hidden rounded-xl border border-navy/10 bg-navy/5"
          aria-label={readOnly ? 'Run route map.' : 'Route map. Click to add route points.'}
        />
        {!readOnly && ready ? (
          // Sits directly under Leaflet's own +/- buttons, styled to match.
          <button
            type="button"
            onClick={() => setPanMode((current) => !current)}
            aria-pressed={panMode}
            title={panMode ? 'Pan mode on — click to draw points again' : 'Pan the map without adding points'}
            className={cn(
              'absolute left-[10px] top-[74px] z-[400] flex h-[30px] w-[30px] items-center justify-center rounded-[4px] border-2 border-black/20 bg-white bg-clip-padding text-navy shadow-sm transition-colors',
              panMode ? 'bg-orange text-white' : 'hover:bg-navy/5',
            )}
          >
            <Hand size={16} aria-hidden />
            <span className="sr-only">{panMode ? 'Switch to drawing points' : 'Switch to panning the map'}</span>
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-red-700">
          The map could not load: {error}
        </p>
      ) : (
        <p className="mt-2 text-xs text-navy/50">
          {readOnly
            ? 'The green marker is the start and the orange marker is the finish.'
            : panMode
              ? 'Pan mode: drag to move the map, and clicks will not add points. Press the hand button again to keep drawing.'
              : 'Click the map in running order to drop points — the first is the start, the last the finish. Drag any point to adjust it, or use the hand button to pan without adding points. At least two points are required.'}
        </p>
      )}
    </div>
  );
}
