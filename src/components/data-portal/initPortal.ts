import type {Chart as ChartType, ChartConfiguration, Plugin} from 'chart.js';
import type {
  LatLngExpression,
  Map as LeafletMap,
  Marker,
  MarkerClusterGroup,
} from 'leaflet';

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
  count: number;
  id?: string;
};

type SpotMarkerOptions = {
  spotType?: Spot['type'];
  spotKey?: string;
};

const AQI_BANDS: AqiBand[] = [
  {min: 0, max: 9.0, label: 'Good', fill: 'rgba(38,166,91,0.24)', bar: '#2EA35B', text: '#1F7A44'},
  {min: 9.0, max: 35.4, label: 'Moderate', fill: 'rgba(232,196,42,0.26)', bar: '#E3C42A', text: '#9C7E08'},
  {min: 35.4, max: 55.4, label: 'Unhealthy (SG)', fill: 'rgba(230,138,42,0.26)', bar: '#E68A2A', text: '#C06A15'},
  {min: 55.4, max: 125.4, label: 'Unhealthy', fill: 'rgba(220,59,42,0.26)', bar: '#DC3B2A', text: '#B42E1F'},
  {min: 125.4, max: 1e4, label: 'Very Unhealthy', fill: 'rgba(255, 0, 0,0.26)', bar: '#FF0000', text: '#6A2378'},
];

const GAUGE_MAX = 60;
const UNNTAGGED_LABEL = '(Untagged)';
const GAUGE_TICKS = [0, 9, 35, 55];
const AIRBEAM_FILES = [
  '/data/africa_clean_air_forum_pretoria_run_1968451__20260713-609362-kikvvf.csv',
];
const SPOTS_FILE = '/data/urbanbetter_spots_20260713124805.csv';
const SPOTS_FILTER = {
  datePrefix: '2026-07-13',
  minLat: -25.8,
  maxLat: -25.7,
  minLon: 28.22,
  maxLon: 28.3,
};
const MIN_ROWS = 100;
const CHART_Y_MAX = 150;
const SENSOR_COLORS = ['#E8593C', '#1F5C3F', '#3B6EA5', '#D69A2D', '#8E44AD', '#127475', '#B5651D'];
const POPUP_GROUP_M = 80;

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

function parseCSV(text: string, delim: string) {
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [] as Record<string, string>[];
  const header = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .filter((r) => r.length > 1)
    .map((r) => {
      const o: Record<string, string> = {};
      header.forEach((h, idx) => {
        o[h] = (r[idx] || '').trim();
      });
      return o;
    });
}

function parseAirCastingWide(text: string) {
  const raw: string[][] = [];
  let field = '';
  let row: string[] = [];
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      raw.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    raw.push(row);
  }

  const headerIdx = raw.findIndex((r) => (r[0] || '').trim() === 'ObjectID');
  if (headerIdx < 0) return {rows: [] as Record<string, string>[], sensorId: ''};

  let pmCol = -1;
  let sensorId = '';
  for (let i = 0; i < headerIdx; i++) {
    const cells = raw[i].map((c) => (c || '').trim());
    cells.forEach((c, idx) => {
      if (/^AirBeam3:[0-9a-f]+$/i.test(c) && !sensorId) sensorId = c.split(':')[1];
      if (/PM2\.?5/i.test(c)) pmCol = idx;
    });
  }
  const header = raw[headerIdx].map((h) => (h || '').trim());
  if (pmCol < 0) {
    pmCol = header.findIndex((h) => /^4:Measurement_Value$/i.test(h));
  }
  const latCol = header.findIndex((h) => /^Latitude$/i.test(h));
  const lonCol = header.findIndex((h) => /^Longitude$/i.test(h));
  const timeCol = header.findIndex((h) => /^Timestamp$/i.test(h));
  if (pmCol < 0 || latCol < 0 || lonCol < 0 || timeCol < 0) {
    return {rows: [] as Record<string, string>[], sensorId};
  }

  const rows: Record<string, string>[] = [];
  for (let i = headerIdx + 1; i < raw.length; i++) {
    const r = raw[i];
    if (!r || r.length < 2) continue;
    rows.push({
      latitude: (r[latCol] || '').trim(),
      longitude: (r[lonCol] || '').trim(),
      time: (r[timeCol] || '').trim(),
      pm2_5: (r[pmCol] || '').trim(),
    });
  }
  return {rows, sensorId};
}

