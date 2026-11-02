/**
 * Numbers and checks for the Generate Report page (one run and 2–4 runs).
 * Everything here is computed from the same data the compare view loads
 * (`loadCompareRun`), so the report, the run page and the compare page agree.
 */
import {pm25Band, PM25_BANDS} from '@/lib/aqi';
import type {PortalRunOption} from '@/data/portal-runs';
import {WHO_PM25_24H, type CompareRunData, type SensorTrack} from '@/lib/runs/compare-data';
import type {Hotspot} from '@/lib/runs/hotspots';

/** Readings carry wall-clock time parsed as UTC (see compare-data), so read them back the same way. */
export const clock = (t: number) => (Number.isFinite(t) ? new Date(t).toISOString().slice(11, 16) : '');

export const kmText = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

export type PmSummary = {
  mean: number;
  median: number;
  p95: number;
  max: number;
  count: number;
  /** Share of readings per PM2.5 band, same order as PM25_BANDS (0–100). */
  mix: number[];
  /** Share of readings above the WHO 24-hour guideline (0–100). */
  aboveWho: number;
};

function quantile(sorted: number[], q: number) {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];
}

function median(values: number[]) {
  if (!values.length) return Number.NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function summarise(values: number[]): PmSummary | null {
  const clean = values.filter((v) => Number.isFinite(v) && v > 0);
  if (!clean.length) return null;
  const sorted = [...clean].sort((a, b) => a - b);
  const counts = PM25_BANDS.map(() => 0);
  let sum = 0;
  let above = 0;
  for (const v of sorted) {
    sum += v;
    if (v > WHO_PM25_24H) above += 1;
    counts[PM25_BANDS.indexOf(pm25Band(v))] += 1;
  }
  return {
    mean: sum / sorted.length,
    median: quantile(sorted, 0.5),
    p95: quantile(sorted, 0.95),
    max: sorted[sorted.length - 1],
    count: sorted.length,
    mix: counts.map((c) => (100 * c) / sorted.length),
    aboveWho: (100 * above) / sorted.length,
  };
}

export const sensorSummary = (sensor: SensorTrack) => summarise(sensor.points.map((p) => p.pm));

export const runSummary = (data: CompareRunData) => summarise(data.sensors.flatMap((s) => s.points.map((p) => p.pm)));

/** The single highest reading of the run, with its time. */
export function runPeak(data: CompareRunData): {pm: number; t: number; sensor: string} | null {
  let best: {pm: number; t: number; sensor: string} | null = null;
  for (const sensor of data.sensors) {
    for (const p of sensor.points) {
      if (!best || p.pm > best.pm) best = {pm: p.pm, t: p.t, sensor: sensor.name};
    }
  }
  return best;
}

/** First and last reading of the run (any sensor). */
export function runWindow(data: CompareRunData): {start: number; end: number} | null {
  let start = Infinity;
  let end = -Infinity;
  for (const sensor of data.sensors) {
    const first = sensor.points[0];
    const last = sensor.points[sensor.points.length - 1];
    if (first && first.t < start) start = first.t;
    if (last && last.t > end) end = last.t;
  }
  return Number.isFinite(start) && Number.isFinite(end) ? {start, end} : null;
}

/** Medians of `binMs`-long bins, placed at the bin centre. */
export function binMedians(points: Array<{t: number; pm: number}>, binMs: number): Array<{t: number; v: number}> {
  const groups = new Map<number, number[]>();
  for (const p of points) {
    const bin = Math.floor(p.t / binMs);
    const list = groups.get(bin);
    if (list) list.push(p.pm);
    else groups.set(bin, [p.pm]);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([bin, values]) => ({t: bin * binMs + binMs / 2, v: median(values)}));
}

/** The sensor the hotspot route follows, or the one with most readings. */
export function backboneSensor(data: CompareRunData): SensorTrack | null {
  const key = data.hotspots?.backboneKey;
  return data.sensors.find((s) => s.key === key) ?? data.sensors[0] ?? null;
}

export type PartOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export function partOfDay(t: number): PartOfDay {
  const hour = new Date(t).getUTCHours();
  if (hour < 5) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

/* ---------- distances ---------- */

const RAD = Math.PI / 180;

export function metres(aLat: number, aLon: number, bLat: number, bLon: number) {
  const x = (bLon - aLon) * RAD * Math.cos(((aLat + bLat) / 2) * RAD);
  const y = (bLat - aLat) * RAD;
  return Math.hypot(x, y) * 6_371_000;
}

type LatLon = {lat: number; lon: number};

/** Grid lookup: is there a point within `maxM` of (lat, lon)? Cells are ~110 m. */
function pointGrid<T extends LatLon>(points: T[]) {
  const cell = 0.001;
  const grid = new Map<string, T[]>();
  const keyOf = (lat: number, lon: number) => `${Math.floor(lat / cell)}:${Math.floor(lon / cell)}`;
  for (const p of points) {
    const k = keyOf(p.lat, p.lon);
    const list = grid.get(k);
    if (list) list.push(p);
    else grid.set(k, [p]);
  }
  return (lat: number, lon: number, maxM: number): {point: T; distance: number} | null => {
    const gy = Math.floor(lat / cell);
    const gx = Math.floor(lon / cell);
    let best: T | null = null;
    let bestDist = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const p of grid.get(`${gy + dy}:${gx + dx}`) ?? []) {
          const d = metres(p.lat, p.lon, lat, lon);
          if (d < bestDist) {
            bestDist = d;
            best = p;
          }
        }
      }
    }
    return best && bestDist <= maxM ? {point: best, distance: bestDist} : null;
  };
}

