'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import type {LayerGroup, Map as LeafletMap, Marker} from 'leaflet';
import {addBasemap} from '@/lib/maps/basemap';
import {pm25Band, pm25Legend} from '@/lib/aqi';
import {cn} from '@/lib/utils';

/**
 * What the data portal shows before a run is opened: every run (or session)
 * for the current filter as a dot on a map, coloured by its average PM2.5,
 * and the same items along a date strip. Clicking a dot ticks it in the
 * filter panel, so the map is a second way to pick what to open or compare.
 */

export type OverviewItem = {
  id: number;
  name: string;
  /** ISO `YYYY-MM-DD`. */
  date: string | null;
  dateLabel: string;
  /** Extra line under the name in map popups, e.g. a start time or sensor. */
  detail?: string;
  avg: number | null;
  lat: number | null;
  lon: number | null;
  hasData: boolean;
  /** True while this item's average is still being fetched. */
  loading: boolean;
};

export type OverviewStat = {value: string; label: string};

type Props = {
  heading: string;
  stats: OverviewStat[];
  items: OverviewItem[];
  selected: number[];
  maxSelected: number;
  onToggle: (id: number) => void;
  /** Label for the date strip, e.g. "2026 runs by date". */
  stripLabel: string;
  /** A four-digit year spans the strip Jan–Dec; otherwise it fits the items' dates. */
  year: string | null;
  noun: {one: string; many: string};
  emptyText: string;
};

const IDLE_CENTER: [number, number] = [2, 18];
const IDLE_ZOOM = 3;
/** Items closer than this (in degrees, ~500 m) share one map dot. */
const GROUP_DISTANCE = 0.005;

type Group = {key: string; lat: number; lon: number; items: OverviewItem[]};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function groupItems(items: OverviewItem[]): Group[] {
  const groups: Array<{lat: number; lon: number; items: OverviewItem[]}> = [];
  for (const item of items) {
    if (item.lat == null || item.lon == null) continue;
    const match = groups.find(
      (group) =>
        Math.abs(group.lat - item.lat!) < GROUP_DISTANCE &&
        Math.abs(group.lon - item.lon!) < GROUP_DISTANCE,
    );
    if (match) {
      match.items.push(item);
      const n = match.items.length;
      match.lat += (item.lat - match.lat) / n;
      match.lon += (item.lon - match.lon) / n;
    } else {
      groups.push({lat: item.lat, lon: item.lon, items: [item]});
    }
  }
  return groups.map((group) => ({
    ...group,
    key: group.items.map((item) => item.id).sort((a, b) => a - b).join('-'),
  }));
}

function popupHtml(group: Group, selected: number[], maxSelected: number, noun: Props['noun']): string {
  const rows = group.items
    .map((item) => {
      const on = selected.includes(item.id);
      const disabled = !on && selected.length >= maxSelected;
      const band = item.avg != null ? pm25Band(item.avg) : null;
      const pill = band
        ? `<span class="ov-pill" style="background:${band.tint};color:${band.text}">${item.avg!.toFixed(1)}</span>`
        : `<span class="ov-pill ov-pill-empty">${item.loading ? '…' : 'No data'}</span>`;
      const detail = item.detail ? ` · ${escapeHtml(item.detail)}` : '';
      return `<label class="ov-row${on ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}">
        <input type="checkbox" data-overview-id="${item.id}"${on ? ' checked' : ''}${disabled ? ' disabled' : ''} />
        <span class="ov-row-text"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.dateLabel)}${detail}</small></span>
        ${pill}
      </label>`;
    })
    .join('');
  const head =
    group.items.length > 1
      ? `<div class="ov-pop-head">${group.items.length} ${noun.many} here</div>`
      : '';
  return `<div class="ov-pop">${head}${rows}</div>`;
}

function markerHtml(group: Group, selected: number[]): string {
  const selectedCount = group.items.filter((item) => selected.includes(item.id)).length;
  const single = group.items.length === 1;
  const first = group.items.find((item) => item.avg != null);
  const band = first?.avg != null ? pm25Band(first.avg) : null;
  const classes = ['ov-dot'];
  if (!single) classes.push('is-group');
  if (!band) classes.push('is-empty');
  if (selectedCount) classes.push('is-selected');
  const label = single ? (first?.avg != null ? String(Math.round(first.avg)) : '–') : String(group.items.length);
  const badge = selectedCount ? `<span class="ov-badge">${single ? '✓' : selectedCount}</span>` : '';
  const fg = band && (band.color === '#E3C42A' || band.color === '#E68A2A') ? '#011343' : '#ffffff';
  return `<div class="${classes.join(' ')}" style="--c:${band?.color ?? '#9DB1C7'};--fg:${fg}">${label}${badge}</div>`;
}

