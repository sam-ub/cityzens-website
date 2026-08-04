'use client';

import {useEffect, useRef} from 'react';
import * as maplibregl from 'maplibre-gl';
import type {Map as MapLibreMap, Marker} from 'maplibre-gl';
import {useRouter} from '@/i18n/navigation';
import {hubSlug} from '@/data/hubs';
import type {Hub} from '@/data/types';

const MAP_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'carto-light': {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution:
        '&copy; OpenStreetMap contributors &copy; CARTO',
    },
  },
  layers: [
    {
      id: 'map-background',
      type: 'background',
      paint: {
        'background-color': '#e5e5e3',
      },
    },
    {
      id: 'carto-light',
      type: 'raster',
      source: 'carto-light',
      paint: {
        'raster-opacity': 0.78,
        'raster-saturation': -1,
        'raster-contrast': 0.08,
        'raster-brightness-min': 0.3,
        'raster-brightness-max': 0.96,
      },
    },
  ],
};

const LABEL_POSITIONS: Partial<Record<string, 'left' | 'right'>> = {
  'cape-town': 'left',
  accra: 'left',
  abuja: 'right',
  freetown: 'left',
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
    'pointer-events-none absolute z-10 whitespace-nowrap rounded-full border border-white/20 bg-navy/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur-sm',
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
  const mapRef = useRef<MapLibreMap | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: [28, 6],
      zoom: 1.55,
      pitch: 55,
      bearing: -6,
      minZoom: 0.75,
      maxZoom: 6,
      renderWorldCopies: false,
      attributionControl: false,
      interactive: false,
    });
    mapRef.current = map;

    map.addControl(new maplibregl.AttributionControl({compact: true}));

    const onSelect = (hub: Hub) => {
      router.push(`/hubs/${hubSlug(hub.id)}`);
    };

    const markers: Marker[] = hubs
      .filter((hub) => hub.status === 'live')
      .map((hub) =>
        new maplibregl.Marker({
          element: createHubMarker(hub, onSelect),
          anchor: 'bottom',
        })
          .setLngLat([hub.lng, hub.lat])
          .addTo(map),
      );

    return () => {
      markers.forEach((marker) => marker.remove());
      map.remove();
      mapRef.current = null;
    };
  }, [hubs, router]);

  return (
    <div className="relative h-[72vh] min-h-[520px] w-full overflow-hidden bg-[#e5e5e3]">
      <div ref={containerRef} className="absolute inset-0" />
      <p className="sr-only">
        {hubs
          .filter((hub) => hub.status === 'live')
          .map((hub) => `${hub.name}, ${hub.country}`)
          .join('; ')}
      </p>
    </div>
  );
}