function airbeamRowsFromText(text: string) {
  if (/Sensor_Package_Name|^\s*ObjectID,/m.test(text) && /Timestamp/i.test(text)) {
    return parseAirCastingWide(text);
  }
  return {rows: parseCSV(text, ','), sensorId: ''};
}

function shortId(file: string, fallback: string) {
  const mac = file.match(/AirBeam3[_:]([0-9a-f]+)/i);
  if (mac) return mac[1].slice(-4);
  const sess = file.match(/_(\d{6,})__/);
  if (sess) return sess[1].slice(-4);
  return fallback || '';
}

function loadHints() {
  return [
    'Confirm CSV files are available under /data/.',
    'Hard refresh with DevTools → Network → Disable cache.',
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
): Promise<() => void> {
  const L = (await import('leaflet')).default;
  await import('leaflet.markercluster');
  const {Chart} = await import('chart.js/auto');

  if (signal?.aborted) return () => {};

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

  const mapEl = $('map');
  if (!mapEl) return () => {};

  resetMapContainer(mapEl);
  if (signal?.aborted) return () => {};

  const map: LeafletMap = L.map(mapEl, {zoomControl: true, scrollWheelZoom: true});
  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 20,
    attribution: '&copy; OpenStreetMap &copy; CARTO',
  }).addTo(map);
  map.setView([-25.7513, 28.2591], 17);

  let mapRemoved = false;
  const removeMap = () => {
    if (mapRemoved) return;
    mapRemoved = true;
    map.remove();
  };

  // Tear down as soon as React unmounts / Strict Mode remounts — don't wait
  // for CSV fetches to finish, or the next init will hit this container.
  const onAbort = () => removeMap();
  signal?.addEventListener('abort', onAbort);

  if (signal?.aborted) {
    signal.removeEventListener('abort', onAbort);
    removeMap();
    return () => {};
  }

  const sensorPingIcon = L.divIcon({
    className: '',
    html: `<div class="sensor-ping"></div>`,
    iconSize: [14, 14],
  });
  let denseTrack: Array<[number, number] | null> = [];
  let sensorMarker: Marker | null = null;
  let chartPointCount = 0;
  // Object holder so TS tracks mutations from nested async loaders.
  const chartRef: {current: ChartType | null} = {current: null};
  let allSpots: Spot[] = [];
  let spotClusterGroup: MarkerClusterGroup | null = null;
  let activeCategories = new Set<string>();

  function setupHover(track: Array<[number, number] | null>) {
    denseTrack = track;
    if (!sensorMarker && track.length && track[0]) {
      sensorMarker = L.marker(track[0] as LatLngExpression, {
        icon: sensorPingIcon,
        interactive: false,
      }).addTo(map);
      sensorMarker.setOpacity(0);
    }
  }

  function moveSensorMarkerTo(index: number) {
    if (!sensorMarker || !denseTrack.length) return;
    let di = index;
    if (denseTrack.length !== chartPointCount) {
      di = Math.round(
        (index / Math.max(1, chartPointCount - 1)) * (denseTrack.length - 1)
      );
    }
    di = Math.max(0, Math.min(denseTrack.length - 1, di));
    if (denseTrack[di]) {
      sensorMarker.setLatLng(denseTrack[di] as LatLngExpression);
      sensorMarker.setOpacity(1);
    }
  }

  function hideSensorMarker() {
    if (sensorMarker) sensorMarker.setOpacity(0);
  }

  function drawRoute(
    routePoints: Array<{lat: number; lon: number; pm: number}>,
    distMeters: number
  ) {
    if (!routePoints?.length) return;

    const bounds: Array<[number, number]> = [];
    routePoints.forEach((pt) => {
      const cat = aqiCategory(pt.pm);
      L.circleMarker([pt.lat, pt.lon], {
        radius: 5,
        color: '#fff',
        weight: 1,
        fillColor: cat.bar,
        fillOpacity: 0.9,
      })
        .addTo(map)
        .bindTooltip(`${pt.pm.toFixed(1)} µg/m³ · ${cat.label}`);
      bounds.push([pt.lat, pt.lon]);
    });

    const first = routePoints[0];
    const last = routePoints[routePoints.length - 1];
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
    }).addTo(map);
    L.marker([last.lat, last.lon], {
      icon: endpointIcon('finish', 'Finish'),
      interactive: false,
      zIndexOffset: 600,
    }).addTo(map);

    map.fitBounds(L.latLngBounds(bounds).pad(0.25));
    const mRoute = $('mRoute');
    if (Number.isFinite(distMeters) && mRoute) {
      mRoute.textContent = `${(distMeters / 1000).toFixed(2)} km`;
    }
  }

  function pickImage(spot: Record<string, string>) {
    if (spot.IMAGE && /^https?:/.test(spot.IMAGE)) return spot.IMAGE;
    if (spot.IMAGE_ON_THE_MOVE && /^https?:/.test(spot.IMAGE_ON_THE_MOVE)) {
      return spot.IMAGE_ON_THE_MOVE;
    }
    for (const k of Object.keys(spot)) {
      if (k.startsWith('MEDIA_') && /^https?:\/\/dl\.spotteron/.test(spot[k])) {
        return spot[k];
      }
    }
    return '';
  }

  const splitTags = (v: string) =>
    (v || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

  function normalizeSpot(s: Record<string, string>): Spot | null {
    const lat = +s.LATITUDE;
    const lon = +s.LONGITUDE;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon)) return null;
    const posTags = splitTags(s.POSITIVE_FEATURES_SPOT).map(titleCase);
    const negTags = splitTags(s.NEGATIVE_FEATURES_SPOT).map(titleCase);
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
      image: pickImage(s),
      desc: s.DESCRIPTION || '',
      time: s.SPOTTED_AT || '',
    };
  }

  function spotInActivation(sp: Spot) {
    const {datePrefix, minLat, maxLat, minLon, maxLon} = SPOTS_FILTER;
    if (datePrefix) {
      const when = sp.time || '';
      if (!String(when).startsWith(datePrefix)) return false;
    }
    if (Number.isFinite(minLat) && sp.lat < minLat) return false;
    if (Number.isFinite(maxLat) && sp.lat > maxLat) return false;
    if (Number.isFinite(minLon) && sp.lon < minLon) return false;
    if (Number.isFinite(maxLon) && sp.lon > maxLon) return false;
    return true;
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

  function parseSession(rows: Record<string, string>[]): Session | null {
    const pts: Session['pts'] = [];
    for (const r of rows) {
      const lat = +r.latitude;
      const lon = +r.longitude;
      const pm = +r.pm2_5;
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
    return {pts, track, dist, count: pts.length};
  }

  function fillCoordNulls(a: Array<[number, number] | null>) {
    const first = a.findIndex((x) => x);
    if (first < 0) return;
    for (let i = 0; i < first; i++) a[i] = a[first];
    let last = first;
    for (let i = first + 1; i < a.length; i++) {
      if (a[i]) last = i;
      else a[i] = a[last];
    }
  }

  function buildTimeSeries(sessions: Session[], primary: Session) {
    const timeSet = new Set<number>();
    sessions.forEach((s) => s.pts.forEach((p) => timeSet.add(p.t)));
    const times = [...timeSet].sort((a, b) => a - b);
    const labels = times.map(fmtHM);

    const series = sessions.map((s, i) => {
      const byT = new Map(s.pts.map((p) => [p.t, p.pm]));
      return {
        label: 'AirBeam ' + (s.id || i + 1),
        data: times.map((t) => (byT.has(t) ? +(+byT.get(t)!).toFixed(1) : null)),
        color: SENSOR_COLORS[i % SENSOR_COLORS.length],
      };
    });

    const byTPrimary = new Map(primary.pts.map((p) => [p.t, p]));
    const coordTrack: Array<[number, number] | null> = times.map((t) => {
      const p = byTPrimary.get(t);
      return p ? [p.lat, p.lon] : null;
    });
    fillCoordNulls(coordTrack);

    const routePoints = primary.pts.map((p) => ({
      lat: p.lat,
      lon: p.lon,
      pm: p.pm,
    }));

    return {labels, series, coordTrack, routePoints};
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

  function renderPM({
    labels,
    series,
    totalReadings,
    xTitle,
    sourceNote,
  }: {
    labels: string[];
    series: Array<{label: string; data: Array<number | null>; color: string}>;
    totalReadings: number;
    xTitle: string;
    sourceNote?: string;
  }) {
    chartPointCount = labels.length;

    const meanLine: number[] = [];
    let maxSpread = 0;
    for (let b = 0; b < labels.length; b++) {
      const vals = series.map((s) => s.data[b]).filter(isNum);
      if (!vals.length) continue;
      meanLine.push(vals.reduce((a, c) => a + c, 0) / vals.length);
      if (vals.length > 1) {
        maxSpread = Math.max(maxSpread, Math.max(...vals) - Math.min(...vals));
      }
    }
    const readingMean = meanLine.length
      ? meanLine.reduce((a, b) => a + b, 0) / meanLine.length
      : 0;

    let peak = -Infinity;
    let peakSensor = '';
    let min = Infinity;
    let minSensor = '';
    series.forEach((s) => {
      s.data.forEach((v) => {
        if (!isNum(v)) return;
        if (v > peak) {
          peak = v;
          peakSensor = s.label;
        }
        if (v < min) {
          min = v;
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

    const datasets = series.map((s) => ({
      label: s.label,
      data: s.data,
      borderColor: s.color,
      backgroundColor: 'transparent',
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointHoverBackgroundColor: s.color,
      pointHoverBorderColor: '#fff',
      pointHoverBorderWidth: 2,
      tension: 0.3,
      spanGaps: false,
      fill: false,
    }));

    const canvas = $('pmChart') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    chartRef.current?.destroy();

    const config: ChartConfiguration = {
      type: 'line',
      data: {labels, datasets},
      plugins: [aqiBandsPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {mode: 'index', intersect: false},
        plugins: {
          legend: {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              font: {family: 'Inter', size: 10.5},
            },
          },
          tooltip: {
            backgroundColor: '#0F1B14',
            titleFont: {family: 'Space Grotesk', size: 11},
            bodyFont: {family: 'Inter', size: 12},
            callbacks: {
              title: (items) => String(items[0]?.label ?? ''),
              label: (item) => {
                const v = item.raw;
                return `${item.dataset.label}: ${isNum(v) ? v.toFixed(1) : '—'} µg/m³`;
              },
            },
          },
        },
        scales: {
          x: {
            display: true,
            grid: {display: false},
            title: {display: true, text: xTitle, font: {size: 10.5}},
            ticks: {maxTicksLimit: 10, autoSkip: true, font: {size: 10}},
          },
          y: {
            display: true,
            min: 0,
            max: CHART_Y_MAX,
            grid: {color: '#ECEAE1'},
            title: {display: true, text: 'PM2.5 (µg/m³)', font: {size: 10.5}},
            ticks: {font: {size: 10}},
          },
        },
        onHover: (_event, elements) => {
          if (elements && elements.length > 0) moveSensorMarkerTo(elements[0].index);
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
      kWho.style.fontSize = cat.label.length > 9 ? '15px' : '20px';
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
    const scale = $('gaugeScale');
    if (scale) {
      const segs = AQI_BANDS.filter((b) => b.min < GAUGE_MAX)
        .map((b) => {
          const w = ((Math.min(b.max, GAUGE_MAX) - b.min) / GAUGE_MAX) * 100;
          return `<span class="g-seg" style="width:${w}%;background:${b.bar}" title="${b.label}"></span>`;
        })
        .join('');
      const pointerLeft = (Math.min(readingMean, GAUGE_MAX) / GAUGE_MAX) * 100;
      scale.innerHTML =
        segs + `<span class="g-pointer" style="left:${pointerLeft}%"></span>`;
    }
    renderGaugeAxis();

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

  function renderFromProfiles(sessions: Session[], primary: Session) {
    const {labels, series, coordTrack, routePoints} = buildTimeSeries(
      sessions,
      primary
    );
    drawRoute(routePoints, primary.dist);
    setupHover(coordTrack);
    renderPM({
      labels,
      series,
      totalReadings: sessions.reduce((a, s) => a + s.count, 0),
      xTitle: 'Time of day',
      sourceNote: 'readings',
    });
  }

  async function loadAirbeam() {
    let stage = 'startup';
    try {
      stage = 'fetch CSV files';
      const results = await Promise.all(
        AIRBEAM_FILES.map(async (path) => {
          const res = await fetch(path, {signal});
          if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
          return {path, text: await res.text()};
        })
      );

      stage = 'parse sensor sessions';
      const sessions: Session[] = [];
      const skipped: string[] = [];
      results.forEach(({path, text}, i) => {
        const {rows, sensorId} = airbeamRowsFromText(text);
        if (rows.length < MIN_ROWS) {
          skipped.push(
            `${path.split('/').pop()} (${rows.length} rows, need ${MIN_ROWS}+)`
          );
          return;
        }
        const s = parseSession(rows);
        if (s) {
          s.id = shortId(
            path,
            sensorId ? sensorId.slice(-4) : String(i + 1)
          );
          sessions.push(s);
        } else {
          skipped.push(
            `${path.split('/').pop()} (could not parse GPS/PM2.5/time)`
          );
        }
      });
      if (!sessions.length) {
        throw new Error(
          'No usable sensor sessions.\n' +
            `Skipped: ${skipped.join('; ') || 'none'}\n` +
            `Expected at least one file with ${MIN_ROWS}+ rows in data/`
        );
      }

      if (signal?.aborted || mapRemoved) return;

      stage = 'render chart';
      const primary = sessions.reduce((a, b) => (b.count > a.count ? b : a));
      renderFromProfiles(sessions, primary);
    } catch (err) {
      if (signal?.aborted || mapRemoved) return;
      console.error(`AirBeam load failed (${stage}):`, err);
      showLoadError(root, 'chartWrap', {
        title: 'AirBeam sensor data could not be loaded',
        stage,
        error: err,
        hints: loadHints(),
      });
    }
  }

  async function loadSpots() {
    let stage = 'startup';
    try {
      stage = 'fetch spots CSV';
      const res = await fetch(SPOTS_FILE, {signal});
      if (!res.ok) throw new Error(`${SPOTS_FILE} returned HTTP ${res.status}`);

      stage = 'parse observations';
      const spots = parseCSV(await res.text(), ';')
        .map(normalizeSpot)
        .filter((s): s is Spot => Boolean(s))
        .filter(spotInActivation);
      if (!spots.length) {
        throw new Error(
          'No valid observations found for this activation (check SPOTS_FILTER).'
        );
      }

      if (signal?.aborted || mapRemoved) return;

      stage = 'render map markers';
      renderSpots(spots);
    } catch (err) {
      if (signal?.aborted || mapRemoved) return;
      console.error(`Spots load failed (${stage}):`, err);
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
    }
  }

  await Promise.all([loadAirbeam(), loadSpots()]);

  if (signal?.aborted) {
    signal.removeEventListener('abort', onAbort);
    chartRef.current?.destroy();
    chartRef.current = null;
    removeMap();
    return () => {};
  }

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

  return () => {
    signal?.removeEventListener('abort', onAbort);
    window.removeEventListener('resize', onResize);
    if (resizeTimer) clearTimeout(resizeTimer);
    chartRef.current?.destroy();
    chartRef.current = null;
    removeMap();
  };
}
