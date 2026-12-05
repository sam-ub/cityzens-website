/**
 * Detty December: the public Lagos heat and air-quality explorer.
 *
 * Types mirror the backend's app/modules/detty_december/schemas.py. The map's
 * colour images and their bounds are static files in public/detty-december/,
 * written once by the backend's scripts/detty_december/prepare.py.
 */
import {apiFetch, BRIEF_TIMEOUT_MS, DETTY_DECEMBER} from '@/lib/api';
import type {ScopingObservations} from '@/lib/scoping';

export type Layer = 'lst' | 'air';
export type LatLon = [number, number];
export type GeoJsonGeometry = {type: string; coordinates: unknown};

type LayerImage = {
  bounds: [LatLon, LatLon];
  /** The colour scale shared by every year. */
  range: [number, number];
  /** Each year's own min and max, as the data team's GIS maps stretch them. */
  year_ranges: Array<[number, number]>;
};

export type LayerImages = {
  years: number[];
  lst: LayerImage;
  air: LayerImage;
  stops: Array<[number, number, number]>;
};

/** `shared`: one colour scale for every year, so colours compare across the
    animation. `own`: each year stretched over its own range, as in the GIS maps. */
export type ColourScale = 'shared' | 'own';

export const ASSET_BASE = '/detty-december';
export const imageUrl = (layer: Layer, year: number, scale: ColourScale = 'shared') =>
  `${ASSET_BASE}/${layer}-${year}${scale === 'own' ? '-own' : ''}.webp`;

export function rangeFor(images: LayerImages, layer: Layer, yearIndex: number, scale: ColourScale): [number, number] {
  return scale === 'own' ? (images[layer].year_ranges[yearIndex] ?? images[layer].range) : images[layer].range;
}

export type AreaQuery =
  | {lga: string}
  | {place: string; radius_m?: number}
  | {site: string; radius_m?: number}
  | {point: LatLon; radius_m?: number; name?: string}
  | {geometry: GeoJsonGeometry; name?: string};

export type AreaKind = 'lga' | 'place' | 'site' | 'point' | 'shape';

export type AreaOut = {
  kind: AreaKind;
  id: string | null;
  name: string;
  area_km2: number;
  centroid: LatLon;
  bounds: [LatLon, LatLon];
  geometry: GeoJsonGeometry;
  share_in_lagos: number;
  radius_m: number | null;
};

export type TempYear = {
  year: number;
  mean: number;
  min: number;
  max: number;
  p90: number;
  lagos_mean: number;
  vs_lagos: number;
  share_of_lagos_cooler: number;
  coverage: number;
  cells: number;
  hottest: LatLon;
};

export type TempLayer = {
  layer: Layer;
  label: string;
  cell_m: number;
  single_cell: boolean;
  years: Array<TempYear | null>;
  change: number | null;
  mean_vs_lagos: number | null;
  rank_latest: {rank: number; of: number} | null;
};

export type Month = {month: string; pm1: number | null; pm25: number | null; pm10: number | null};

export type SiteSummary = {
  id: string;
  name: string;
  lat: number | null;
  lon: number | null;
  inside: boolean;
  distance_km: number | null;
  days: number;
  first_day: string | null;
  last_day: string | null;
  pm1_mean: number | null;
  pm25_mean: number | null;
  pm10_mean: number | null;
  december_pm25: number | null;
  rest_pm25: number | null;
  days_over_who_pm25: number;
  days_over_who_pm10: number;
  worst_month: Month | null;
  unusual: boolean;
  monthly: Month[];
};

export type FeatureCount = {key: string; label: string; count: number};

export type Report = {
  area: AreaOut;
  lst: TempLayer;
  air: TempLayer;
  sites_scope: 'inside' | 'nearby' | 'none';
  sites: SiteSummary[];
  observations: {total: number; positive: FeatureCount[]; negative: FeatureCount[]; ids: number[]} | null;
  who_pm25: number;
  who_pm10: number;
};

export type Insight = {
  headline: string;
  sections: Array<{title: string; body: string}>;
  caveats: string[];
  source: 'ai' | 'template';
  generated_at: string;
};

export type Overview = {
  years: number[];
  lagos: Array<{year: number; lst_mean: number; lst_min: number; lst_max: number; air_mean: number}>;
  lgas: Array<{
    id: string;
    name: string;
    area_km2: number;
    centroid: LatLon;
    lst_latest: number | null;
    air_latest: number | null;
    lst_rank: number | null;
  }>;
  sites: Array<{
    id: string;
    name: string;
    lat: number | null;
    lon: number | null;
    days: number;
    first_day: string | null;
    last_day: string | null;
    pm25_mean: number | null;
    unusual: boolean;
  }>;
  places: Array<{id: string; name: string; kind: string; lat: number; lon: number}>;
  who_pm25: number;
  who_pm10: number;
  attribution: string;
};

export type LgaCollection = {
  type: 'FeatureCollection';
  attribution: string;
  features: Array<{type: 'Feature'; properties: {id: string; name: string}; geometry: GeoJsonGeometry}>;
};

