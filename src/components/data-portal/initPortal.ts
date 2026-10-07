import type {Chart as ChartType, ChartConfiguration, ChartDataset, Plugin} from 'chart.js';
import type {
  CircleMarker,
  LatLngExpression,
  LatLngTuple,
  LayerGroup,
  Map as LeafletMap,
  Marker,
  MarkerClusterGroup,
} from 'leaflet';
import type {HeatPointOut, ObservationOut, SessionReadingsOut} from '@/lib/api';
import {addBasemap} from '@/lib/maps/basemap';
import {fetchAllRunObservations, fetchAllRunReadings, fetchRunHeat} from '@/lib/runs/run-data';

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
  pts: Array<{t: number; lat: number; lon: number; pm: number}>;
  track: Array<[number, number]>;
  dist: number;
  /** Points plotted: every reading with a usable position and PM2.5 value. */
  count: number;
  /** Readings the sensor recorded, including ones without a usable position. */
  total: number;
  id?: string;
  packageName: string | null;
};

type RouteColorMode = 'pm' | 'temp' | 'humidity';

type HeatSample = {
  t: number;
  temperature: number;
  humidity: number;
};

type PortalDataset = ChartDataset<'line', Array<{x: number; y: number}>> & {
  sensorIndex: number;
  metric: 'pm' | 'temp' | 'humidity';
};

type SpotMarkerOptions = {
  spotType?: Spot['type'];
  spotKey?: string;
};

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
 * Drives the dashboard after the map/chart shell is built. `loadRun` is what
 * the Submit button ultimately triggers — the portal renders empty and
 * zoomed out until then.
 */
export type DataPortalController = {
  loadRun: (runId: number) => Promise<void>;
  /** Empty the dashboard and pull the map back out to the idle view. */
  reset: () => void;
  destroy: () => void;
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
const POPUP_GROUP_M = 80;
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
function withAlpha(hex: string, alpha: number) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const int = parseInt(match[1], 16);
  return `rgba(${(int >> 16) & 255}, ${(int >> 8) & 255}, ${int & 255}, ${alpha})`;
}

