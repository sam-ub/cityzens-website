import type {Chart as ChartType, ChartConfiguration, ChartDataset, Plugin} from 'chart.js';
import type {
  CircleMarker,
  LatLngExpression,
  LatLngTuple,
  LayerGroup,
  Map as LeafletMap,
  Marker,
} from 'leaflet';
import {apiFetch, SCOPING} from '@/lib/api';
import type {HeatPointOut, ObservationOut, SessionReadingsOut} from '@/lib/api';
import {addBasemap} from '@/lib/maps/basemap';
import {observationIconSvg} from '@/lib/observation-icons';
import {
  fetchAllRunObservations,
  fetchAllRunReadings,
  fetchAllSessionReadings,
  fetchRunHeat,
} from '@/lib/runs/run-data';
import {
  findRunHeatHotspots,
  findRunHotspots,
  HEAT_HOTSPOT_SETTINGS,
  type HotspotObservation,
  type HotspotTrack,
  type RunHotspots,
} from '@/lib/runs/hotspots';
import {HEAT_EXTREME_CAUTION, heatBand, heatIndexC, minutesPerHeatBand} from '@/lib/heat-index';

type AqiBand = {
  min: number;
  max: number;
  label: string;
  fill: string;
  bar: string;
  text: string;
};

type Spot = {
  lat: number;
  lon: number;
  type: 'positive' | 'negative' | 'neutral';
  posTags: string[];
  negTags: string[];
  categories: string[];
  image: string;
  desc: string;
  time: string;
};

type Session = {
  pts: Array<{t: number; lat: number; lon: number; pm: number; rh: number | null}>;
  track: Array<[number, number]>;
  dist: number;
  /** Points plotted: every reading with a usable position and PM2.5 value. */
  count: number;
  /** Readings the sensor recorded, including ones without a usable position. */
  total: number;
  id?: string;
  packageName: string | null;
};

export type RouteColorMode = 'pm' | 'temp' | 'humidity' | 'heat';

type HeatSample = {
  t: number;
  temperature: number;
  humidity: number;
  lat: number;
  lon: number;
};

type PortalDataset = ChartDataset<'line', Array<{x: number; y: number}>> & {
  sensorIndex: number;
  metric: 'pm' | 'temp' | 'humidity' | 'heatIndex' | 'static';
};

/** GET /scoping/runs/{id}/static: open fixed sensors within 5 km of the run's route. */
type RunStatic = {
  radius_km: number;
  /** Local clock time without an offset, like the run's own readings. */
  window_start: string | null;
  window_end: string | null;
  avg_during_run: number | null;
  /** [middle of the hour (local), mean PM2.5 across sensors, sensors averaged]. */
  hourly: Array<[string, number, number]>;
  sensors: Array<{id: string; network: string; name: string; distance_km: number; avg: number | null}>;
  notes: string[];
};

const STATIC_LINE = '#5f6b7a';
const HOUR_MS = 3_600_000;

type ChartScales = NonNullable<ChartConfiguration<'line'>['options']>['scales'];

/** A sensor's chart series: x is epoch ms, y is PM2.5. */
type SensorSeries = {
  label: string;
  color: string;
  points: Array<{x: number; y: number}>;
};

/** One AirBeam in the run: its map layer and its chart colour. */
type SensorView = {
  label: string;
  color: string;
  session: Session;
  layer: LayerGroup;
  bounds: Array<[number, number]>;
  markers: CircleMarker[];
};

/**
 * What the dashboard shows: an organised run (every sensor, observations and
 * heat) or a single AirCasting session (its readings only).
 */
export type PortalTarget = {kind: 'run' | 'session'; id: number};

/**
 * Drives the dashboard after the map/chart shell is built. `load` is what
 * the Submit button ultimately triggers — the portal renders empty and
 * zoomed out until then.
 */
export type DataPortalController = {
  load: (target: PortalTarget) => Promise<void>;
  /** Empty the dashboard and pull the map back out to the idle view. */
  reset: () => void;
  destroy: () => void;
  /** Show or hide the hotspot view (map sections, pins, chart shading). */
  setHotspotsVisible: (visible: boolean) => void;
  /** Highlight one hotspot (index into the ranked list); zoom flies the map to it. */
  selectHotspot: (index: number | null, options?: {zoom?: boolean}) => void;
  /** Place names for the hotspots, by rank order, used in the map popup. */
  setHotspotNames: (names: Array<string | null>) => void;
};

/** How the React shell hears about hotspot state the map and chart own. */
export type DataPortalHooks = {
  onHotspots?: (result: RunHotspots | null) => void;
  onHotspotSelect?: (index: number | null) => void;
  onHotspotsVisible?: (visible: boolean) => void;
  /** The route colouring on show; heat hotspots belong to 'heat', air hotspots to 'pm'. */
  onColorMode?: (mode: RouteColorMode) => void;
};

const AQI_BANDS: AqiBand[] = [
  // `text` is read on a white panel, so it stays darker than the `bar` swatch.
  {min: 0, max: 12.0, label: 'Good', fill: 'rgba(46,163,91,0.18)', bar: '#2EA35B', text: '#1E7A45'},
  {min: 12.0, max: 35.4, label: 'Moderate', fill: 'rgba(227,196,42,0.2)', bar: '#E3C42A', text: '#8A6206'},
  {min: 35.4, max: 55.4, label: 'Unhealthy for Sensitive Groups', fill: 'rgba(230,138,42,0.2)', bar: '#E68A2A', text: '#9C4E0C'},
  {min: 55.4, max: 150.4, label: 'Unhealthy', fill: 'rgba(220,59,42,0.2)', bar: '#DC3B2A', text: '#C62D1E'},
  {min: 150.4, max: 250.4, label: 'Very Unhealthy', fill: 'rgba(148,72,180,0.2)', bar: '#9448B4', text: '#6F2A91'},
  {min: 250.4, max: Number.POSITIVE_INFINITY, label: 'Hazardous', fill: 'rgba(126,31,45,0.22)', bar: '#7E1F2D', text: '#8C1C2B'},
];

const GAUGE_MAX = 300;
const UNNTAGGED_LABEL = '(Untagged)';
const GAUGE_TICKS = [0, 12, 35, 55, 150, 250, 300];
const CHART_Y_MAX = 300;
const SENSOR_COLORS = ['#E8593C', '#1F5C3F', '#3B6EA5', '#D69A2D', '#8E44AD', '#127475', '#B5651D'];
/** Window used to line sensors up for the mean and spread figures. */
const STATS_BUCKET_MS = 30_000;
/** How far the tooltip will reach for another sensor's reading at that moment. */
const TOOLTIP_MATCH_MS = 60_000;

/** Where the map rests before a run is submitted — the whole hub network in frame. */
const IDLE_VIEW: {center: LatLngTuple; zoom: number} = {center: [2, 18], zoom: 3};
const RUN_FLY_SECONDS = 1.5;
/** Spotteron stores media as a bare path; this is the CDN prefix that serves it. */
const SPOTTERON_MEDIA_BASE = 'https://dl.spotteron.com/m/s/';

function aqiCategory(v: number) {
  for (const b of AQI_BANDS) {
    if (v <= b.max) return b;
  }
  return AQI_BANDS[AQI_BANDS.length - 1];
}

function haversine(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const withUnit = (val: string, unit: string) =>
  `${val}<span class="u">${unit}</span>`;
const titleCase = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const escapeHtml = (s: string) =>
  (s || '').replace(/[&<>"]/g, (c) =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] as string)
  );

const parseTime = (s: string) => {
  if (!s) return NaN;
  const t = Date.parse(String(s).trim().replace(' ', 'T'));
  return Number.isFinite(t) ? t : NaN;
};

const fmtHM = (ms: number) => {
  const d = new Date(ms);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
};

const isNum = (v: unknown): v is number => Number.isFinite(v);

const Y_SCALE = {
  display: true,
  min: 0,
  max: CHART_Y_MAX,
  grid: {color: '#dfe5ee'},
  title: {
    display: true,
    text: 'PM2.5 (µg/m³)',
    color: '#5f7ea6',
    font: {size: 10.5},
  },
  ticks: {color: '#5f7ea6', font: {size: 10}},
} as const;

/**
 * A linear axis over epoch milliseconds, not a category axis over shared
 * labels. Sensors sample on their own clocks and are downsampled at their own
 * strides, so they share almost no exact timestamps — forcing them onto one
 * category axis leaves each series stranded between nulls and nothing draws.
 * (A `time` axis would need a Chart.js date adapter, which isn't installed.)
 */
function timeAxisScales(xTitle: string, yMax = CHART_Y_MAX): ChartScales {
  return {
    x: {
      type: 'linear',
      display: true,
      grid: {display: false},
      title: {
        display: true,
        text: xTitle,
        color: '#5f7ea6',
        font: {size: 10.5},
      },
      ticks: {
        maxTicksLimit: 10,
        autoSkip: true,
        color: '#5f7ea6',
        font: {size: 10},
        callback: (value) => fmtHM(Number(value)),
      },
    },
    y: {...Y_SCALE, max: yMax},
    yTemp: {
      type: 'linear',
      position: 'right',
      stack: 'temp',
      display: false,
      grid: {drawOnChartArea: false},
      title: {
        display: true,
        text: '°C',
        color: '#c2410c',
        font: {size: 10},
      },
      ticks: {color: '#c2410c', font: {size: 10}},
    },
    yHum: {
      type: 'linear',
      position: 'right',
      stack: 'humidity',
      display: false,
      grid: {drawOnChartArea: false},
      title: {
        display: true,
        text: '%',
        color: '#0f8fa5',
        font: {size: 10},
      },
      ticks: {color: '#0f8fa5', font: {size: 10}},
    },
  };
}

/** Same frame, no data: hide the tick labels so the idle axis isn't dated 1970. */
function emptyAxisScales(xTitle: string): ChartScales {
  return {
    x: {
      type: 'linear',
      display: true,
      grid: {display: false},
      title: {
        display: true,
        text: xTitle,
        color: '#5f7ea6',
        font: {size: 10.5},
      },
      ticks: {display: false},
    },
    y: {...Y_SCALE},
  };
}

/** Binary search over time-sorted points. */
function nearestReading(points: Array<{x: number; y: number}>, t: number) {
  if (!points.length) return null;
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].x < t) lo = mid + 1;
    else hi = mid;
  }
  const after = points[lo];
  const before = points[lo > 0 ? lo - 1 : 0];
  return Math.abs(after.x - t) <= Math.abs(before.x - t) ? after : before;
}

/**
 * Cross-sensor figures (the route mean and the spread KPI) need readings taken
 * at the same moment, which exact timestamps no longer give us. Bucket into
 * fixed windows and average within each sensor first.
 */