function located(sensor: SensorTrack): LatLon[] {
  const out: LatLon[] = [];
  for (const p of sensor.points) if (p.lat != null && p.lon != null) out.push({lat: p.lat, lon: p.lon});
  return out;
}

/** Points at least `stepM` apart, dropping GPS jumps (> 10 m/s). */
function thinTrack(sensor: SensorTrack, stepM = 10): Array<LatLon & {d: number}> {
  const out: Array<LatLon & {d: number}> = [];
  let lastT = 0;
  for (const p of sensor.points) {
    if (p.lat == null || p.lon == null) continue;
    const prev = out[out.length - 1];
    if (!prev) {
      out.push({lat: p.lat, lon: p.lon, d: 0});
      lastT = p.t;
      continue;
    }
    const step = metres(prev.lat, prev.lon, p.lat, p.lon);
    const dt = Math.max(1, (p.t - lastT) / 1000);
    if (step / dt > 10) continue;
    if (step < stepM) continue;
    out.push({lat: p.lat, lon: p.lon, d: prev.d + step});
    lastT = p.t;
  }
  return out;
}

/** Metres of `a`'s route that lie within `maxM` of any of `b`'s sensors. */
export function sharedRouteM(a: CompareRunData, b: CompareRunData, maxM = 50): number {
  const route = backboneSensor(a);
  if (!route) return 0;
  const vertices = thinTrack(route);
  const near = pointGrid(b.sensors.flatMap(located));
  let shared = 0;
  let prevNear = false;
  for (let i = 0; i < vertices.length; i++) {
    const isNear = near(vertices[i].lat, vertices[i].lon, maxM) != null;
    if (i && isNear && prevNear) shared += vertices[i].d - vertices[i - 1].d;
    prevNear = isNear;
  }
  return shared;
}

/** Runs sharing at least `minM` of route with the run that overlaps most others. */
export function sharedRouteGroup(runs: CompareRunData[], minM = 1000): {ref: CompareRunData; members: CompareRunData[]} | null {
  let best: {ref: CompareRunData; members: CompareRunData[]; total: number} | null = null;
  for (const ref of runs) {
    const members = [ref];
    let total = 0;
    for (const other of runs) {
      if (other === ref) continue;
      const shared = sharedRouteM(ref, other);
      if (shared >= minM) {
        members.push(other);
        total += shared;
      }
    }
    if (members.length > 1 && (!best || members.length > best.members.length || total > best.total)) {
      best = {ref, members, total};
    }
  }
  return best ? {ref: best.ref, members: best.members} : null;
}

