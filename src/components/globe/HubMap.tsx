'use client';

import {useEffect, useRef} from 'react';
import L from 'leaflet';
import type {Map as LeafletMap, Marker} from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {useRouter} from '@/i18n/navigation';
import {hubSlug} from '@/data/hubs';
import type {Hub} from '@/data/types';
import {addBasemap} from '@/lib/maps/basemap';

/** Used only when no live hub has coordinates to frame. */
const FALLBACK_VIEW: {center: [number, number]; zoom: number} = {
  center: [6, 28],
  zoom: 2,
};
/** Keeps a single-hub network from framing one city at street level. */
const MAX_FIT_ZOOM = 5;
const FIT_PADDING: [number, number] = [64, 64];
const PIN_SIZE = 28;

const LABEL_POSITIONS: Partial<Record<string, 'left' | 'right'>> = {
  'cape-town': 'left',
  accra: 'left',
  abuja: 'right',
  freetown: 'left',
  dakar: 'left',
  bangkok: 'left',
  kampala: 'right',
  'addis-ababa': 'right',
};

function createHubMarker(
  hub: Hub,
  onSelect: (hub: Hub) => void,
) {
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className =
    'flex h-7 w-7 cursor-pointer items-center justify-center border-0 bg-transparent p-0';
  marker.setAttribute('aria-label', `${hub.name}, ${hub.country}`);

  const label = document.createElement('div');
  const labelPosition = LABEL_POSITIONS[hub.id];
  label.className = [
    'pointer-events-none absolute z-10 whitespace-nowrap rounded-full border border-white/30 bg-cyan-700/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur-sm',
    labelPosition === 'left'
      ? 'right-[calc(100%+0.65rem)] top-1/2 -translate-y-1/2'
      : labelPosition === 'right'
        ? 'left-[calc(100%+0.65rem)] top-1/2 -translate-y-1/2'
        : 'bottom-[calc(100%+0.5rem)] left-1/2 -translate-x-1/2',
  ].join(' ');
  label.textContent = hub.name;

  const pin = document.createElement('div');
  pin.className = [
    'relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-[0_0_0_6px_rgba(243,114,46,0.16),0_6px_18px_rgba(0,0,0,0.45)]',
    hub.major ? 'bg-orange' : 'bg-cyan',
  ].join(' ');

  const centre = document.createElement('span');
  centre.className = 'h-2 w-2 rounded-full bg-white';
  pin.appendChild(centre);

  const point = document.createElement('span');
  point.className = [
    'absolute -bottom-1.5 h-3 w-3 rotate-45 border-b-2 border-r-2 border-white',
    hub.major ? 'bg-orange' : 'bg-cyan',
  ].join(' ');
  pin.appendChild(point);
  pin.appendChild(label);

  marker.append(pin);
  marker.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onSelect(hub);
  });
  return marker;
}

export function HubMap({hubs}: {hubs: Hub[]}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const router = useRouter();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // An overview, not a tool: the pins are the only thing to interact with,
    // so every pan/zoom gesture is off and the view is framed to the network.
    const map = L.map(container, {
      center: FALLBACK_VIEW.center,
      zoom: FALLBACK_VIEW.zoom,
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      touchZoom: false,
      boxZoom: false,
      keyboard: false,
    });
    mapRef.current = map;
    // noWrap: one copy of the world, so a hub never appears twice.
    addBasemap(L, map, {noWrap: true});

    const live = hubs.filter((hub) => hub.status === 'live');
    const onSelect = (hub: Hub) => {
      router.push(`/hubs/${hubSlug(hub.id)}`);
    };

    const markers: Marker[] = live.map((hub) =>
      L.marker([hub.lat, hub.lng], {
        icon: L.divIcon({
          // Overriding className drops Leaflet's default white `leaflet-div-icon` box.
          className: 'cz-hub-pin',
          html: createHubMarker(hub, onSelect),
          iconSize: [PIN_SIZE, PIN_SIZE],
          iconAnchor: [PIN_SIZE / 2, PIN_SIZE],
        }),
        keyboard: false,
      }).addTo(map),
    );

    const bounds = L.latLngBounds(live.map((hub) => [hub.lat, hub.lng]));
    // Leaflet measures the container on creation, which in Next.js happens
    // before the section has settled its height — reframe once it has, and
    // again whenever it changes.
    const frame = () => {
      map.invalidateSize();
      if (bounds.isValid()) {
        map.fitBounds(bounds, {padding: FIT_PADDING, maxZoom: MAX_FIT_ZOOM});
      }
    };
    const raf = requestAnimationFrame(frame);
    const observer = new ResizeObserver(frame);
    observer.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      markers.forEach((marker) => marker.remove());
      map.remove();
      mapRef.current = null;
    };
  }, [hubs, router]);

  return (
    <div className="relative h-[72vh] min-h-[520px] w-full overflow-hidden bg-[#e5e5e3]">
      {/* OpenStreetMap's standard tiles carry more colour and labelling than
          this section's palette; desaturating the tile pane keeps the orange
          and cyan hub pins dominant. */}
      <style>{`
        .cz-hub-map .leaflet-container { background: #e5e5e3; }
        .cz-hub-map .leaflet-tile-pane { filter: saturate(.3) brightness(1.06); }
      `}</style>
      <div ref={containerRef} className="cz-hub-map absolute inset-0" />
      <p className="sr-only">
        {hubs
          .filter((hub) => hub.status === 'live')
          .map((hub) => `${hub.name}, ${hub.country}`)
          .join('; ')}
      </p>
    </div>
  );
}