const NO_HEAT_COLOR = '#b7c0cc';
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
  const name = session.sensor_name?.trim() || session.sensor_package_name?.trim();
  if (!name) return String(session.id);
  const compact = name.replace(/[^0-9a-z]/gi, '');
  return compact ? compact.slice(-4) : name;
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
    pts.push({t, lat, lon, pm});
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
  signal?: AbortSignal
): Promise<DataPortalController> {
  const noop: DataPortalController = {
    loadRun: async () => {},
    reset: () => {},
    destroy: () => {},
  };

  const L = (await import('leaflet')).default;
  await import('leaflet.markercluster');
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
  let spotClusterGroup: MarkerClusterGroup | null = null;
  let activeCategories = new Set<string>();
  let sensorViews: SensorView[] = [];
  let activeSensor = 0;
  let routeColorMode: RouteColorMode = 'pm';
  let heatByPackage = new Map<string, HeatSample[]>();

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

    view.markers.forEach((marker, index) => {
      const pt = view.session.pts[index];
      const heat = heatAt(view.session.packageName, pt.t);
      const cat = aqiCategory(pt.pm);
      let color = cat.bar;
      if (mode === 'temp') {
        color = heat
          ? rampColor(unitInRange(heat.temperature, tMin, tMax), TEMP_STOPS)
          : NO_HEAT_COLOR;
      } else if (mode === 'humidity') {
        color = heat
          ? rampColor(unitInRange(heat.humidity, hMin, hMax), HUM_STOPS)
          : NO_HEAT_COLOR;
      }
      marker.setStyle({
        color,
        fillColor: color,
        weight: 1,
        fillOpacity: mode === 'pm' || heat ? 0.9 : 0.45,
      });
      const lines = [`${pt.pm.toFixed(1)} µg/m³ · ${cat.label}`];
      if (heat) {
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
        if (mode !== 'pm' && mode !== 'temp' && mode !== 'humidity') return;
        if (mode !== 'pm' && !activeSensorHasHeat()) return;
        routeColorMode = mode;
        syncColorModeButtons();
        applyRouteColors();
      };
    });
  }

  function renderSensorLegend() {
    const panel = $('sensorLegend');
    const title = $('sensorLegendTitle');
    const body = $('sensorLegendBody');
    if (!panel || !title || !body) return;

    if (!sensorViews.length) {
      panel.hidden = true;
      body.innerHTML = '';
      return;
    }

    panel.hidden = false;
    const count = sensorViews.length;
    title.textContent = `${count} AirBeam sensor${count === 1 ? '' : 's'}`;
    body.innerHTML = sensorViews
      .map(
        (view, i) => `
      <button type="button" class="sl-item" data-sensor="${i}" aria-pressed="false">
        <span class="sl-dot" style="background:${view.color}"></span>
        <span class="sl-name">${escapeHtml(view.label)}</span>
        <span class="sl-count">${view.session.total.toLocaleString()}</span>
      </button>`
      )
      .join('');

    body.querySelectorAll<HTMLButtonElement>('.sl-item').forEach((button) => {
      button.onclick = () => setActiveSensor(Number(button.dataset.sensor));
    });
  }

  function syncSensorLegendState() {
    const body = $('sensorLegendBody');
    if (!body) return;
    body.querySelectorAll<HTMLButtonElement>('.sl-item').forEach((button) => {
      const on = Number(button.dataset.sensor) === activeSensor;
      button.classList.toggle('active', on);
      button.setAttribute('aria-pressed', String(on));
    });
  }

  function heatChartPoints(sensorIndex: number) {
    const samples = heatSamplesFor(sensorViews[sensorIndex]?.session.packageName);
    return {
      temperature: samples.map((sample) => ({x: sample.t, y: +sample.temperature.toFixed(1)})),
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
          ? 'PM2.5, temperature and humidity · hover to trace on the map'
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

  function pickDefaultPopupSpots(spots: Spot[]) {
    const ranked = [...spots].sort((a, b) => {
      const ai = a.image ? 1 : 0;
      const bi = b.image ? 1 : 0;
      if (bi !== ai) return bi - ai;
      return String(b.time).localeCompare(String(a.time));
    });
    const chosen: Spot[] = [];
    ranked.forEach((sp) => {
      const near = chosen.some(
        (c) => haversine([c.lat, c.lon], [sp.lat, sp.lon]) < POPUP_GROUP_M
      );
      if (!near) chosen.push(sp);
    });
    return chosen;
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

  function makeClusterGroup() {
    return L.markerClusterGroup({
      maxClusterRadius: 50,
      iconCreateFunction: (cluster) => {
        let pos = 0;
        let neg = 0;
        cluster.getAllChildMarkers().forEach((m) => {
          const spotType = (m.options as SpotMarkerOptions).spotType;
          if (spotType === 'negative') neg++;
          else if (spotType === 'positive') pos++;
        });
        const bg = neg > pos ? '#E8593C' : pos > neg ? '#1F5C3F' : '#6B6A5F';
        const fg = neg > pos ? '#fff' : '#C6E24E';
        const count = cluster.getChildCount();
        const size = count > 9 ? 38 : 32;
        return L.divIcon({
          html: `<div class="cluster-marker" style="width:${size}px;height:${size}px;background:${bg};color:${fg};">${count}</div>`,
          className: '',
          iconSize: [size, size],
        });
      },
    });
  }

  function makeSpotMarker(sp: Spot) {
    const icon = L.divIcon({
      className: '',
      html: `<div class="feature-marker ${sp.type}"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    const marker = L.marker([sp.lat, sp.lon], {
      icon,
      spotType: sp.type,
      spotKey: `${sp.lat.toFixed(6)},${sp.lon.toFixed(6)},${sp.time}`,
    } as L.MarkerOptions & SpotMarkerOptions);
    marker.bindPopup(spotPopupHtml(sp), {
      className: 'spot-popup',
      closeButton: true,
      maxWidth: 220,
      autoClose: false,
      closeOnClick: false,
      autoPan: false,
    });
    return marker;
  }

  function applyCategoryFilter() {
    if (!spotClusterGroup) return;
    map.closePopup();
    spotClusterGroup.clearLayers();
    const visible = allSpots.filter(spotMatchesFilter);
    const markers = visible.map((sp) => {
      const m = makeSpotMarker(sp);
      spotClusterGroup!.addLayer(m);
      return m;
    });
    const openKeys = new Set(
      pickDefaultPopupSpots(visible).map(
        (sp) => `${sp.lat.toFixed(6)},${sp.lon.toFixed(6)},${sp.time}`
      )
    );
    markers.forEach((m) => {
      const key = (m.options as SpotMarkerOptions).spotKey;
      if (key && openKeys.has(key)) m.openPopup();
    });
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
    if (spotClusterGroup) map.removeLayer(spotClusterGroup);
    spotClusterGroup = makeClusterGroup();
    map.addLayer(spotClusterGroup);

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

    const datasets = buildChartDatasets();

    const canvas = $('pmChart') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    chartRef.current?.destroy();

    const config: ChartConfiguration = {
      type: 'line',
      data: {datasets},
      plugins: [aqiBandsPlugin],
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
                  if (index === dataset.sensorIndex) return;
                  const near = nearestReading(series.points, at);
                  if (!near || Math.abs(near.x - at) > TOOLTIP_MATCH_MS) return;
                  lines.push(`${series.label}: ${near.y.toFixed(1)} µg/m³`);
                });
                return lines;
              },
            },
          },
        },
        scales: timeAxisScales(
          xTitle,
          Math.max(CHART_Y_MAX, Math.ceil(peak / 50) * 50)
        ),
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
    const heatCards = $('heatCards');
    if (heatCards) heatCards.hidden = true;
    sensorMarker = null;
    chartSeries = [];
    heatByPackage = new Map();
    routeColorMode = 'pm';
    if (spotClusterGroup) {
      map.removeLayer(spotClusterGroup);
      spotClusterGroup = null;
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

  async function loadAirQuality(runId: number): Promise<Array<[number, number]>> {
    let stage = 'startup';
    try {
      stage = 'fetch air quality readings';
      // Every reading from every AirBeam, paged to completion — the chart,
      // route and KPIs are computed from the full record, not a sample.
      const payload = await fetchAllRunReadings(runId, {signal});
      if (signal?.aborted || mapRemoved) return [];

      stage = 'parse sensor sessions';
      const sessions = payload.sessions
        .map(sessionFromReadings)
        .filter((s): s is Session => Boolean(s));
      if (!sessions.length) {
        showEmptyPanel(
          root,
          'chartWrap',
          'No air quality readings are linked to this run yet.'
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
      list.push({t, temperature: point.temperature, humidity: point.humidity});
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

  async function loadRun(runId: number) {
    if (signal?.aborted || mapRemoved) return;
    resetDashboard();

    const [routeBounds, spotBounds] = await Promise.all([
      loadAirQuality(runId),
      loadObservations(runId),
      loadHeat(runId),
    ]);
    if (signal?.aborted || mapRemoved) return;

    // Frame the sensor route alone. Observations can be logged well off the
    // route, and including them zooms out far enough to lose the run itself.
    // Fall back to the observations only when there is no route to frame.
    const bounds = routeBounds.length ? routeBounds : spotBounds;
    if (!bounds.length) return;
    // The zoom-in from the idle continental view is the cue that a run loaded.
    map.flyToBounds(L.latLngBounds(bounds).pad(0.25), {
      duration: RUN_FLY_SECONDS,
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

  // Leaflet needs a tick after layout to size correctly in Next.js.
  requestAnimationFrame(() => {
    if (!mapRemoved) map.invalidateSize();
  });

  return {
    loadRun,
    reset: () => {
      if (signal?.aborted || mapRemoved) return;
      resetDashboard();
      map.flyTo(IDLE_VIEW.center, IDLE_VIEW.zoom, {duration: RUN_FLY_SECONDS});
    },
    destroy: () => {
      signal?.removeEventListener('abort', onAbort);
      window.removeEventListener('resize', onResize);
      if (resizeTimer) clearTimeout(resizeTimer);
      chartRef.current?.destroy();
      chartRef.current = null;
      removeMap();
    },
  };
}