export type AlongRoute = {
  lengthM: number;
  pieceM: number;
  /** Median PM2.5 per piece of the reference route, per run (null where the run has no readings). */
  series: Array<{runId: number; values: Array<number | null>}>;
};

/** PM2.5 along the reference run's route, km by km, for every run that walked it. */
export function alongRoute(ref: CompareRunData, runs: CompareRunData[], pieceM = 100): AlongRoute | null {
  const route = backboneSensor(ref);
  if (!route) return null;
  const vertices = thinTrack(route);
  if (vertices.length < 2) return null;
  const lengthM = vertices[vertices.length - 1].d;
  const pieces = Math.max(1, Math.ceil(lengthM / pieceM));
  const nearest = pointGrid(vertices);
  const series = runs.map((run) => {
    const groups: number[][] = Array.from({length: pieces}, () => []);
    for (const sensor of run.sensors) {
      for (const p of sensor.points) {
        if (p.lat == null || p.lon == null) continue;
        const hit = nearest(p.lat, p.lon, 30);
        if (!hit) continue;
        groups[Math.min(pieces - 1, Math.floor(hit.point.d / pieceM))].push(p.pm);
      }
    }
    return {runId: run.runId, values: groups.map((g) => (g.length >= 3 ? median(g) : null))};
  });
  return {lengthM, pieceM, series};
}

/* ---------- data checks ---------- */

export type DataCheck = {
  /** Message key under `Dashboard.report.checks`. */
  key:
    | 'listedTime'
    | 'listedDistance'
    | 'sessions'
    | 'stoppedEarly'
    | 'missingReadings'
    | 'fewGps'
    | 'skipped'
    | 'offRoute'
    | 'noHeat'
    | 'singleSensor';
  values: Record<string, string | number>;
  /** Set when the note is about one sensor (shown on that sensor's card too). */
  sensorKey?: string;
};