function crossSensorStats(series: SensorSeries[]) {
  const buckets = new Map<number, Map<number, {sum: number; count: number}>>();

  series.forEach((sensor, sensorIndex) => {
    sensor.points.forEach((point) => {
      const key = Math.floor(point.x / STATS_BUCKET_MS);
      let bySensor = buckets.get(key);
      if (!bySensor) {
        bySensor = new Map();
        buckets.set(key, bySensor);
      }
      const acc = bySensor.get(sensorIndex);
      if (acc) {
        acc.sum += point.y;
        acc.count += 1;
      } else {
        bySensor.set(sensorIndex, {sum: point.y, count: 1});
      }
    });
  });

  const meanLine: number[] = [];
  let maxSpread = 0;
  for (const key of [...buckets.keys()].sort((a, b) => a - b)) {
    const means = [...buckets.get(key)!.values()].map((a) => a.sum / a.count);
    if (!means.length) continue;
    meanLine.push(means.reduce((a, b) => a + b, 0) / means.length);
    if (means.length > 1) {
      maxSpread = Math.max(maxSpread, Math.max(...means) - Math.min(...means));
    }
  }

  return {meanLine, maxSpread};
}

/** Fades a sensor's line without hiding it, so the selected one reads first. */
/** A hotspot's time window on the chart, at least 6px wide so short spots still show. */
function hotspotBox(
  x0: number,
  x1: number,
  area: {left: number; right: number}
): {left: number; width: number} | null {
  if (!Number.isFinite(x0) || !Number.isFinite(x1)) return null;
  let left = Math.max(area.left, Math.min(x0, x1));
  let right = Math.min(area.right, Math.max(x0, x1));
  if (right < area.left || left > area.right) return null;
  if (right - left < 6) {
    const mid = (left + right) / 2;
    left = Math.max(area.left, mid - 3);
    right = Math.min(area.right, mid + 3);
  }
  return {left, width: right - left};
}

function withAlpha(hex: string, alpha: number) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const int = parseInt(match[1], 16);
  return `rgba(${(int >> 16) & 255}, ${(int >> 8) & 255}, ${int & 255}, ${alpha})`;
}

const NO_HEAT_COLOR = '#b7c0cc';
/** Route dots while the hotspot view is on: the hotspots carry the colour. */
const HOTSPOT_DIM_COLOR = '#a3aec0';
const HOTSPOT_SELECTED = '#F3722E';
/** Long runs can have dozens of hotspots; only the worst get a numbered pin and badge. */
const HOTSPOT_PIN_LIMIT = 10;
const TEMP_STOPS: Array<[number, number, number]> = [
  [37, 99, 235],
  [234, 179, 8],
  [194, 65, 12],
];
const HUM_STOPS: Array<[number, number, number]> = [
  [217, 119, 6],
  [14, 165, 233],
  [15, 118, 110],
];

function packageKey(name: string | null | undefined) {
  const key = name?.trim().toLowerCase();
  return key || null;
}

function rampColor(amount: number, stops: Array<[number, number, number]>) {
  const u = Math.max(0, Math.min(1, amount));
  const scaled = u * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - index;
  const from = stops[index];
  const to = stops[index + 1];
  const channel = (i: number) => Math.round(from[i] + (to[i] - from[i]) * local);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

function unitInRange(value: number, min: number, max: number) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max - min < 0.05) return 0.5;
  return (value - min) / (max - min);
}

function nearestByTime<T extends {t: number}>(points: T[], t: number): T | null {
  if (!points.length || !Number.isFinite(t)) return null;
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  const after = points[lo];
  const before = points[lo > 0 ? lo - 1 : 0];
  return Math.abs(after.t - t) <= Math.abs(before.t - t) ? after : before;
}

/**
 * Spotteron's feature tags arrive as Postgres array literals
 * (`{Traffic,"Waste management"}`), not JSON — quotes protect commas inside
 * a single tag, so a plain split would shear those in half.
 */
function parsePgTextArray(value: string | null | undefined): string[] {
  if (!value) return [];
  let inner = value.trim();
  if (inner.startsWith('{') && inner.endsWith('}')) inner = inner.slice(1, -1);
  if (!inner) return [];

  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (quoted) {
      if (c === '\\' && i + 1 < inner.length) field += inner[++i];
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(field);
      field = '';
    } else field += c;
  }
  out.push(field);
  return out.map((t) => t.trim()).filter(Boolean);
}

function spotteronImageUrl(path: string | null | undefined): string {
  const value = (path || '').trim();
  if (!value) return '';
  if (/^https?:/i.test(value)) return value;
  return `${SPOTTERON_MEDIA_BASE}${value.replace(/^\/+/, '')}`;
}

function spotFromObservation(o: ObservationOut): Spot | null {
  const lat = Number(o.latitude);
  const lon = Number(o.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon)) return null;

  const posTags = parsePgTextArray(o.positive_features_spot).map(titleCase);
  const negTags = parsePgTextArray(o.negative_features_spot).map(titleCase);
  const categories = [...new Set([...posTags, ...negTags])];
  const type: Spot['type'] = negTags.length
    ? 'negative'
    : posTags.length
      ? 'positive'
      : 'neutral';

  return {
    lat,
    lon,
    type,
    posTags,
    negTags,
    categories,
    image: spotteronImageUrl(o.image ?? o.images_path?.[0]),
    desc: o.description || '',
    time: o.spotted_at ? o.spotted_at.replace('T', ' ').slice(0, 16) : '',
  };
}

function sensorLabel(session: SessionReadingsOut): string {
  // The package name ("AirBeam3:0cb815a91e2c") ends in the device's MAC, which
  // tells sensors apart; sensor_name is the same "AirBeam3-PM2.5" on every one.
  const name = session.sensor_package_name?.trim() || session.sensor_name?.trim();
  if (!name) return String(session.id);
  const compact = name.replace(/[^0-9a-z]/gi, '');
  return compact ? compact.slice(-4).toUpperCase() : name;
}

function sessionFromReadings(session: SessionReadingsOut): Session | null {
  const pts: Session['pts'] = [];
  for (const r of session.readings) {
    const lat = Number(r.latitude);
    const lon = Number(r.longitude);
    const pm = Number(r.pm2_5);
    const t = parseTime(r.time);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !Number.isFinite(pm) ||
      !Number.isFinite(t) ||
      pm <= 0
    ) {
      continue;
    }
    const rh = r.rh == null ? null : Number(r.rh);
    pts.push({t, lat, lon, pm, rh: Number.isFinite(rh) ? rh : null});
  }
  if (pts.length < 2) return null;

  pts.sort((a, b) => a.t - b.t);
  let dist = 0;
  const track: Array<[number, number]> = [];
  for (let i = 0; i < pts.length; i++) {
    track.push([pts[i].lat, pts[i].lon]);
    if (i) dist += haversine(track[i - 1], track[i]);
  }
  return {
    pts,
    track,
    dist,
    count: pts.length,
    total: session.measurements_count ?? pts.length,
    id: sensorLabel(session),
    packageName: session.sensor_package_name,
  };
}

function loadHints() {
  return [
    'Check the backend is running and reachable through /api.',
    'This run may have no sensor sessions or observations linked to it yet.',
  ];
}

function showLoadError(
  root: HTMLElement,
  elementId: string,
  {
    title,
    stage,
    error,
    hints,
  }: {title: string; stage?: string; error?: unknown; hints?: string[]}
) {
  const el = root.querySelector(`#${elementId}`);
  if (!el) return;
  const msg =
    error instanceof Error
      ? error.message
      : error
        ? String(error)
        : '';
  const hintHtml =
    hints && hints.length
      ? `<ul class="le-hints">${hints.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>`
      : '';
  el.innerHTML = `
    <div class="load-error">
      ${stage ? `<div class="le-stage">Failed at: ${escapeHtml(stage)}</div>` : ''}
      <div class="le-title">${escapeHtml(title)}</div>
      ${msg ? `<div class="le-detail">${escapeHtml(msg)}</div>` : ''}
      ${hintHtml}
    </div>`;
}

/** A run with nothing linked to it is normal, not a failure — say so quietly. */
function showEmptyPanel(root: HTMLElement, elementId: string, message: string) {
  const el = root.querySelector(`#${elementId}`);
  if (!el) return;
  el.innerHTML = `<div class="panel-empty">${escapeHtml(message)}</div>`;
}

function resetMapContainer(el: HTMLElement) {
  // React Strict Mode can remount before the prior async init returns its
  // cleanup. Leaflet leaves `_leaflet_id` on the DOM node — clear it so a
  // fresh map can bind to the same container.
  const node = el as HTMLElement & {_leaflet_id?: number};
  if (node._leaflet_id != null) {
    delete node._leaflet_id;
    node.replaceChildren();
  }
}

