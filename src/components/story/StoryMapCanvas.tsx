'use client';

import {useEffect, useRef, useState} from 'react';
import type {LayerGroup, Map as LeafletMap, Marker, Polyline} from 'leaflet';
import {addBasemap} from '@/lib/maps/basemap';
import {observationIconSvg} from '@/lib/observation-icons';
import {obsKey, routeColor, storyHotspots, type LatLon, type Story, type StoryMeasure, type StoryObservation} from '@/lib/runs/story';
import {cn} from '@/lib/utils';

/**
 * The one map behind the story's map slides. It never takes input: the
 * player tells it what to show (`mode`) and how much of the screen the
 * slide's own panels cover (`insets`), and it flies there.
 */

export type MapMode =
  /** The route drawn up to `upto` (index into story.route), with a dot at its tip. */
  | {kind: 'route'; upto: number; label: string | null; color: string | null; measure: StoryMeasure}
  /** The whole route, zoomed to one (air or heat) hotspot, with the photos logged there. */
  | {kind: 'hotspot'; rank: number; photos: StoryObservation[]; active: string | null; measure: StoryMeasure}
  | {kind: 'none'};

export type Insets = {top: number; right: number; bottom: number; left: number};

/** Consecutive route points further apart than this (m) are a GPS gap, not a stretch of route. */
const GAP_M = 150;

function metres(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const x = (bLon - aLon) * rad * Math.cos(((aLat + bLat) / 2) * rad);
  const y = (bLat - aLat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]!);

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type Trail = {
  layer: LayerGroup;
  halo: Polyline | null;
  run: Polyline | null;
  color: string | null;
  drawn: number;
  /** What the trail is coloured by; a change redraws it. */
  measure: StoryMeasure;
};