function hhmmMinutes(value: string | null | undefined): number | null {
  const match = value?.match(/(\d{1,2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Distinct ~11 m cells a sensor's GPS visited. */
function gpsCells(sensor: SensorTrack): number {
  const cells = new Set<string>();
  for (const p of sensor.points) {
    if (p.lat == null || p.lon == null) continue;
    cells.add(`${Math.round(p.lat * 10_000)}:${Math.round(p.lon * 10_000)}`);
  }
  return cells.size;
}

/** Times the GPS position jumped more than 50 m between two fixes. */
function gpsJumps(sensor: SensorTrack): number {
  let jumps = 0;
  let prev: {lat: number; lon: number} | null = null;
  for (const p of sensor.points) {
    if (p.lat == null || p.lon == null) continue;
    if (prev && metres(prev.lat, prev.lon, p.lat, p.lon) > 50) jumps += 1;
    prev = {lat: p.lat, lon: p.lon};
  }
  return jumps;
}

export function runDataChecks(run: Pick<PortalRunOption, 'startingTime' | 'distanceKm'>, data: CompareRunData): DataCheck[] {
  const checks: DataCheck[] = [];
  const window = runWindow(data);

  const listed = hhmmMinutes(run.startingTime);
  if (window && listed != null) {
    const start = new Date(window.start);
    const actual = start.getUTCHours() * 60 + start.getUTCMinutes();
    if (Math.abs(actual - listed) > 30) {
      checks.push({
        key: 'listedTime',
        values: {listed: run.startingTime!.slice(0, 5), from: clock(window.start), to: clock(window.end)},
      });
    }
  }

  const routeM = data.hotspots?.routeM;
  if (run.distanceKm && routeM) {
    const recorded = routeM / 1000;
    const diff = Math.abs(recorded - run.distanceKm);
    if (diff > 0.5 && diff / Math.max(recorded, run.distanceKm) > 0.25) {
      checks.push({key: 'listedDistance', values: {listed: run.distanceKm, recorded: recorded.toFixed(1)}});
    }
  }

  const backbone = backboneSensor(data);
  const backboneCells = backbone ? gpsCells(backbone) : 0;
  const skipped = new Set((data.hotspots?.skipped ?? []).map((s) => s.key));
  for (const skip of data.hotspots?.skipped ?? []) {
    checks.push({key: 'skipped', values: {sensor: skip.label, reason: skip.reason}, sensorKey: skip.key});
  }
  for (const sensor of data.sensors) {
    const last = sensor.points[sensor.points.length - 1];
    if (sensor.sessions > 1) {
      checks.push({key: 'sessions', values: {sensor: sensor.name, sessions: sensor.sessions}, sensorKey: sensor.key});
    }
    if (window && last && window.end - last.t > 10 * 60_000) {
      checks.push({key: 'stoppedEarly', values: {sensor: sensor.name, time: clock(last.t)}, sensorKey: sensor.key});
    }
    if (sensor.readings > 0 && sensor.stored < sensor.readings * 0.95) {
      checks.push({
        key: 'missingReadings',
        values: {sensor: sensor.name, stored: sensor.stored.toLocaleString(), reported: sensor.readings.toLocaleString()},
        sensorKey: sensor.key,
      });
    }
    const locatedCount = sensor.points.filter((p) => p.lat != null).length;
    // A GPS that sticks and then jumps: few distinct positions, or repeated big leaps.
    const fewPositions = backboneCells >= 40 && gpsCells(sensor) < backboneCells * 0.25;
    if (sensor !== backbone && !skipped.has(sensor.key) && locatedCount >= 200 && (fewPositions || gpsJumps(sensor) >= 5)) {
      checks.push({key: 'fewGps', values: {sensor: sensor.name}, sensorKey: sensor.key});
    }
  }

  const obs = data.observations.points;
  if (obs.length) {
    const near = pointGrid(data.sensors.flatMap(located));
    const off = obs.filter((o) => near(o.lat, o.lon, 150) == null).length;
    if (off > 0) checks.push({key: 'offRoute', values: {count: off, total: data.observations.total}});
  }

  if (!data.heat.has_data) checks.push({key: 'noHeat', values: {}});
  if (data.sensors.length === 1 && (data.hotspots?.hotspots.length ?? 0) > 0) {
    checks.push({key: 'singleSensor', values: {}});
  }
  return checks;
}

/** Pairs of runs that show (mostly) the same observations. */
export function sharedObservations(runs: CompareRunData[]): Array<{a: number; b: number; count: number}> {
  const out: Array<{a: number; b: number; count: number}> = [];
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const a = new Set(runs[i].observations.ids);
      const common = runs[j].observations.ids.filter((id) => a.has(id)).length;
      const smaller = Math.min(a.size, runs[j].observations.ids.length);
      if (common >= 3 && common >= smaller * 0.5) out.push({a: runs[i].runId, b: runs[j].runId, count: common});
    }
  }
  return out;
}

/* ---------- hotspots and observations ---------- */

/** Observations (with photos) logged at a hotspot. */
export function hotspotObservations(data: CompareRunData, hotspot: Hotspot) {
  return data.observations.points.filter((o) =>
    hotspot.observations.some((h) => h.lat === o.lat && h.lon === o.lon && (h.t === o.t || (Number.isNaN(h.t) && Number.isNaN(o.t)))),
  );
}

/** Tag counts, most first: `[["Built hazards", 12], …]`. */
export function tagCounts(items: Array<{tags: string[]; kind: string}>, kind?: string): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (kind && item.kind !== kind) continue;
    for (const tag of item.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

export const sortedTags = (record: Record<string, number>): Array<[string, number]> =>
  Object.entries(record).sort((a, b) => b[1] - a[1]);