export async function initDataPortal(
  root: HTMLElement,
  signal?: AbortSignal,
  hooks: DataPortalHooks = {}
): Promise<DataPortalController> {
  const noop: DataPortalController = {
    load: async () => {},
    reset: () => {},
    destroy: () => {},
    setHotspotsVisible: () => {},
    selectHotspot: () => {},
    setHotspotNames: () => {},
  };

  const L = (await import('leaflet')).default;
  const {Chart} = await import('chart.js/auto');

  if (signal?.aborted) return noop;

  const $ = <T extends HTMLElement>(id: string) =>
    root.querySelector<T>(`#${id}`);

  function renderGaugeAxis() {
    const el = $('gaugeAxis');
    if (!el) return;
    const ticks = GAUGE_TICKS.map((v) => {
      const pct = (v / GAUGE_MAX) * 100;
      const edge = v === 0 ? ' edge-start' : '';
      const style = v === 0 ? 'left:0' : `left:${pct}%`;
      const transform = v === 0 ? '' : 'transform:translateX(-50%)';
      return `<span class="g-tick${edge}" style="${style};${transform}">${v}</span>`;
    }).join('');
    el.innerHTML = `<div class="g-axis-line"></div>${ticks}`;
  }

  /** The AQI bands are fixed, so the scale can be drawn before any run loads. */
  function renderGaugeScale(mean: number | null) {
    const scale = $('gaugeScale');
    if (!scale) return;
    const segs = AQI_BANDS.filter((b) => b.min < GAUGE_MAX)
      .map((b) => {
        const w = ((Math.min(b.max, GAUGE_MAX) - b.min) / GAUGE_MAX) * 100;
        return `<span class="g-seg" style="width:${w}%;background:${b.bar}" title="${b.label}"></span>`;
      })
      .join('');
    const pointer =
      mean == null
        ? ''
        : `<span class="g-pointer" style="left:${(Math.min(mean, GAUGE_MAX) / GAUGE_MAX) * 100}%"></span>`;
    scale.innerHTML = segs + pointer;
    renderGaugeAxis();
  }

  const mapEl = $('map');
  if (!mapEl) return noop;

  resetMapContainer(mapEl);
  if (signal?.aborted) return noop;

  // preferCanvas: every reading is drawn as its own circle marker, and a run
  // can carry tens of thousands of them. One canvas layer stays responsive
  // where an SVG node per reading does not.
  const map: LeafletMap = L.map(mapEl, {
    zoomControl: true,
    scrollWheelZoom: true,
    preferCanvas: true,
  });
  // The tile pane is desaturated in data-portal.css so the AQI route colours
  // and observation markers stay the brightest thing on the map.
  addBasemap(L, map);
  map.setView(IDLE_VIEW.center, IDLE_VIEW.zoom);

  let mapRemoved = false;
  const removeMap = () => {
    if (mapRemoved) return;
    mapRemoved = true;
    map.remove();
  };

  // Tear down as soon as React unmounts / Strict Mode remounts — don't wait
  // for in-flight requests to finish, or the next init will hit this container.
  const onAbort = () => removeMap();
  signal?.addEventListener('abort', onAbort);

  if (signal?.aborted) {
    signal.removeEventListener('abort', onAbort);
    removeMap();
    return noop;
  }

  const sensorPingIcon = L.divIcon({
    className: '',
    html: `<div class="sensor-ping"></div>`,
    iconSize: [14, 14],
  });
  // Everything tied to one run lives here so switching runs is a clearLayers().
  const runLayers: LayerGroup = L.layerGroup().addTo(map);
  let sensorMarker: Marker | null = null;
  let chartSeries: SensorSeries[] = [];
  // Object holder so TS tracks mutations from nested async loaders.
  const chartRef: {current: ChartType | null} = {current: null};
  let allSpots: Spot[] = [];
  // Observations are never grouped: every one keeps its own icon at any zoom.
  let spotLayer: LayerGroup | null = null;
  let activeCategories = new Set<string>();
  let sensorViews: SensorView[] = [];
  let activeSensor = 0;
  let routeColorMode: RouteColorMode = 'pm';
  let heatByPackage = new Map<string, HeatSample[]>();
  // Open fixed sensors near the run. They load after the run itself, so a
  // slow network never holds up the map; `staticLoad` drops a late answer
  // for a run that is no longer open.
  let runStatic: RunStatic | null = null;
  let staticLoad = 0;
  let runReadingMean: number | null = null;

  // Hotspots sit in their own pane above the route dots. The pane ignores the
  // pointer so the route's own tooltips still work; only the pins are clickable.
  const hotspotPane = map.createPane('hotspots');
  hotspotPane.style.zIndex = '450';
  hotspotPane.style.pointerEvents = 'none';
  const hotspotRenderer = L.canvas({pane: 'hotspots', padding: 0.5});
  const hotspotLayer: LayerGroup = L.layerGroup();
  // The hotspots on show follow the route colouring: air (PM2.5) or heat (Heat index).
  let hotspots: RunHotspots | null = null;
  let pmHotspots: RunHotspots | null = null;
  let heatHotspots: RunHotspots | null = null;
  // Off on load: the route shows plain PM2.5 until the switch (or a hotspot
  // picked in the card or from a link) turns the hotspot view on.
  let hotspotsOn = false;
  let selectedHotspot: number | null = null;
  let hotspotNames: Array<string | null> = [];
  let hotspotPopup: ReturnType<typeof L.popup> | null = null;

  function ensureSensorMarker(at: LatLngExpression) {
    if (sensorMarker) return;
    sensorMarker = L.marker(at, {
      icon: sensorPingIcon,
      interactive: false,
    }).addTo(runLayers);
    sensorMarker.setOpacity(0);
  }

  /**
   * Each dataset now carries its own points, so a hovered element identifies
   * a reading exactly — no proportional mapping onto a shared axis.
   */
  function traceSensorPoint(sensorIndex: number, pointIndex: number) {
    const point = sensorViews[sensorIndex]?.session.pts[pointIndex];
    if (!point || !sensorMarker) return;
    sensorMarker.setLatLng([point.lat, point.lon]);
    sensorMarker.setOpacity(1);
  }

  function traceAtTime(sensorIndex: number, t: number) {
    const point = nearestByTime(sensorViews[sensorIndex]?.session.pts ?? [], t);
    if (!point || !sensorMarker) return;
    sensorMarker.setLatLng([point.lat, point.lon]);
    sensorMarker.setOpacity(1);
  }

  function heatSamplesFor(packageName: string | null | undefined) {
    const key = packageKey(packageName);
    return key ? heatByPackage.get(key) ?? [] : [];
  }

  function heatAt(packageName: string | null | undefined, t: number) {
    const near = nearestByTime(heatSamplesFor(packageName), t);
    if (!near || Math.abs(near.t - t) > TOOLTIP_MATCH_MS) return null;
    return near;
  }

  function activeSensorHasHeat() {
    return heatSamplesFor(sensorViews[activeSensor]?.session.packageName).length > 0;
  }

  function shownColorMode(): RouteColorMode {
    if (routeColorMode !== 'pm' && activeSensorHasHeat()) return routeColorMode;
    return 'pm';
  }

  function hideSensorMarker() {
    if (sensorMarker) sensorMarker.setOpacity(0);
  }

  /** Hotspots exist for the PM2.5 and Heat index colourings, not for temperature or humidity alone. */
  function hotspotViewShown() {
    const mode = shownColorMode();
    if (mode !== 'pm' && mode !== 'heat') return false;
    return hotspotsOn && Boolean(hotspots?.hotspots.length) && hotspots?.measure === (mode === 'heat' ? 'heat' : 'pm');
  }

  /** Point the hotspot view at the set that matches the colouring, and tell the shell. */
  function syncActiveHotspots() {
    const mode = shownColorMode();
    const next = mode === 'heat' ? heatHotspots : pmHotspots;
    if (next !== hotspots) {
      hotspots = next;
      selectedHotspot = null;
      hotspotNames = [];
      map.closePopup();
      hooks.onHotspots?.(hotspots);
      hooks.onHotspotSelect?.(null);
    }
    hooks.onColorMode?.(mode);
  }

  function hotspotPopupHtml(index: number) {
    const h = hotspots?.hotspots[index];
    if (!h || !hotspots) return '';
    const name = hotspotNames[index] || `Hotspot ${h.rank}`;
    const when = Number.isFinite(h.windowStart)
      ? `${fmtHM(h.windowStart).slice(0, 5)}–${fmtHM(h.windowEnd).slice(0, 5)}`
      : '';
    const unit = hotspots.measure === 'heat' ? 'heat logger' : 'sensor';
    const sensors = h.confirmed
      ? `seen by ${h.seenBy.length} of ${h.passedBy.length} ${unit}s`
      : `one ${unit} only`;
    return `<div class="hs-popup">
      <span class="hs-pop-k">${hotspots.measure === 'heat' ? 'Heat hotspot' : 'Hotspot'} ${h.rank} of ${hotspots.hotspots.length}</span>
      <b>${escapeHtml(name)}</b>
      ${
        hotspots.measure === 'heat'
          ? `<span><strong>+${h.ratio.toFixed(1)} °C</strong> hotter than the route around it · felt like ${h.peak.toFixed(0)} °C (${heatBand(h.peak).label})</span>`
          : `<span><strong>${h.ratio.toFixed(1)}×</strong> the typical level around it · peak ${Math.round(h.peak)} µg/m³</span>`
      }
      <span class="hs-pop-sub">${h.lengthM} m${when ? ` · ${when}` : ''} · ${sensors}</span>
    </div>`;
  }

  function drawHotspots() {
    hotspotLayer.clearLayers();
    if (!hotspots || !hotspotViewShown()) {
      map.removeLayer(hotspotLayer);
      return;
    }
    const heatView = hotspots.measure === 'heat';
    // Lowest rank first so the worst hotspot is drawn on top.
    const list = hotspots.hotspots.map((h, index) => ({h, index})).reverse();
    const selected = list.find((item) => item.index === selectedHotspot);
    const ordered = selected ? [...list.filter((item) => item !== selected), selected] : list;
    ordered.forEach(({h, index}) => {
      if (h.line.length < 2) return;
      const isSelected = index === selectedHotspot;
      const base = {renderer: hotspotRenderer, interactive: false, lineCap: 'round', lineJoin: 'round'} as const;
      if (isSelected) {
        L.polyline(h.line, {...base, color: '#011343', weight: 17, opacity: 0.9}).addTo(hotspotLayer);
      }
      L.polyline(h.line, {...base, color: '#ffffff', weight: 13, opacity: 1}).addTo(hotspotLayer);
      L.polyline(h.line, {
        ...base,
        color: heatView ? heatBand(h.mean).color : aqiCategory(h.mean).bar,
        weight: 8,
        opacity: 1,
        // One sensor only: dashed, so it reads as weaker evidence.
        dashArray: h.confirmed ? undefined : '10 9',
        lineCap: h.confirmed ? 'round' : 'butt',
      }).addTo(hotspotLayer);
    });
    ordered.forEach(({h, index}) => {
      const isSelected = index === selectedHotspot;
      if (index >= HOTSPOT_PIN_LIMIT && !isSelected) return;
      const size = isSelected ? 32 : 26;
      const marker = L.marker(h.pin, {
        icon: L.divIcon({
          className: 'hs-pin-icon',
          html: `<span class="hs-pin${isSelected ? ' is-selected' : ''}">${h.rank}</span>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        }),
        title: `Hotspot ${h.rank}`,
        alt: `Hotspot ${h.rank}`,
        keyboard: true,
        riseOnHover: true,
        zIndexOffset: isSelected ? 900 : 700,
      });
      marker.on('click', () => selectHotspot(index, {zoom: false, popup: true}));
      marker.addTo(hotspotLayer);
    });
    if (!map.hasLayer(hotspotLayer)) hotspotLayer.addTo(map);
  }

  function refreshHotspotViews() {
    drawHotspots();
    applyRouteColors();
    chartRef.current?.update('none');
  }

  function selectHotspot(
    index: number | null,
    options: {zoom?: boolean; popup?: boolean} = {}
  ) {
    const h = index == null ? null : hotspots?.hotspots[index];
    selectedHotspot = h ? index : null;
    if (h && !hotspotsOn) {
      setHotspotsVisible(true);
    } else {
      drawHotspots();
      chartRef.current?.update('none');
    }
    hooks.onHotspotSelect?.(selectedHotspot);
    if (!h) {
      map.closePopup();
      return;
    }
    if (options.zoom && h.line.length) {
      map.flyToBounds(L.latLngBounds(h.line).pad(0.8), {maxZoom: 16, duration: 0.8});
    }
    if (options.popup || options.zoom) {
      hotspotPopup = L.popup({className: 'hs-popup-wrap', offset: [0, -14], autoPan: !options.zoom, closeButton: true})
        .setLatLng(h.pin)
        .setContent(hotspotPopupHtml(selectedHotspot!))
        .openOn(map);
    }
  }

  function setHotspotsVisible(visible: boolean) {
    hotspotsOn = visible;
    // Temperature and humidity have no hotspots: showing them goes back to PM2.5.
    if (visible && (routeColorMode === 'temp' || routeColorMode === 'humidity')) {
      routeColorMode = 'pm';
      syncActiveHotspots();
    }
    if (!visible) map.closePopup();
    syncColorModeButtons();
    refreshHotspotViews();
    hooks.onHotspotsVisible?.(hotspotsOn);
  }

  function computeHotspots() {
    try {
      const tracks: HotspotTrack[] = sensorViews.map((view) => ({
        key: packageKey(view.session.packageName) || view.label,
        label: view.label,
        points: view.session.pts,
      }));
      const observations: HotspotObservation[] = allSpots.map((spot) => ({
        t: parseTime(spot.time),
        lat: spot.lat,
        lon: spot.lon,
        kind: spot.type,
        tags:
          spot.type === 'negative'
            ? spot.negTags
            : spot.type === 'positive'
              ? spot.posTags
              : spot.categories,
      }));
      pmHotspots = tracks.length ? findRunHotspots(tracks, observations) : null;
      const heatTracks = sensorViews
        .map((view) => ({
          key: packageKey(view.session.packageName) || view.label,
          label: view.label,
          points: heatSamplesFor(view.session.packageName)
            .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon))
            .map((s) => ({t: s.t, lat: s.lat, lon: s.lon, temp: s.temperature, hum: s.humidity})),
        }))
        .filter((track) => track.points.length >= HEAT_HOTSPOT_SETTINGS.minPoints);
      heatHotspots = heatTracks.length ? findRunHeatHotspots(heatTracks, observations) : null;
    } catch (error) {
      // Hotspots are an extra reading of the data; never let them break the run.
      console.error('[data-portal] hotspot analysis failed', error);
      pmHotspots = null;
      heatHotspots = null;
    }
    hotspots = shownColorMode() === 'heat' ? heatHotspots : pmHotspots;
    hooks.onColorMode?.(shownColorMode());
    hotspotNames = [];
    selectedHotspot = hotspotsOn && hotspots?.hotspots.length ? 0 : null;
    hooks.onHotspots?.(hotspots);
    hooks.onHotspotSelect?.(selectedHotspot);
    hooks.onHotspotsVisible?.(hotspotsOn);
    refreshHotspotViews();
  }

  /**
   * Each sensor gets its own layer group rather than one shared route, so the
   * legend can swap between them without redrawing anything.
   */
  function makeRouteLayer(session: Session) {
    const layer = L.layerGroup();
    const bounds: Array<[number, number]> = [];
    const markers: CircleMarker[] = [];

    session.pts.forEach((pt) => {
      const cat = aqiCategory(pt.pm);
      const marker = L.circleMarker([pt.lat, pt.lon], {
        radius: 5,
        // Stroke matches the fill: a contrasting outline on a 5px dot washes
        // out the AQI colour it is supposed to be communicating.
        color: cat.bar,
        weight: 1,
        fillColor: cat.bar,
        fillOpacity: 0.9,
      })
        .addTo(layer)
        .bindTooltip(`${pt.pm.toFixed(1)} µg/m³ · ${cat.label}`);
      markers.push(marker);
      bounds.push([pt.lat, pt.lon]);
    });

    const first = session.pts[0];
    const last = session.pts[session.pts.length - 1];
    const endpointIcon = (kind: string, label: string) =>
      L.divIcon({
        className: 'route-endpoint-icon',
        html: `<div class="route-endpoint ${kind}"><span class="ep-label">${label}</span><span class="ep-pin"></span><span class="ep-dot"></span></div>`,
        iconSize: [72, 42],
        iconAnchor: [36, 42],
      });
    L.marker([first.lat, first.lon], {
      icon: endpointIcon('start', 'Start'),
      interactive: false,
      zIndexOffset: 600,
    }).addTo(layer);
    L.marker([last.lat, last.lon], {
      icon: endpointIcon('finish', 'Finish'),
      interactive: false,
      zIndexOffset: 600,
    }).addTo(layer);

    return {layer, bounds, markers};
  }

  function applyRouteColors() {
    const view = sensorViews[activeSensor];
    if (!view) return;
    const mode = shownColorMode();
    const samples = heatSamplesFor(view.session.packageName);
    let tMin = Infinity;
    let tMax = -Infinity;
    let hMin = Infinity;
    let hMax = -Infinity;
    samples.forEach((sample) => {
      tMin = Math.min(tMin, sample.temperature);
      tMax = Math.max(tMax, sample.temperature);
      hMin = Math.min(hMin, sample.humidity);
      hMax = Math.max(hMax, sample.humidity);
    });

    const dim = hotspotViewShown();
    view.markers.forEach((marker, index) => {
      const pt = view.session.pts[index];
      const heat = heatAt(view.session.packageName, pt.t);
      const cat = aqiCategory(pt.pm);
      let color = dim ? HOTSPOT_DIM_COLOR : cat.bar;
      if (mode === 'temp') {
        color = heat
          ? rampColor(unitInRange(heat.temperature, tMin, tMax), TEMP_STOPS)
          : NO_HEAT_COLOR;
      } else if (mode === 'humidity') {
        color = heat
          ? rampColor(unitInRange(heat.humidity, hMin, hMax), HUM_STOPS)
          : NO_HEAT_COLOR;
      } else if (mode === 'heat') {
        color = heat ? (dim ? HOTSPOT_DIM_COLOR : heatBand(heatIndexC(heat.temperature, heat.humidity)).color) : NO_HEAT_COLOR;
      }
      marker.setStyle({
        color,
        fillColor: color,
        weight: 1,
        fillOpacity: dim ? 0.5 : mode === 'pm' || heat ? 0.9 : 0.45,
      });
      const lines = [`${pt.pm.toFixed(1)} µg/m³ · ${cat.label}`];
      if (heat) {
        const feels = heatIndexC(heat.temperature, heat.humidity);
        lines.push(`Feels like ${feels.toFixed(1)} °C · ${heatBand(feels).label}`);
        lines.push(`${heat.temperature.toFixed(1)} °C · ${heat.humidity.toFixed(0)}% humidity`);
      }
      marker.setTooltipContent(lines.join('<br>'));
    });
  }

  function syncColorModeButtons() {
    const root = $('sensorColorMode');
    if (!root) return;
    const hasHeat = activeSensorHasHeat();
    const mode = shownColorMode();
    root.querySelectorAll<HTMLButtonElement>('.sl-mode').forEach((button) => {
      const value = button.dataset.mode;
      button.disabled = value !== 'pm' && !hasHeat;
      button.classList.toggle('active', value === mode);
    });
  }

  function bindColorMode() {
    const root = $('sensorColorMode');
    if (!root || root.dataset.bound === '1') return;
    root.dataset.bound = '1';
    root.querySelectorAll<HTMLButtonElement>('.sl-mode').forEach((button) => {
      button.onclick = () => {
        const mode = button.dataset.mode;
        if (mode !== 'pm' && mode !== 'temp' && mode !== 'humidity' && mode !== 'heat') return;
        if (mode !== 'pm' && !activeSensorHasHeat()) return;
        routeColorMode = mode;
        // The hotspots follow the colouring: air for PM2.5, heat for Heat index,
        // none for temperature or humidity alone.
        syncActiveHotspots();
        syncColorModeButtons();
        refreshHotspotViews();
      };
    });
  }

  function sensorRowHtml(view: SensorView) {
    return `
        <span class="sl-dot" style="background:${view.color}"></span>
        <span class="sl-name">${escapeHtml(view.label)}</span>
        <span class="sl-count">${view.session.total.toLocaleString()}</span>`;
  }

  // The sensor list is a dropdown so a run with many AirBeams doesn't cover
  // the map: only the sensor on show is listed until it's opened.
  function setSensorListOpen(open: boolean) {
    const body = $('sensorLegendBody');
    const toggle = $('sensorPickToggle');
    if (!body || !toggle) return;
    const canOpen = open && sensorViews.length > 1;
    body.hidden = !canOpen;
    toggle.setAttribute('aria-expanded', String(canOpen));
  }

  function renderSensorLegend() {
    const panel = $('sensorLegend');
    const title = $('sensorLegendTitle');
    const body = $('sensorLegendBody');
    const toggle = $<HTMLButtonElement>('sensorPickToggle');
    if (!panel || !title || !body || !toggle) return;

    setSensorListOpen(false);
    if (!sensorViews.length) {
      panel.hidden = true;
      body.innerHTML = '';
      return;
    }

    panel.hidden = false;
    const count = sensorViews.length;
    title.textContent = count === 1 ? 'AirBeam sensor' : `Showing 1 of ${count} AirBeam sensors`;
    toggle.disabled = count === 1;
    toggle.onclick = () => setSensorListOpen(body.hidden);
    body.innerHTML = sensorViews
      .map(
        (view, i) => `
      <button type="button" class="sl-item" data-sensor="${i}" aria-pressed="false">${sensorRowHtml(view)}
      </button>`
      )
      .join('');

    body.querySelectorAll<HTMLButtonElement>('.sl-item').forEach((button) => {
      button.onclick = () => {
        setActiveSensor(Number(button.dataset.sensor));
        setSensorListOpen(false);
      };
    });
  }

  function syncSensorLegendState() {
    const body = $('sensorLegendBody');
    const current = $('sensorPickCurrent');
    if (!body) return;
    const view = sensorViews[activeSensor];
    if (current) current.innerHTML = view ? sensorRowHtml(view) : '';
    body.querySelectorAll<HTMLButtonElement>('.sl-item').forEach((button) => {
      const on = Number(button.dataset.sensor) === activeSensor;
      button.classList.toggle('active', on);
      button.setAttribute('aria-pressed', String(on));
    });
  }

  /**
   * The fixed sensors' hourly average as steps: each hour is drawn flat over
   * the part of it the run covered, so the line spans exactly the run's time
   * and does not stretch the chart's axis.
   */
  function staticChartPoints(): Array<{x: number; y: number}> {
    if (!runStatic?.window_start || !runStatic.window_end) return [];
    const from = parseTime(runStatic.window_start);
    const to = parseTime(runStatic.window_end);
    if (!isNum(from) || !isNum(to)) return [];
    const points: Array<{x: number; y: number}> = [];
    let previousEnd: number | null = null;
    for (const [label, value] of runStatic.hourly) {
      const start = parseTime(label) - HOUR_MS / 2;
      const end = start + HOUR_MS;
      if (!isNum(start) || end <= from || start >= to) continue;
      const a = Math.max(start, from);
      const b = Math.min(end, to);
      // A missing hour leaves a gap rather than a slope across it.
      if (previousEnd != null && a > previousEnd) points.push({x: (previousEnd + a) / 2, y: NaN});
      points.push({x: a, y: value}, {x: b, y: value});
      previousEnd = b;
    }
    return points;
  }

  /** The fixed sensors' hourly average for the hour containing `t`. */
  function staticAt(t: number): number | null {
    for (const [label, value] of runStatic?.hourly ?? []) {
      const start = parseTime(label) - HOUR_MS / 2;
      if (t >= start && t < start + HOUR_MS) return value;
    }
    return null;
  }

  function renderStaticCard(state: 'idle' | 'loading' | 'ready' | 'error' | 'session') {
    const value = $('kStatic');
    const sub = $('kStaticSub');
    if (!value || !sub) return;
    sub.classList.remove('warn', 'ok');
    sub.removeAttribute('title');
    const avg = runStatic?.avg_during_run ?? null;
    if (state !== 'ready' || avg == null) {
      value.innerHTML = withUnit('—', 'µg/m³');
      sub.textContent =
        state === 'loading'
          ? 'reading open sensors…'
          : state === 'error'
            ? 'open sensors unavailable'
            : state === 'session'
              ? 'organised runs only'
              : state === 'ready'
                ? `none within ${runStatic?.radius_km ?? 5} km`
                : 'open sensors nearby';
      if (state === 'ready' && runStatic?.notes.length) sub.title = runStatic.notes.join(' ');
      return;
    }
    value.innerHTML = withUnit(avg.toFixed(1), 'µg/m³');
    const count = runStatic?.sensors.filter((s) => s.avg != null).length || runStatic?.sensors.length || 0;
    const parts = [`${count} sensor${count === 1 ? '' : 's'}`];
    if (runReadingMean != null && runReadingMean > 0 && avg > 0) {
      const diff = Math.round(((runReadingMean - avg) / avg) * 100);
      parts.push(diff === 0 ? 'run the same' : `run ${diff > 0 ? '+' : ''}${diff}%`);
      sub.classList.add(diff > 0 ? 'warn' : 'ok');
    }
    sub.textContent = parts.join(' · ');
    sub.title = (runStatic?.sensors ?? [])
      .map((s) => `${s.name} (${s.network === 'openaq' ? 'OpenAQ' : 'AirQo'}, ${s.distance_km} km): ${s.avg ?? '—'} µg/m³`)
      .join('\n');
  }

  async function loadStatic(runId: number) {
    const ticket = ++staticLoad;
    runStatic = null;
    renderStaticCard('loading');
    try {
      const data = await apiFetch<RunStatic>(SCOPING.runStatic(runId), {signal, timeoutMs: 90_000});
      if (ticket !== staticLoad || signal?.aborted || mapRemoved) return;
      runStatic = data;
      renderStaticCard('ready');
      syncChartDatasets();
    } catch (error) {
      if (ticket !== staticLoad || signal?.aborted || mapRemoved) return;
      console.warn('[data-portal] open sensors near the run could not be loaded', error);
      renderStaticCard('error');
    }
  }

  function heatChartPoints(sensorIndex: number) {
    const samples = heatSamplesFor(sensorViews[sensorIndex]?.session.packageName);
    return {
      temperature: samples.map((sample) => ({x: sample.t, y: +sample.temperature.toFixed(1)})),
      heatIndex: samples.map((sample) => ({x: sample.t, y: +heatIndexC(sample.temperature, sample.humidity).toFixed(1)})),
      humidity: samples.map((sample) => ({x: sample.t, y: +sample.humidity.toFixed(1)})),
    };
  }

  function buildChartDatasets(): PortalDataset[] {
    const datasets: PortalDataset[] = chartSeries.map((series, index) => {
      const active = index === activeSensor;
      return {
        label: series.label,
        data: series.points,
        sensorIndex: index,
        metric: 'pm',
        yAxisID: 'y',
        borderColor: active ? series.color : withAlpha(series.color, 0.24),
        backgroundColor: 'transparent',
        borderWidth: active ? 2.75 : 1.25,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: series.color,
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
        tension: 0.3,
        fill: false,
        order: active ? 1 : 3,
      };
    });
    const heat = heatChartPoints(activeSensor);
    if (heat.temperature.length > 1) {
      datasets.push({
        label: 'Temperature',
        data: heat.temperature,
        sensorIndex: activeSensor,
        metric: 'temp',
        yAxisID: 'yTemp',
        borderColor: '#c2410c',
        backgroundColor: 'transparent',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: '#c2410c',
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
        tension: 0.25,
        fill: false,
        order: 0,
      });
    }
    if (heat.heatIndex.length > 1) {
      datasets.push({
        label: 'Heat index',
        data: heat.heatIndex,
        sensorIndex: activeSensor,
        metric: 'heatIndex',
        yAxisID: 'yTemp',
        borderColor: '#8B1E3F',
        backgroundColor: 'transparent',
        borderWidth: 2.25,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: '#8B1E3F',
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
        tension: 0.25,
        fill: false,
        order: 0,
      });
    }
    const fixed = staticChartPoints();
    if (fixed.length) {
      const count = runStatic?.sensors.length ?? 0;
      datasets.push({
        label: `Static sensors · ${count} within ${runStatic?.radius_km ?? 5} km (hourly avg)`,
        data: fixed,
        sensorIndex: activeSensor,
        metric: 'static',
        yAxisID: 'y',
        borderColor: STATIC_LINE,
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderDash: [6, 4],
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: STATIC_LINE,
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
        tension: 0,
        fill: false,
        order: 2,
      });
    }
    if (heat.humidity.length > 1) {
      datasets.push({
        label: 'Humidity',
        data: heat.humidity,
        sensorIndex: activeSensor,
        metric: 'humidity',
        yAxisID: 'yHum',
        borderColor: '#0f8fa5',
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderDash: [5, 4],
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: '#0f8fa5',
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
        tension: 0.25,
        fill: false,
        order: 0,
      });
    }
    return datasets;
  }

  function syncChartDatasets() {
    const chart = chartRef.current;
    if (!chart || !chartSeries.length) return;
    const heat = heatChartPoints(activeSensor);
    const showTemp = heat.temperature.length > 1;
    const showHum = heat.humidity.length > 1;
    chart.data.datasets = buildChartDatasets();
    const scales = chart.options.scales as Record<string, {display?: boolean}> | undefined;
    if (scales?.yTemp) scales.yTemp.display = showTemp;
    if (scales?.yHum) scales.yHum.display = showHum;
    const hint = $('chartHint');
    if (hint) {
      hint.textContent =
        showTemp || showHum
          ? 'PM2.5, temperature, heat index (feels like) and humidity · hover to trace on the map'
          : 'Real AirBeam data · one line per sensor · US EPA AQI bands — hover to trace on map';
    }
    chart.update('none');
  }

  function setActiveSensor(index: number) {
    if (!sensorViews.length) return;
    activeSensor = Math.max(0, Math.min(sensorViews.length - 1, index));

    sensorViews.forEach((view, i) => {
      if (i === activeSensor) runLayers.addLayer(view.layer);
      else runLayers.removeLayer(view.layer);
    });

    const view = sensorViews[activeSensor];
    const first = view.session.pts[0];
    if (first) ensureSensorMarker([first.lat, first.lon]);
    hideSensorMarker();

    const mRoute = $('mRoute');
    if (mRoute && Number.isFinite(view.session.dist)) {
      mRoute.textContent = `${(view.session.dist / 1000).toFixed(2)} km`;
    }

    // A sensor without heat data shows PM2.5, so the hotspots switch back to air.
    if (pmHotspots || heatHotspots) {
      syncActiveHotspots();
      drawHotspots();
    }
    applyRouteColors();
    syncChartDatasets();
    syncColorModeButtons();
    syncSensorLegendState();
  }

  function spotMatchesFilter(sp: Spot) {
    if (!activeCategories.size) return false;
    if (sp.type === 'neutral') return activeCategories.has(UNNTAGGED_LABEL);
    return sp.categories.some((c) => activeCategories.has(c));
  }

  function buildCategoryList(spots: Spot[]) {
    const counts: Record<string, number> = {};
    spots.forEach((sp) => {
      if (sp.type === 'neutral') {
        counts[UNNTAGGED_LABEL] = (counts[UNNTAGGED_LABEL] || 0) + 1;
      } else {
        sp.categories.forEach((c) => {
          counts[c] = (counts[c] || 0) + 1;
        });
      }
    });
    return Object.entries(counts)
      .map(([label, count]) => ({label, count}))
      .sort((a, b) => b.count - a.count);
  }

  function spotPopupHtml(sp: Spot) {
    const typeLabel =
      sp.type === 'negative'
        ? 'Negative observation'
        : sp.type === 'positive'
          ? 'Positive observation'
          : 'Observation (untagged)';
    return `
      <div class="popup-card">
        ${sp.image ? `<img src="${escapeHtml(sp.image)}" alt="observation" onerror="this.style.display='none'"/>` : ''}
        <div class="ptype ${sp.type}">${typeLabel}</div>
        ${sp.posTags.length ? `<div class="plabel" style="color:var(--green)">+ ${escapeHtml(sp.posTags.join(', '))}</div>` : ''}
        ${sp.negTags.length ? `<div class="plabel" style="color:var(--coral-deep)">− ${escapeHtml(sp.negTags.join(', '))}</div>` : ''}
        ${sp.desc ? `<div class="pnote">${escapeHtml(sp.desc)}</div>` : ''}
        ${sp.time ? `<div class="pnote" style="margin-top:4px;opacity:.65">${escapeHtml(sp.time)}</div>` : ''}
      </div>`;
  }

  function makeSpotMarker(sp: Spot) {
    // Shape = the first tag's category, colour = positive / negative / neutral.
    const icon = L.divIcon({
      className: 'feature-marker',
      html: observationIconSvg(sp.type, sp.type === 'negative' ? sp.negTags : sp.posTags, 20),
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      popupAnchor: [0, -8],
    });
    const marker = L.marker([sp.lat, sp.lon], {icon});
    // Closed until the icon is clicked; opening one closes the last.
    marker.bindPopup(spotPopupHtml(sp), {
      className: 'spot-popup',
      closeButton: true,
      maxWidth: 220,
    });
    return marker;
  }

  function applyCategoryFilter() {
    if (!spotLayer) return;
    map.closePopup();
    spotLayer.clearLayers();
    allSpots.filter(spotMatchesFilter).forEach((sp) => spotLayer!.addLayer(makeSpotMarker(sp)));
  }

  function setupMapFilter(categories: Array<{label: string; count: number}>) {
    activeCategories = new Set(categories.map((c) => c.label));
    const body = $('mapFilterBody');
    const panel = $('mapFilter');
    const toggle = $('mapFilterToggle');
    if (!body || !panel || !toggle) return;

    const allChecked = activeCategories.size === categories.length;
    body.innerHTML = `
      <label class="mf-all"><input type="checkbox" id="mfAll" ${allChecked ? 'checked' : ''}> All categories</label>
      ${categories
        .map(
          (c) => `
        <label class="mf-item${c.label === UNNTAGGED_LABEL ? ' untagged' : ''}">
          <input type="checkbox" class="mf-cb" value="${escapeHtml(c.label)}" checked>
          <span>${escapeHtml(c.label)}</span>
          <span class="mf-count">${c.count}</span>
        </label>`
        )
        .join('')}`;

    toggle.onclick = () => {
      const collapsed = panel.classList.toggle('collapsed');
      toggle.setAttribute('aria-expanded', String(!collapsed));
    };

    const syncAllCheckbox = () => {
      const cbs = body.querySelectorAll<HTMLInputElement>('.mf-cb');
      const all = body.querySelector<HTMLInputElement>('#mfAll');
      if (all) all.checked = [...cbs].every((cb) => cb.checked);
    };

    const mfAll = body.querySelector<HTMLInputElement>('#mfAll');
    if (mfAll) {
      mfAll.onchange = (e) => {
        const on = (e.target as HTMLInputElement).checked;
        body.querySelectorAll<HTMLInputElement>('.mf-cb').forEach((cb) => {
          cb.checked = on;
        });
        activeCategories = on
          ? new Set(categories.map((c) => c.label))
          : new Set();
        applyCategoryFilter();
      };
    }

    body.querySelectorAll<HTMLInputElement>('.mf-cb').forEach((cb) => {
      cb.onchange = () => {
        activeCategories = new Set(
          [...body.querySelectorAll<HTMLInputElement>('.mf-cb:checked')].map(
            (c) => c.value
          )
        );
        syncAllCheckbox();
        applyCategoryFilter();
      };
    });
  }

  function updateObsSummary(spots: Spot[]) {
    const posN = spots.filter((s) => s.type === 'positive').length;
    const negN = spots.filter((s) => s.type === 'negative').length;
    const neuN = spots.filter((s) => s.type === 'neutral').length;
    const total = spots.length;

    const kObs = $('kObs');
    const kObsSub = $('kObsSub');
    if (kObs) kObs.textContent = String(total);
    if (kObsSub) kObsSub.textContent = `${posN} pos · ${negN} neg · ${neuN} neu`;

    const denom = total || 1;
    const rPos = $('rPos');
    const rNeg = $('rNeg');
    const rNeu = $('rNeu');
    if (rPos) rPos.style.width = `${(posN / denom) * 100}%`;
    if (rNeg) rNeg.style.width = `${(negN / denom) * 100}%`;
    if (rNeu) rNeu.style.width = `${(neuN / denom) * 100}%`;
    const rPosN = $('rPosN');
    const rNegN = $('rNegN');
    const rNeuN = $('rNeuN');
    if (rPosN) rPosN.textContent = String(posN);
    if (rNegN) rNegN.textContent = String(negN);
    if (rNeuN) rNeuN.textContent = String(neuN);
  }

  function renderBreakdown(
    items: Array<{label: string; pos?: number; neg?: number; neu?: number}>
  ) {
    const sorted = items
      .map((i) => ({
        ...i,
        total: (i.pos || 0) + (i.neg || 0) + (i.neu || 0),
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 14);
    const rows = sorted
      .map(
        (i) => `
      <tr class="${i.label === UNNTAGGED_LABEL ? 'untagged-row' : ''}">
        <td class="cat" title="${escapeHtml(i.label)}">${escapeHtml(i.label)}</td>
        <td class="pos">${i.pos || ''}</td>
        <td class="neg">${i.neg || ''}</td>
        <td class="neu">${i.neu || ''}</td>
        <td class="tot">${i.total}</td>
      </tr>`
      )
      .join('');
    const issueBars = $('issueBars');
    if (issueBars) {
      issueBars.innerHTML = `<table class="cat-table">
        <thead><tr><th class="cat">Category</th><th>Pos</th><th>Neg</th><th>Neu</th><th>Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
    }
  }

  function renderSpots(spots: Spot[]) {
    allSpots = spots;
    if (spotLayer) map.removeLayer(spotLayer);
    spotLayer = L.layerGroup().addTo(map);

    const categories = buildCategoryList(spots);
    setupMapFilter(categories);
    applyCategoryFilter();
    updateObsSummary(spots);

    const cats: Record<
      string,
      {label: string; pos: number; neg: number; neu: number}
    > = {};
    spots.forEach((s) => {
      s.posTags.forEach((t) => {
        (cats[t] = cats[t] || {label: t, pos: 0, neg: 0, neu: 0}).pos++;
      });
      s.negTags.forEach((t) => {
        (cats[t] = cats[t] || {label: t, pos: 0, neg: 0, neu: 0}).neg++;
      });
    });
    const untaggedN = spots.filter((s) => s.type === 'neutral').length;
    if (untaggedN) {
      cats[UNNTAGGED_LABEL] = {
        label: UNNTAGGED_LABEL,
        pos: 0,
        neg: 0,
        neu: untaggedN,
      };
    }
    renderBreakdown(Object.values(cats));
  }

  function buildSensorSeries(sessions: Session[]): SensorSeries[] {
    return sessions.map((session, i) => ({
      label: 'AirBeam ' + (session.id || i + 1),
      color: SENSOR_COLORS[i % SENSOR_COLORS.length],
      points: session.pts.map((p) => ({x: p.t, y: +p.pm.toFixed(1)})),
    }));
  }

  const aqiBandsPlugin: Plugin = {
    id: 'aqiBands',
    beforeDatasetsDraw(chart) {
      const {
        ctx,
        chartArea: {left, right, top, bottom},
        scales: {y},
      } = chart;
      ctx.save();
      AQI_BANDS.forEach((band) => {
        if (band.min > y.max) return;
        let yTop = y.getPixelForValue(Math.min(band.max, y.max));
        let yBot = y.getPixelForValue(Math.max(band.min, y.min));
        yTop = Math.max(top, Math.min(bottom, yTop));
        yBot = Math.max(top, Math.min(bottom, yBot));
        if (yBot <= yTop) return;
        ctx.fillStyle = band.fill;
        ctx.fillRect(left, yTop, right - left, yBot - yTop);
      });
      ctx.restore();
    },
  };

  /** Hotspot windows shaded behind the lines, numbered, with the typical and 1.5× lines. */
  const hotspotPlugin: Plugin = {
    id: 'runHotspots',
    beforeDatasetsDraw(chart) {
      if (!hotspots || !hotspotViewShown()) return;
      const {ctx, chartArea, scales} = chart;
      const x = scales.x;
      if (!x) return;
      ctx.save();
      hotspots.hotspots.forEach((h, index) => {
        const box = hotspotBox(x.getPixelForValue(h.windowStart), x.getPixelForValue(h.windowEnd), chartArea);
        if (!box) return;
        const selected = index === selectedHotspot;
        ctx.fillStyle = selected ? 'rgba(243,114,46,0.16)' : 'rgba(1,19,67,0.07)';
        ctx.fillRect(box.left, chartArea.top, box.width, chartArea.bottom - chartArea.top);
        if (selected) {
          ctx.strokeStyle = HOTSPOT_SELECTED;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(box.left, chartArea.top, box.width, chartArea.bottom - chartArea.top);
        }
      });
      ctx.restore();
    },
    afterDatasetsDraw(chart) {
      if (!hotspots || !hotspotViewShown()) return;
      const {ctx, chartArea, scales} = chart;
      const x = scales.x;
      const heatView = hotspots.measure === 'heat';
      const y = heatView ? scales.yTemp : scales.y;
      if (!x || !y) return;
      ctx.save();
      const line = (value: number, color: string) => {
        if (value > y.max) return;
        const py = y.getPixelForValue(value);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(chartArea.left, py);
        ctx.lineTo(chartArea.right, py);
        ctx.stroke();
      };
      line(hotspots.typical, 'rgba(1,19,67,0.7)');
      line(heatView ? hotspots.typical + HEAT_HOTSPOT_SETTINGS.ratio : hotspots.typical * 1.5, HOTSPOT_SELECTED);
      ctx.setLineDash([]);

      // Numbered badges along the top; nudge down when two would overlap.
      const placed: Array<{x: number; y: number}> = [];
      hotspots.hotspots.forEach((h, index) => {
        if (index >= HOTSPOT_PIN_LIMIT && index !== selectedHotspot) return;
        const box = hotspotBox(x.getPixelForValue(h.windowStart), x.getPixelForValue(h.windowEnd), chartArea);
        if (!box) return;
        const cx = box.left + box.width / 2;
        let cy = chartArea.top + 11;
        while (placed.some((p) => Math.abs(p.x - cx) < 20 && Math.abs(p.y - cy) < 18)) cy += 18;
        placed.push({x: cx, y: cy});
        const selected = index === selectedHotspot;
        ctx.beginPath();
        ctx.arc(cx, cy, selected ? 10 : 8.5, 0, Math.PI * 2);
        ctx.fillStyle = selected ? HOTSPOT_SELECTED : '#011343';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${selected ? 11 : 10}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(h.rank), cx, cy + 0.5);
      });
      ctx.restore();
    },
  };

  /** The hotspot under a click on the chart, if any. */
  function hotspotAtPixel(chart: ChartType, px: number) {
    if (!hotspots || !hotspotViewShown()) return null;
    const x = chart.scales.x;
    if (!x) return null;
    for (let index = 0; index < hotspots.hotspots.length; index++) {
      const h = hotspots.hotspots[index];
      const box = hotspotBox(x.getPixelForValue(h.windowStart), x.getPixelForValue(h.windowEnd), chart.chartArea);
      if (box && px >= box.left - 2 && px <= box.left + box.width + 2) return index;
    }
    return null;
  }

  function categoryMix(values: number[]) {
    if (!values.length) return '—';
    const counts: Record<string, number> = {};
    values.forEach((v) => {
      const l = aqiCategory(v).label;
      counts[l] = (counts[l] || 0) + 1;
    });
    return AQI_BANDS.map((b) => b.label)
      .filter((l) => counts[l])
      .map(
        (l) =>
          `${l.replace(' (SG)', '')} ${Math.round((counts[l] / values.length) * 100)}%`
      )
      .join(' · ');
  }

  /** Axes and AQI bands with no series — the chart's share of the idle shell. */
  function renderEmptyChart() {
    const canvas = $('pmChart') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    chartRef.current?.destroy();
    chartSeries = [];
    chartRef.current = new Chart(ctx, {
      type: 'line',
      data: {datasets: []},
      plugins: [aqiBandsPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {legend: {display: false}, tooltip: {enabled: false}},
        scales: emptyAxisScales('Time of day'),
      },
    });
  }

  function renderPM({
    series,
    totalReadings,
    xTitle,
    sourceNote,
  }: {
    series: SensorSeries[];
    totalReadings: number;
    xTitle: string;
    sourceNote?: string;
  }) {
    chartSeries = series;

    const {meanLine, maxSpread} = crossSensorStats(series);
    const readingMean = meanLine.length
      ? meanLine.reduce((a, b) => a + b, 0) / meanLine.length
      : 0;

    let peak = -Infinity;
    let peakSensor = '';
    let min = Infinity;
    let minSensor = '';
    series.forEach((s) => {
      s.points.forEach(({y}) => {
        if (y > peak) {
          peak = y;
          peakSensor = s.label;
        }
        if (y < min) {
          min = y;
          minSensor = s.label;
        }
      });
    });
    if (!isNum(peak)) {
      peak = 0;
      peakSensor = '—';
    }
    if (!isNum(min)) {
      min = 0;
      minSensor = '—';
    }
    const cat = aqiCategory(readingMean);
    runReadingMean = meanLine.length ? readingMean : null;
    // The open sensors may have landed first; their card compares with this run.
    if (runStatic) renderStaticCard('ready');

    const datasets = buildChartDatasets();

    const canvas = $('pmChart') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    chartRef.current?.destroy();

    const config: ChartConfiguration = {
      type: 'line',
      data: {datasets},
      plugins: [aqiBandsPlugin, hotspotPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        parsing: false,
        // 'index' matched datasets by position, which only meant anything while
        // every sensor shared one label array.
        interaction: {mode: 'nearest', axis: 'x', intersect: false},
        plugins: {
          legend: {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              color: '#5f7ea6',
              font: {family: 'Inter', size: 10.5},
            },
            // Default legend behaviour hides a line, which would leave the map
            // legend and the chart disagreeing about which sensor is showing.
            onClick: (_event, item) => {
              const dataset = chartRef.current?.data.datasets[item.datasetIndex ?? -1] as
                | PortalDataset
                | undefined;
              if (dataset?.metric === 'pm') setActiveSensor(dataset.sensorIndex);
            },
          },
          tooltip: {
            backgroundColor: '#0F1B14',
            titleFont: {family: 'Space Grotesk', size: 11},
            bodyFont: {family: 'Inter', size: 12},
            callbacks: {
              title: (items) => fmtHM(Number(items[0]?.parsed.x ?? 0)),
              label: (item) => {
                const dataset = item.dataset as PortalDataset;
                const y = item.parsed.y;
                if (y == null) return `${dataset.label}: —`;
                if (dataset.metric === 'temp') return `Temperature: ${y.toFixed(1)} °C`;
                if (dataset.metric === 'humidity') return `Humidity: ${y.toFixed(0)}%`;
                if (dataset.metric === 'heatIndex') return `Heat index: ${y.toFixed(1)} °C (${heatBand(y).label})`;
                return `${dataset.label}: ${y.toFixed(1)} µg/m³`;
              },
              // The hover only resolves to one sensor now, so the other
              // sensors' readings from that moment are looked up by time.
              afterBody: (items) => {
                const item = items[0];
                const at = Number(item?.parsed.x);
                const dataset = item?.dataset as PortalDataset | undefined;
                if (!dataset || !Number.isFinite(at)) return [];
                const lines: string[] = [];
                const session = sensorViews[dataset.sensorIndex]?.session;
                if (dataset.metric !== 'pm' && session) {
                  const point = nearestByTime(session.pts, at);
                  if (point && Math.abs(point.t - at) <= TOOLTIP_MATCH_MS) {
                    lines.push(`PM2.5: ${point.pm.toFixed(1)} µg/m³`);
                  }
                }
                const heat = heatAt(session?.packageName, at);
                if (heat && dataset.metric !== 'temp') {
                  lines.push(`Temperature: ${heat.temperature.toFixed(1)} °C`);
                }
                if (heat && dataset.metric !== 'humidity') {
                  lines.push(`Humidity: ${heat.humidity.toFixed(0)}%`);
                }
                chartSeries.forEach((series, index) => {
                  if (index === dataset.sensorIndex && dataset.metric === 'pm') return;
                  const near = nearestReading(series.points, at);
                  if (!near || Math.abs(near.x - at) > TOOLTIP_MATCH_MS) return;
                  lines.push(`${series.label}: ${near.y.toFixed(1)} µg/m³`);
                });
                const fixed = dataset.metric === 'static' ? null : staticAt(at);
                if (fixed != null) lines.push(`Static sensors (hourly avg): ${fixed.toFixed(1)} µg/m³`);
                return lines;
              },
            },
          },
        },
        scales: timeAxisScales(
          xTitle,
          Math.max(CHART_Y_MAX, Math.ceil(peak / 50) * 50)
        ),
        onClick: (event) => {
          const chart = chartRef.current;
          if (!chart || event.x == null) return;
          const index = hotspotAtPixel(chart, event.x);
          if (index != null) selectHotspot(index, {zoom: true});
        },
        onHover: (_event, elements) => {
          const hit = elements?.[0];
          const dataset = chartRef.current?.data.datasets[hit?.datasetIndex ?? -1] as
            | PortalDataset
            | undefined;
          if (!hit || !dataset) return;
          if (dataset.metric === 'pm') {
            traceSensorPoint(dataset.sensorIndex, hit.index);
            return;
          }
          const at = dataset.data[hit.index]?.x;
          if (at != null) traceAtTime(dataset.sensorIndex, at);
        },
      },
    };

    chartRef.current = new Chart(ctx, config);
    canvas.addEventListener('mouseleave', hideSensorMarker);

    const kAvg = $('kAvg');
    const kPeak = $('kPeak');
    const kPeakSub = $('kPeakSub');
    const kMin = $('kMin');
    const kMinSub = $('kMinSub');
    const kSpread = $('kSpread');
    if (kAvg) kAvg.innerHTML = withUnit(readingMean.toFixed(1), 'µg/m³');
    if (kPeak) kPeak.innerHTML = withUnit(peak.toFixed(1), 'µg/m³');
    if (kPeakSub) kPeakSub.textContent = peakSensor;
    if (kMin) kMin.innerHTML = withUnit(min.toFixed(1), 'µg/m³');
    if (kMinSub) kMinSub.textContent = minSensor;
    if (kSpread) kSpread.innerHTML = withUnit(maxSpread.toFixed(1), 'µg/m³');

    const kWho = $('kWho');
    if (kWho) {
      kWho.textContent = cat.label;
      kWho.style.color = cat.text;
      kWho.style.fontSize =
        cat.label.length > 24 ? '12px' : cat.label.length > 9 ? '15px' : '20px';
    }
    const kWhoSub = $('kWhoSub');
    if (kWhoSub) kWhoSub.textContent = `avg ${readingMean.toFixed(1)} µg/m³`;

    const avgSub = $('kAvgSub');
    if (avgSub) {
      avgSub.textContent = cat.label;
      avgSub.style.color = cat.text;
    }

    const gaugeVal = $('gaugeVal');
    if (gaugeVal) {
      gaugeVal.textContent = `${readingMean.toFixed(1)} µg/m³ · ${cat.label}`;
    }
    renderGaugeScale(readingMean);

    const mExceed = $('mExceed');
    const mSensors = $('mSensors');
    const mPoints = $('mPoints');
    if (mExceed) mExceed.textContent = categoryMix(meanLine);
    if (mSensors) mSensors.textContent = `${series.length} × AirBeam 3`;
    if (mPoints) {
      mPoints.textContent =
        totalReadings.toLocaleString() + (sourceNote ? ` ${sourceNote}` : '');
    }
  }

  function renderFromProfiles(
    sessions: Session[],
    primaryIndex: number,
    readingsTotal: number
  ) {
    const series = buildSensorSeries(sessions);

    sensorViews = sessions.map((session, i) => {
      const {layer, bounds, markers} = makeRouteLayer(session);
      return {
        label: series[i].label,
        color: series[i].color,
        session,
        layer,
        bounds,
        markers,
      };
    });

    renderPM({
      series,
      totalReadings: readingsTotal,
      xTitle: 'Time of day',
      sourceNote: 'readings',
    });
    renderSensorLegend();
    setActiveSensor(primaryIndex);

    // Frame every sensor's track, not just the selected one — switching
    // sensors should never drop the route off screen.
    return sensorViews.flatMap((view) => view.bounds);
  }

  /** Back to the idle shell so a second run never inherits the first one's numbers. */
  function resetDashboard() {
    runLayers.clearLayers();
    hotspotLayer.clearLayers();
    map.removeLayer(hotspotLayer);
    hotspots = null;
    hotspotsOn = false;
    selectedHotspot = null;
    hotspotNames = [];
    hooks.onHotspots?.(null);
    hooks.onHotspotSelect?.(null);
    hooks.onHotspotsVisible?.(false);
    const heatCards = $('heatCards');
    if (heatCards) heatCards.hidden = true;
    sensorMarker = null;
    chartSeries = [];
    heatByPackage = new Map();
    staticLoad += 1; // a late answer for the previous run is dropped
    runStatic = null;
    runReadingMean = null;
    renderStaticCard('idle');
    routeColorMode = 'pm';
    pmHotspots = null;
    heatHotspots = null;
    hooks.onColorMode?.('pm');
    if (spotLayer) {
      map.removeLayer(spotLayer);
      spotLayer = null;
    }
    allSpots = [];
    activeCategories = new Set();
    sensorViews = [];
    activeSensor = 0;
    syncColorModeButtons();
    const chartHint = $('chartHint');
    if (chartHint) {
      chartHint.textContent =
        'Real AirBeam data · one line per sensor · US EPA AQI bands — hover to trace on map';
    }
    renderSensorLegend();
    map.closePopup();

    // showLoadError/showEmptyPanel replace these containers' contents; React
    // never re-renders them, so the canvas has to be put back by hand.
    const chartWrap = $('chartWrap');
    if (chartWrap && !chartWrap.querySelector('#pmChart')) {
      chartWrap.innerHTML = '<canvas id="pmChart"></canvas>';
    }
    const issueBars = $('issueBars');
    if (issueBars) issueBars.innerHTML = '';
    const mapFilterBody = $('mapFilterBody');
    if (mapFilterBody) mapFilterBody.innerHTML = '';

    (['kAvg', 'kPeak', 'kMin', 'kSpread'] as const).forEach((id) => {
      const el = $(id);
      if (el) el.innerHTML = withUnit('—', 'µg/m³');
    });
    const kWho = $('kWho');
    if (kWho) {
      kWho.textContent = '—';
      kWho.style.color = '';
      kWho.style.fontSize = '';
    }
    const kAvgSub = $('kAvgSub');
    if (kAvgSub) {
      kAvgSub.textContent = 'vs WHO 15';
      kAvgSub.style.color = '';
    }
    const textDefaults: Array<[string, string]> = [
      ['kPeakSub', 'worst segment'],
      ['kMinSub', 'cleanest segment'],
      ['kWhoSub', 'US EPA AQI'],
      ['kObs', '—'],
      ['kObsSub', 'livability features'],
      ['gaugeVal', '—'],
      ['mExceed', '—'],
      ['mSensors', '—'],
      ['mPoints', '—'],
      ['mRoute', '—'],
      ['rPosN', '0'],
      ['rNegN', '0'],
      ['rNeuN', '0'],
    ];
    textDefaults.forEach(([id, value]) => {
      const el = $(id);
      if (el) el.textContent = value;
    });
    (['rPos', 'rNeg', 'rNeu'] as const).forEach((id) => {
      const el = $(id);
      if (el) el.style.width = '33%';
    });

    renderGaugeScale(null);
    renderEmptyChart();
  }

  async function loadAirQuality(target: PortalTarget): Promise<Array<[number, number]>> {
    let stage = 'startup';
    try {
      stage = 'fetch air quality readings';
      // Every reading from every AirBeam, paged to completion — the chart,
      // route and KPIs are computed from the full record, not a sample.
      const payload =
        target.kind === 'run'
          ? await fetchAllRunReadings(target.id, {signal})
          : await fetchAllSessionReadings(target.id, {signal});
      if (signal?.aborted || mapRemoved) return [];

      stage = 'parse sensor sessions';
      const sessions = payload.sessions
        .map(sessionFromReadings)
        .filter((s): s is Session => Boolean(s));
      if (!sessions.length) {
        showEmptyPanel(
          root,
          'chartWrap',
          `No air quality readings are linked to this ${target.kind} yet.`
        );
        return [];
      }

      stage = 'render chart';
      const primaryIndex = sessions.reduce(
        (best, session, i) => (session.count > sessions[best].count ? i : best),
        0
      );
      return renderFromProfiles(sessions, primaryIndex, payload.readings_total);
    } catch (err) {
      if (signal?.aborted || mapRemoved) return [];
      console.error(`Air quality load failed (${stage}):`, err);
      showLoadError(root, 'chartWrap', {
        title: 'Air quality readings could not be loaded',
        stage,
        error: err,
        hints: loadHints(),
      });
      return [];
    }
  }

  function setHeatCard(id: string, value: string) {
    const node = $(id);
    if (node) node.textContent = value;
  }

  function indexHeat(points: HeatPointOut[]) {
    const grouped = new Map<string, HeatSample[]>();
    points.forEach((point) => {
      const key = packageKey(point.sensor_package_name);
      const t = parseTime(point.recorded_at);
      if (!key || !Number.isFinite(t)) return;
      const list = grouped.get(key) ?? [];
      list.push({t, temperature: point.temperature, humidity: point.humidity, lat: point.latitude, lon: point.longitude});
      grouped.set(key, list);
    });
    grouped.forEach((list) => list.sort((a, b) => a.t - b.t));
    heatByPackage = grouped;
  }

  async function loadHeat(runId: number) {
    const cards = $('heatCards');
    try {
      const payload = await fetchRunHeat(runId, {signal});
      if (signal?.aborted || mapRemoved || !payload.summary.has_data) return;
      indexHeat(payload.points);
      const summary = payload.summary;
      setHeatCard('heatPoints', summary.readings_count.toLocaleString());
      setHeatCard('heatHumPoints', summary.readings_count.toLocaleString());
      setHeatCard('heatMean', summary.mean_temperature == null ? '—' : `${summary.mean_temperature} °C`);
      setHeatCard('heatMin', summary.min_temperature == null ? '—' : `${summary.min_temperature} °C`);
      setHeatCard('heatMax', summary.max_temperature == null ? '—' : `${summary.max_temperature} °C`);
      setHeatCard('heatHumMean', summary.mean_humidity == null ? '—' : `${summary.mean_humidity}%`);
      setHeatCard('heatHumMin', summary.min_humidity == null ? '—' : `${summary.min_humidity}%`);
      setHeatCard('heatHumMax', summary.max_humidity == null ? '—' : `${summary.max_humidity}%`);
      // Heat index over every logger: median ("typical"), highest, and time at Extreme caution or worse.
      const indexes: number[] = [];
      let extremeMinutes = 0;
      const loggers = [...heatByPackage.values()].filter((list) => list.length);
      loggers.forEach((list) => {
        const points = list.map((sample) => ({t: sample.t, hi: heatIndexC(sample.temperature, sample.humidity)}));
        points.forEach((p) => Number.isFinite(p.hi) && indexes.push(p.hi));
        const minutes = minutesPerHeatBand(points);
        extremeMinutes += minutes.slice(2).reduce((a, b) => a + b, 0) / loggers.length;
      });
      if (indexes.length) {
        const sorted = [...indexes].sort((a, b) => a - b);
        const typical = sorted[Math.floor(sorted.length / 2)];
        setHeatCard('heatIdxTypical', `${typical.toFixed(1)} °C`);
        setHeatCard('heatIdxMax', `${sorted[sorted.length - 1].toFixed(1)} °C`);
        setHeatCard('heatIdxLevel', heatBand(typical).label);
        setHeatCard('heatIdxExtreme', sorted[sorted.length - 1] >= HEAT_EXTREME_CAUTION ? `${Math.round(extremeMinutes)} min` : 'none');
      }
      if (cards) cards.hidden = false;
      if (sensorViews.length) {
        applyRouteColors();
        syncChartDatasets();
        syncColorModeButtons();
      }
    } catch (err) {
      if (signal?.aborted || mapRemoved) return;
      console.error('Heat load failed:', err);
    }
  }

  async function loadObservations(runId: number): Promise<Array<[number, number]>> {
    let stage = 'startup';
    try {
      stage = 'fetch observations';
      const payload = await fetchAllRunObservations(runId, {signal});
      if (signal?.aborted || mapRemoved) return [];

      stage = 'parse observations';
      const spots = payload.observations
        .map(spotFromObservation)
        .filter((s): s is Spot => Boolean(s));
      if (!spots.length) {
        showEmptyPanel(
          root,
          'issueBars',
          'No app observations are linked to this run yet.'
        );
        const kObs = $('kObs');
        const kObsSub = $('kObsSub');
        if (kObs) kObs.textContent = '0';
        if (kObsSub) kObsSub.textContent = 'no observations';
        return [];
      }

      stage = 'render map markers';
      renderSpots(spots);
      return spots.map((sp) => [sp.lat, sp.lon] as [number, number]);
    } catch (err) {
      if (signal?.aborted || mapRemoved) return [];
      console.error(`Observations load failed (${stage}):`, err);
      showLoadError(root, 'issueBars', {
        title: 'Observation data could not be loaded',
        stage,
        error: err,
        hints: loadHints(),
      });
      const kObs = $('kObs');
      const kObsSub = $('kObsSub');
      if (kObs) kObs.textContent = '—';
      if (kObsSub) kObsSub.textContent = 'data unavailable';
      return [];
    }
  }

  /** A single session has no Cityzens app observations: they belong to runs. */
  function showNoObservations(): Array<[number, number]> {
    showEmptyPanel(root, 'issueBars', 'Cityzens app observations are only linked to organised runs.');
    const kObs = $('kObs');
    const kObsSub = $('kObsSub');
    if (kObs) kObs.textContent = '—';
    if (kObsSub) kObsSub.textContent = 'single session';
    return [];
  }

  async function load(target: PortalTarget) {
    if (signal?.aborted || mapRemoved) return;
    resetDashboard();

    // Observations and heat are logged per run; a lone session has readings only.
    const isRun = target.kind === 'run';
    // Not awaited: the open networks can take a while, and the run shows without them.
    if (isRun) void loadStatic(target.id);
    else renderStaticCard('session');
    const [routeBounds, spotBounds] = await Promise.all([
      loadAirQuality(target),
      isRun ? loadObservations(target.id) : showNoObservations(),
      isRun ? loadHeat(target.id) : undefined,
    ]);
    if (signal?.aborted || mapRemoved) return;

    // Needs both the readings and the observations, so it runs once both land.
    computeHotspots();

    // Frame the sensor route alone. Observations can be logged well off the
    // route, and including them zooms out far enough to lose the run itself.
    // Fall back to the observations only when there is no route to frame.
    const bounds = routeBounds.length ? routeBounds : spotBounds;
    if (!bounds.length) return;
    // Measure now: the run header and the collapsing filter rail change the
    // map's size while the data loads.
    map.invalidateSize();
    // Keep the route clear of the sensor panel (top right) and the category
    // filter (top left), unless the map is too narrow to spare the room.
    const mapWidth = map.getSize().x;
    const legend = $('sensorLegend');
    const legendWidth = legend && !legend.hidden ? legend.offsetWidth + 10 : 0;
    const right = mapWidth - legendWidth > 320 ? legendWidth : 0;
    // The zoom-in from the idle continental view is the cue that a run loaded.
    map.flyToBounds(L.latLngBounds(bounds), {
      duration: RUN_FLY_SECONDS,
      paddingTopLeft: [32, 56],
      paddingBottomRight: [32 + right, 32],
    });
  }

  bindColorMode();
  renderGaugeScale(null);
  renderEmptyChart();

  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  const onResize = () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!mapRemoved) map.invalidateSize();
    }, 150);
  };
  window.addEventListener('resize', onResize);

  const onOutsidePointer = (event: PointerEvent) => {
    const picker = root.querySelector('.sl-pick');
    if (picker && !picker.contains(event.target as Node)) setSensorListOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') setSensorListOpen(false);
  };
  document.addEventListener('pointerdown', onOutsidePointer);
  document.addEventListener('keydown', onKeyDown);

  // Leaflet needs a tick after layout to size correctly in Next.js.
  requestAnimationFrame(() => {
    if (!mapRemoved) map.invalidateSize();
  });

  return {
    load,
    reset: () => {
      if (signal?.aborted || mapRemoved) return;
      resetDashboard();
      map.flyTo(IDLE_VIEW.center, IDLE_VIEW.zoom, {duration: RUN_FLY_SECONDS});
    },
    setHotspotsVisible: (visible) => {
      if (signal?.aborted || mapRemoved) return;
      setHotspotsVisible(visible);
    },
    selectHotspot: (index, options) => {
      if (signal?.aborted || mapRemoved) return;
      selectHotspot(index, {zoom: options?.zoom, popup: options?.zoom});
    },
    setHotspotNames: (names) => {
      hotspotNames = names;
      // Names arrive one by one; refresh an open popup when its name lands.
      if (hotspotPopup?.isOpen() && selectedHotspot != null) {
        hotspotPopup.setContent(hotspotPopupHtml(selectedHotspot));
      }
    },
    destroy: () => {
      signal?.removeEventListener('abort', onAbort);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointerdown', onOutsidePointer);
      document.removeEventListener('keydown', onKeyDown);
      if (resizeTimer) clearTimeout(resizeTimer);
      chartRef.current?.destroy();
      chartRef.current = null;
      removeMap();
    },
  };
}