export function PortalOverview({
  heading,
  stats,
  items,
  selected,
  maxSelected,
  onToggle,
  stripLabel,
  year,
  noun,
  emptyText,
}: Props) {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const markersRef = useRef<Map<string, Marker>>(new Map());
  const openKeyRef = useRef<string | null>(null);
  const rebuildingRef = useRef(false);
  const fittedKeyRef = useRef<string>('');
  const onToggleRef = useRef(onToggle);
  onToggleRef.current = onToggle;
  const [ready, setReady] = useState(false);

  const groups = useMemo(() => groupItems(items), [items]);
  const locatedKey = useMemo(() => groups.map((group) => group.key).join('|'), [groups]);

  // Leaflet, created once.
  useEffect(() => {
    let cancelled = false;
    const el = mapEl.current;
    if (!el) return;
    void (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapEl.current) return;
      leafletRef.current = L;
      const map = L.map(el, {zoomControl: true, scrollWheelZoom: true});
      addBasemap(L, map);
      map.setView(IDLE_CENTER, IDLE_ZOOM);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      map.on('popupclose', () => {
        if (!rebuildingRef.current) openKeyRef.current = null;
      });
      requestAnimationFrame(() => map.invalidateSize());
      setReady(true);
    })();

    const onChange = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!(target instanceof HTMLInputElement)) return;
      const id = target.dataset.overviewId;
      if (id) onToggleRef.current(Number(id));
    };
    el.addEventListener('change', onChange);
    const onResize = () => mapRef.current?.invalidateSize();
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      el.removeEventListener('change', onChange);
      window.removeEventListener('resize', onResize);
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  // Dots: redrawn when items or the selection change.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;

    rebuildingRef.current = true;
    const reopen = openKeyRef.current;
    layer.clearLayers();
    markersRef.current.clear();
    for (const group of groups) {
      const marker = L.marker([group.lat, group.lon], {
        icon: L.divIcon({
          className: 'ov-marker',
          html: markerHtml(group, selected),
          iconSize: [36, 36],
          iconAnchor: [18, 18],
          popupAnchor: [0, -16],
        }),
        title: group.items.map((item) => item.name).join(', '),
        riseOnHover: true,
      });
      marker.bindPopup(popupHtml(group, selected, maxSelected, noun), {
        className: 'ov-popup',
        maxWidth: 320,
        minWidth: 240,
      });
      marker.on('popupopen', () => {
        openKeyRef.current = group.key;
      });
      marker.addTo(layer);
      markersRef.current.set(group.key, marker);
    }
    if (reopen) markersRef.current.get(reopen)?.openPopup();
    rebuildingRef.current = false;

    // Re-frame only when the set of places changes, not on every tick.
    if (locatedKey !== fittedKeyRef.current) {
      fittedKeyRef.current = locatedKey;
      if (groups.length) {
        const bounds = L.latLngBounds(groups.map((group) => [group.lat, group.lon] as [number, number]));
        map.flyToBounds(bounds, {padding: [70, 70], maxZoom: 14, duration: 1.2});
      } else {
        map.flyTo(IDLE_CENTER, IDLE_ZOOM, {duration: 1.2});
      }
    }
  }, [ready, groups, locatedKey, selected, maxSelected, noun]);

  const strip = useMemo(() => buildStrip(items, year), [items, year]);
  const located = groups.length;
  const anyLoading = items.some((item) => item.loading);

  return (
    <div className="portal-overview flex h-full min-h-0 flex-col gap-3 bg-[#e8edf4] p-3 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-1" data-tour="portal-overview">
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
          <div className="flex flex-col">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">Showing</span>
            <span className="font-['Space_Grotesk',sans-serif] text-lg font-semibold tracking-tight text-navy md:text-xl">
              {heading}
            </span>
          </div>
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col">
              <span className="font-['Space_Grotesk',sans-serif] text-lg font-semibold tabular-nums text-navy">
                {stat.value}
              </span>
              <span className="text-[11px] text-navy/55">{stat.label}</span>
            </div>
          ))}
        </div>
        <Legend />
      </div>

      <div className="relative min-h-[300px] flex-1 overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(1,19,67,0.06),0_8px_24px_rgba(1,19,67,0.06)]">
        <div ref={mapEl} className="absolute inset-0" aria-label={`Map of ${noun.many}`} />
        {!anyLoading && items.length > 0 && located === 0 ? (
          <div className="pointer-events-none absolute inset-x-0 top-6 z-[500] mx-auto w-fit rounded-xl bg-white/95 px-4 py-2 text-sm text-navy/70 shadow">
            None of these {noun.many} have location data yet.
          </div>
        ) : null}
        {items.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center">
            <div className="max-w-sm rounded-2xl bg-white/95 px-6 py-5 text-center text-sm leading-relaxed text-navy/65 shadow-lg">
              {emptyText}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-4 rounded-2xl bg-white px-4 py-3 shadow-[0_1px_2px_rgba(1,19,67,0.06)] md:gap-6 md:px-5" data-tour="portal-timeline">
        <span className="hidden w-24 shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/50 sm:block">
          {stripLabel}
        </span>
        <div className="min-w-0 flex-1">
          <div className="relative border-b border-navy/15" style={{height: strip.height}}>
            {strip.dots.map((dot) => {
              const item = dot.item;
              const on = selected.includes(item.id);
              const disabled = !on && selected.length >= maxSelected;
              const band = item.avg != null ? pm25Band(item.avg) : null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggle(item.id)}
                  disabled={disabled}
                  title={`${item.name} · ${item.dateLabel}${item.avg != null ? ` · ${item.avg.toFixed(1)} µg/m³` : item.loading ? '' : ' · no sensor data'}`}
                  aria-label={`${on ? 'Unselect' : 'Select'} ${item.name}, ${item.dateLabel}`}
                  aria-pressed={on}
                  className={cn(
                    'absolute h-[9px] w-[9px] -translate-x-1/2 rounded-full transition hover:scale-150 disabled:cursor-not-allowed',
                    item.loading && 'animate-pulse bg-navy/20',
                    !item.loading && !band && 'border-2 border-[#9DB1C7] bg-white',
                  )}
                  style={{
                    left: `${dot.x}%`,
                    bottom: dot.bottom,
                    background: !item.loading && band ? band.color : undefined,
                    boxShadow: on ? '0 0 0 2px #fff, 0 0 0 4px #011343' : undefined,
                  }}
                />
              );
            })}
          </div>
          <div className="relative mt-1 h-3 text-[10px] font-medium uppercase tracking-wide text-navy/45">
            {strip.ticks.map((tick) => (
              <span
                key={tick.label + tick.x}
                className="absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0"
                style={{left: `${tick.x}%`}}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>
        <span className="hidden w-40 shrink-0 text-xs leading-snug text-navy/55 lg:block">
          Ringed: selected. Hollow: no sensor data.
        </span>
      </div>
    </div>
  );
}

function Legend() {
  const bands = pm25Legend().slice(0, 5);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-navy/60">
      <span className="font-semibold uppercase tracking-[0.08em] text-navy/45">Avg PM2.5 µg/m³</span>
      {bands.map((band) => (
        <span key={band.label} className="inline-flex items-center gap-1.5" title={band.label}>
          <span className="h-2.5 w-2.5 rounded-full" style={{background: band.color}} />
          {band.to == null ? `${band.from}+` : `${Math.round(band.from)}–${Math.round(band.to)}`}
        </span>
      ))}
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildStrip(items: OverviewItem[], year: string | null) {
  const dated = items
    .filter((item) => item.date && !Number.isNaN(Date.parse(`${item.date}T00:00:00Z`)))
    .sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : a.id - b.id));
  const times = dated.map((item) => Date.parse(`${item.date}T00:00:00Z`));

  let start: number;
  let end: number;
  const ticks: Array<{x: number; label: string}> = [];
  if (year && /^\d{4}$/.test(year)) {
    start = Date.UTC(Number(year), 0, 1);
    end = Date.UTC(Number(year) + 1, 0, 1);
    for (const month of [0, 3, 6, 9]) {
      const t = Date.UTC(Number(year), month, 1);
      ticks.push({x: ((t - start) / (end - start)) * 100, label: MONTHS[month]});
    }
  } else if (times.length) {
    const pad = 7 * 86_400_000;
    start = Math.min(...times) - pad;
    end = Math.max(...times) + pad;
    const fmt = (t: number) =>
      new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
    ticks.push({x: 0, label: fmt(start + pad)}, {x: 100, label: fmt(end - pad)});
  } else {
    return {dots: [], ticks, height: 40};
  }

  const stacks = new Map<string, number>();
  const raw = dated.map((item, index) => {
    const level = stacks.get(item.date!) ?? 0;
    stacks.set(item.date!, level + 1);
    const x = Math.min(99, Math.max(1, ((times[index] - start) / (end - start)) * 100));
    return {item, x, level};
  });
  const tallest = Math.max(1, ...stacks.values());
  const step = Math.min(11, 88 / tallest);
  const height = Math.max(36, Math.round(8 + tallest * step));
  return {
    dots: raw.map(({item, x, level}) => ({item, x, bottom: 4 + level * step})),
    ticks,
    height,
  };
}