export type SearchResult = {
  kind: 'lga' | 'place' | 'site' | 'osm';
  id: string | null;
  name: string;
  detail: string;
  lat: number;
  lon: number;
  geometry: GeoJsonGeometry | null;
};

/** Both temperatures in the one cell under a point, per year (map hover). */
export type PointValues = {
  lat: number;
  lon: number;
  lga_id: string | null;
  lga_name: string | null;
  years: number[];
  lst: Array<number | null>;
  air: Array<number | null>;
};

export type ChatAction = {kind: 'open_lga' | 'open_site' | 'open_place'; id: string; label: string};
export type ChatReply = {message: string; actions: ChatAction[]; suggestions: string[]};
export type ChatTurn = {role: 'user' | 'assistant'; content: string};

// ---------------------------------------------------------------- fetchers

export async function fetchLayers(signal?: AbortSignal): Promise<LayerImages> {
  const response = await fetch(`${ASSET_BASE}/layers.json`, {signal});
  if (!response.ok) throw new Error(`layers.json: ${response.status}`);
  return response.json();
}

export const fetchOverview = (signal?: AbortSignal) =>
  apiFetch<Overview>(DETTY_DECEMBER.overview, {signal, timeoutMs: 30_000});

export const fetchLgas = (signal?: AbortSignal) =>
  apiFetch<LgaCollection>(DETTY_DECEMBER.lgas, {signal, timeoutMs: 30_000});

export const fetchObservations = (signal?: AbortSignal) =>
  apiFetch<ScopingObservations>(DETTY_DECEMBER.observations, {signal, timeoutMs: 30_000});

export const searchAreas = (q: string, signal?: AbortSignal) =>
  apiFetch<SearchResult[]>(`${DETTY_DECEMBER.search}?q=${encodeURIComponent(q)}`, {signal, timeoutMs: 20_000});

export const fetchReport = (area: AreaQuery, signal?: AbortSignal) =>
  apiFetch<Report>(DETTY_DECEMBER.report, {method: 'POST', body: area, signal, timeoutMs: 30_000});

export const fetchInsight = (area: AreaQuery, locale: string, signal?: AbortSignal) =>
  apiFetch<Insight>(DETTY_DECEMBER.insight, {
    method: 'POST',
    body: {...area, locale},
    signal,
    timeoutMs: BRIEF_TIMEOUT_MS,
  });

export const askData = (
  body: {message: string; history: ChatTurn[]; area: AreaQuery | null; locale: string},
  signal?: AbortSignal,
) => apiFetch<ChatReply>(DETTY_DECEMBER.chat, {method: 'POST', body, signal, timeoutMs: BRIEF_TIMEOUT_MS});

export const fetchPoint = (lat: number, lon: number, signal?: AbortSignal) =>
  apiFetch<PointValues>(`${DETTY_DECEMBER.point}?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`, {signal, timeoutMs: 10_000});

// ---------------------------------------------------------------- helpers

/** Shareable URL parameters for an area (drawn shapes can't be shared). */
export function areaToParams(area: AreaQuery): URLSearchParams | null {
  const params = new URLSearchParams();
  if ('lga' in area) params.set('lga', area.lga);
  else if ('site' in area) params.set('site', area.site);
  else if ('place' in area) params.set('place', area.place);
  else if ('point' in area) {
    params.set('at', `${area.point[0].toFixed(5)},${area.point[1].toFixed(5)}`);
    if (area.name) params.set('name', area.name);
  } else return null;
  if ('radius_m' in area && area.radius_m) params.set('r', String(area.radius_m));
  return params;
}

export function areaFromParams(params: Record<string, string | undefined>): AreaQuery | null {
  const radius = params.r && /^\d{3,4}$/.test(params.r) ? Number(params.r) : undefined;
  const id = (value?: string) => (value && /^[a-z0-9-]{1,120}$/.test(value) ? value : null);
  if (id(params.lga)) return {lga: id(params.lga)!};
  if (id(params.site)) return {site: id(params.site)!, radius_m: radius};
  if (id(params.place)) return {place: id(params.place)!, radius_m: radius};
  const at = params.at?.match(/^(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)$/);
  if (at) return {point: [Number(at[1]), Number(at[2])], radius_m: radius, name: params.name?.slice(0, 120)};
  return null;
}

export function sameArea(a: AreaQuery | null, b: AreaQuery | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function rampColor(value: number, [lo, hi]: [number, number], stops: LayerImages['stops']): string {
  const t = hi > lo ? Math.max(0, Math.min(1, (value - lo) / (hi - lo))) : 0;
  const scaled = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const mix = stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * f));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

export function gradientCss(stops: LayerImages['stops']): string {
  return `linear-gradient(90deg, ${stops.map((s) => `rgb(${s[0]}, ${s[1]}, ${s[2]})`).join(', ')})`;
}

export const fmt1 = (value: number | null | undefined) => (value == null ? '–' : value.toFixed(1));
export function signed1(value: number | null | undefined): string {
  if (value == null) return '–';
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : '±'}${Math.abs(rounded).toFixed(1)}`;
}

/** Lagos's festive month in the monitors' year. */
export const DECEMBER = '2025-12';