export function StoryMapCanvas({
  story,
  mode,
  insets,
  viewKey,
  visible,
}: {
  story: Story;
  mode: MapMode;
  insets: Insets;
  /** Changes when the map should fly somewhere new (a new slide, a resize). */
  viewKey: string;
  visible: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const trail = useRef<Trail | null>(null);
  const pinsLayer = useRef<LayerGroup | null>(null);
  const focusLayer = useRef<LayerGroup | null>(null);
  const dot = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false);

  // Map instance: no dragging or zooming, it is driven by the story.
  useEffect(() => {
    let cancelled = false;
    const node = el.current;
    if (!node) return;
    void (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      leafletRef.current = L;
      const map = L.map(node, {
        zoomControl: false,
        attributionControl: true,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        touchZoom: false,
        preferCanvas: true,
        zoomSnap: 0.25,
      });
      addBasemap(L, map);
      map.setView([2, 18], 3);
      mapRef.current = map;
      trail.current = {layer: L.layerGroup().addTo(map), halo: null, run: null, color: null, drawn: -1, measure: 'pm'};
      pinsLayer.current = L.layerGroup().addTo(map);
      focusLayer.current = L.layerGroup().addTo(map);
      dot.current = L.marker([0, 0], {
        icon: L.divIcon({className: 'sp-dot-icon', html: '<span class="sp-dot"><i></i><b></b></span>', iconSize: [0, 0]}),
        interactive: false,
        keyboard: false,
        zIndexOffset: 2000,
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
    };
  }, []);

  // The group photos pinned to the start and the finish.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = pinsLayer.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    const photoPin = (at: LatLon, src: string | null, text: string, modifier: string) =>
      L.marker(at, {
        icon: L.divIcon({
          className: `story-photo-pin ${modifier}`,
          html: `${src ? `<img src="${escapeHtml(src)}" alt="" />` : ''}<b>${text}</b>`,
          iconSize: [0, 0],
        }),
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
      }).addTo(layer);
    const loop = story.start != null && story.finish != null && metres(story.start[0], story.start[1], story.finish[0], story.finish[1]) < 60;
    if (story.start) photoPin(story.start, story.startPhoto?.src ?? null, loop ? 'Start & finish' : 'Start', 'story-photo-pin--start');
    if (story.finish && !loop) photoPin(story.finish, null, 'Finish', 'story-photo-pin--finish');
  }, [ready, story]);

  // Draw the route up to the tip, adding only the new stretch each tick.
  const upto = mode.kind === 'route' ? mode.upto : mode.kind === 'hotspot' ? story.route.length - 1 : null;
  const measure: StoryMeasure = mode.kind === 'none' ? 'pm' : mode.measure;
  useEffect(() => {
    const L = leafletRef.current;
    const tr = trail.current;
    if (!ready || !L || !tr || upto == null) return;
    const route = story.route;
    if (upto < tr.drawn || measure !== tr.measure) {
      tr.measure = measure;
      tr.layer.clearLayers();
      tr.halo = null;
      tr.run = null;
      tr.color = null;
      tr.drawn = -1;
    }
    for (let i = Math.max(0, tr.drawn + 1); i <= upto && i < route.length; i++) {
      const p = route[i];
      const at: LatLon = [p.lat, p.lon];
      const prev = i > 0 ? route[i - 1] : null;
      const gap = !prev || metres(prev.lat, prev.lon, p.lat, p.lon) > GAP_M;
      if (gap || !tr.halo) {
        tr.halo = L.polyline([at], {color: '#ffffff', weight: 12, opacity: 0.95, interactive: false, lineCap: 'round', lineJoin: 'round'}).addTo(tr.layer);
        tr.run = null;
      } else {
        tr.halo.addLatLng(at);
      }
      const color = routeColor(p, measure);
      if (!tr.run || color !== tr.color || gap) {
        const start: LatLon[] = !gap && prev ? [[prev.lat, prev.lon], at] : [at];
        tr.run = L.polyline(start, {color, weight: 6, opacity: 1, interactive: false, lineCap: 'round', lineJoin: 'round'}).addTo(tr.layer);
        tr.color = color;
      } else {
        tr.run.addLatLng(at);
      }
    }
    tr.drawn = Math.min(upto, route.length - 1);
  }, [ready, story, upto, measure]);

  // The dot at the tip, with the reading there.
  const tip = mode.kind === 'route' ? story.route[Math.min(mode.upto, story.route.length - 1)] : null;
  const label = mode.kind === 'route' ? mode.label : null;
  const tipColor = mode.kind === 'route' ? mode.color : null;
  useEffect(() => {
    const map = mapRef.current;
    const marker = dot.current;
    if (!ready || !map || !marker) return;
    if (!tip) {
      marker.remove();
      return;
    }
    marker.setLatLng([tip.lat, tip.lon]);
    if (!map.hasLayer(marker)) marker.addTo(map);
    const node = marker.getElement()?.querySelector<HTMLElement>('.sp-dot');
    if (node) {
      node.style.setProperty('--sp-dot', tipColor ?? '#F3722E');
      const b = node.querySelector('b');
      if (b) b.textContent = label ?? '';
      node.classList.toggle('has-label', Boolean(label));
    }
  }, [ready, tip, label, tipColor]);

  // A hotspot slide: its stretch glows, its photos are pinned, the one on show stands out.
  const hotspotRank = mode.kind === 'hotspot' ? mode.rank : null;
  const photos = mode.kind === 'hotspot' ? mode.photos : null;
  const activeKey = mode.kind === 'hotspot' ? mode.active : null;
  const obsMarkers = useRef(new Map<string, Marker>());
  useEffect(() => {
    const L = leafletRef.current;
    const layer = focusLayer.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    obsMarkers.current.clear();
    const h = storyHotspots(story, measure).find((item) => item.rank === hotspotRank);
    if (!h) return;
    if (h.line.length > 1) {
      L.polyline(h.line, {color: '#DC3B2A', weight: 34, opacity: 0.22, interactive: false, lineCap: 'round', lineJoin: 'round'}).addTo(layer);
    }
    L.marker(h.pin, {
      icon: L.divIcon({className: 'story-hs-pin is-active', html: `<span>${h.rank}</span>`, iconSize: [26, 26], iconAnchor: [13, 13]}),
      interactive: false,
      keyboard: false,
      zIndexOffset: 900,
    }).addTo(layer);
    for (const o of photos ?? []) {
      const marker = L.marker([o.lat, o.lon], {
        icon: L.divIcon({className: 'story-obs', html: observationIconSvg(o.kind, o.tags, 22), iconSize: [22, 22], iconAnchor: [11, 11]}),
        interactive: false,
        keyboard: false,
        zIndexOffset: 950,
      }).addTo(layer);
      obsMarkers.current.set(obsKey(o), marker);
    }
  }, [ready, story, hotspotRank, photos, measure]);

  useEffect(() => {
    for (const [key, marker] of obsMarkers.current) {
      marker.getElement()?.classList.toggle('is-active', key === activeKey);
      marker.setZIndexOffset(key === activeKey ? 1200 : 950);
    }
  }, [activeKey, hotspotRank, photos]);

  // Fly to what the slide is about, clear of the slide's own panels.
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const current = modeRef.current;
    if (!ready || !L || !map || current.kind === 'none') return;
    const pad = insetsRef.current;
    let points: LatLon[] = story.route.map((p): LatLon => [p.lat, p.lon]);
    let maxZoom = 18;
    if (current.kind === 'hotspot') {
      const h = storyHotspots(story, current.measure).find((item) => item.rank === current.rank);
      if (h) {
        points = [...h.line, ...current.photos.map((o): LatLon => [o.lat, o.lon])];
        maxZoom = 18;
      }
    }
    if (!points.length) return;
    // Trim stray GPS fixes so one bad point can't zoom the map out to a country.
    const lats = points.map((p) => p[0]).sort((a, b) => a - b);
    const lons = points.map((p) => p[1]).sort((a, b) => a - b);
    const q = points.length > 40 ? 0.01 : 0;
    const at = (list: number[], f: number) => list[Math.min(list.length - 1, Math.floor(f * (list.length - 1)))];
    const bounds = L.latLngBounds([at(lats, q), at(lons, q)], [at(lats, 1 - q), at(lons, 1 - q)]).pad(0.04);
    const animate = !prefersReducedMotion() && map.getZoom() > 5;
    requestAnimationFrame(() => {
      if (mapRef.current !== map) return;
      map.invalidateSize();
      map.flyToBounds(bounds, {
        paddingTopLeft: [pad.left + 32, pad.top + 32],
        paddingBottomRight: [pad.right + 32, pad.bottom + 32],
        maxZoom,
        animate,
        duration: 1.4,
      });
    });
  }, [ready, story, viewKey]);

  return (
    <div
      className={cn('sp-map absolute inset-0 bg-[#eef1f4]', visible ? 'is-visible' : '', mode.kind === 'hotspot' && 'is-hotspot')}
      aria-hidden={!visible}
    >
      <div ref={el} className="absolute inset-0" role="img" aria-label={`Map of ${story.run.name || 'the run'}: the route coloured by PM2.5`} />
    </div>
  );
}
