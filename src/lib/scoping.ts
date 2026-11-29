/**
 * Data portal Scoping view: open, fixed sensors around a hub city (OpenAQ and
 * AirQo, read by the backend), and the sums the view shows. Everything below
 * the fetch is plain functions over the daily series, so changing the period
 * or the networks never calls the API again.
 */
import {apiFetch, SCOPING} from '@/lib/api';

export type ScopingNetworkKey = 'openaq' | 'airqo';

export type ScopingCity = {key: string; name: string; country: string; lat: number; lon: number; zoom: number};
export type ScopingNetwork = {key: ScopingNetworkKey; name: string; sensors: number; note: string | null};
export type ScopingSensor = {
  id: string;
  network: ScopingNetworkKey;
  name: string;
  lat: number;
  lon: number;
  kind: 'reference' | 'low-cost';
  provider: string;
  last_seen: string | null;
  /** [ISO date, daily mean PM2.5], oldest first. */
  days: Array<[string, number]>;
};
export type ScopingRun = {id: number; name: string | null; date: string | null; public_slug: string; path: Array<[number, number]>};
export type ScopingCityData = {
  city: ScopingCity;
  generated_at: string;
  networks: ScopingNetwork[];
  sensors: ScopingSensor[];
  runs: ScopingRun[];
};

/** WHO 2021 24-hour guideline for PM2.5, µg/m³. */
export const WHO_DAILY_PM25 = 15;
export const PERIODS = [
  {days: 7, label: 'Last 7 days'},
  {days: 30, label: 'Last 30 days'},
  {days: 90, label: 'Last 90 days'},
  {days: 365, label: 'Last 12 months'},
] as const;
export const NETWORK_LABEL: Record<ScopingNetworkKey, {name: string; desc: string}> = {
  airqo: {name: 'AirQo', desc: 'Low-cost, calibrated'},
  openaq: {name: 'OpenAQ', desc: 'Reference & government monitors'},
};
/** Within this distance of a run's route, a sensor counts as "activated". */
/** A run route passing this close to a sensor counts as having activated it. */
const NEAR_METRES = 5000;

export const SCOPING_CITIES: Array<{key: string; name: string}> = [
  {key: 'lagos', name: 'Lagos'},
  {key: 'addis-ababa', name: 'Addis Ababa'},
  {key: 'accra', name: 'Accra'},
  {key: 'nairobi', name: 'Nairobi'},
  {key: 'kampala', name: 'Kampala'},
  {key: 'abuja', name: 'Abuja'},
  {key: 'johannesburg', name: 'Johannesburg'},
  {key: 'cape-town', name: 'Cape Town'},
  {key: 'gaborone', name: 'Gaborone'},
  {key: 'freetown', name: 'Freetown'},
  {key: 'dakar', name: 'Dakar'},
  {key: 'antananarivo', name: 'Antananarivo'},
  {key: 'bogota', name: 'Bogotá'},
  {key: 'bangkok', name: 'Bangkok'},
];

export function fetchScopingCity(key: string, signal?: AbortSignal) {
  return apiFetch<ScopingCityData>(SCOPING.city(key), {signal, timeoutMs: 120_000});
}

export function fetchHourOfDay(sensorId: string, signal?: AbortSignal) {
  return apiFetch<{sensor_id: string; hours: Array<number | null>}>(SCOPING.hours(sensorId), {signal, timeoutMs: 30_000});
}

// ---------------------------------------------------------------- observations

export type ObservationGroup = 'positive' | 'negative';
/** A feature Cityzens tag in the app. `key` is lower case ("waste management"). */
export type ScopingFeature = {key: string; label: string; count: number};
export type ScopingObservation = {
  id: number;
  lat: number;
  lon: number;
  spotted_at: string | null;
  description: string | null;
  image_url: string | null;
  /** Feature keys tagged as positive / negative. */
  positive: string[];
  negative: string[];
};
export type ScopingObservations = {
  city: string;
  /** ISO date: observations spotted on or after it (24 months back). */
  since: string;
  positive_features: ScopingFeature[];
  negative_features: ScopingFeature[];
  observations: ScopingObservation[];
};
/** An observation the filters let through, with the ticked features it matched. */
export type ObservationMatch = {observation: ScopingObservation; positive: string[]; negative: string[]};

export function fetchScopingObservations(key: string, signal?: AbortSignal) {
  return apiFetch<ScopingObservations>(SCOPING.observations(key), {signal, timeoutMs: 30_000});
}

export type ObservationSide = {features: string[]; aspects: string[]; note: string | null};
export type ScopingObservationDetail = {
  id: number;
  lat: number;
  lon: number;
  spotted_at: string | null;
  observation_type: string | null;
  description: string | null;
  photos: string[];
  voice_notes: string[];
  positive: ObservationSide;
  negative: ObservationSide;
  run: {id: number; name: string | null; date: string | null; public_slug: string} | null;
};

export function fetchObservationDetail(id: number, signal?: AbortSignal) {
  return apiFetch<ScopingObservationDetail>(SCOPING.observation(id), {signal, timeoutMs: 30_000});
}

/** The closest of `stats`' sensors to a point, and how far it is. */
export function nearestSensor(lat: number, lon: number, stats: SensorStats[]): {stats: SensorStats; metres: number} | null {
  let best: {stats: SensorStats; metres: number} | null = null;
  for (const s of stats) {
    const d = metres([lat, lon], [s.sensor.lat, s.sensor.lon]);
    if (!best || d < best.metres) best = {stats: s, metres: d};
  }
  return best;
}

export function featureLabel(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** Observations with at least one ticked feature, positive or negative. Nothing ticked shows nothing. */
export function matchObservations(
  observations: ScopingObservation[],
  ticked: Record<ObservationGroup, ReadonlySet<string>>,
): ObservationMatch[] {
  if (!ticked.positive.size && !ticked.negative.size) return [];
  const out: ObservationMatch[] = [];
  for (const observation of observations) {
    const positive = observation.positive.filter((key) => ticked.positive.has(key));
    const negative = observation.negative.filter((key) => ticked.negative.has(key));
    if (positive.length || negative.length) out.push({observation, positive, negative});
  }
  return out;
}

// ---------------------------------------------------------------- dates

export function isoDay(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

// ---------------------------------------------------------------- per sensor

export type SensorStats = {
  sensor: ScopingSensor;
  avg: number | null;
  peak: number | null;
  daysWithData: number;
  daysOver: number;
  /** Share of measured days over the WHO limit, 0–1. */
  overShare: number;
  runsNearby: number;
};

function metres(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function runsNear(sensor: ScopingSensor, runs: ScopingRun[]): ScopingRun[] {
  const at: [number, number] = [sensor.lat, sensor.lon];
  return runs.filter((run) => run.path.some((point) => metres(at, point) <= NEAR_METRES));
}

export function sensorStats(sensor: ScopingSensor, periodDays: number, runs: ScopingRun[], today = new Date()): SensorStats {
  const from = isoDay(addDays(today, -periodDays + 1));
  const values = sensor.days.filter(([day]) => day >= from).map(([, value]) => value);
  const over = values.filter((value) => value > WHO_DAILY_PM25).length;
  const avg = mean(values);
  return {
    sensor,
    avg: avg == null ? null : round1(avg),
    peak: values.length ? round1(Math.max(...values)) : null,
    daysWithData: values.length,
    daysOver: over,
    overShare: values.length ? over / values.length : 0,
    runsNearby: runsNear(sensor, runs).length,
  };
}

/** How activation suggestions are ranked. */
export type ActivationRank = 'over' | 'avg';

/**
 * Activation suggestions. `over`: most often over the WHO limit (share of
 * measured days), then the higher average. `avg`: highest average PM2.5, then
 * the more often over. Either way, places no Cityzens run has visited come
 * first on a tie.
 */
export function rankForActivation(stats: SensorStats[], by: ActivationRank = 'over'): SensorStats[] {
  const unvisitedFirst = (a: SensorStats, b: SensorStats) =>
    (a.runsNearby === 0 ? -1 : 0) - (b.runsNearby === 0 ? -1 : 0);
  const byOver = (a: SensorStats, b: SensorStats) => b.overShare - a.overShare;
  const byAvg = (a: SensorStats, b: SensorStats) => (b.avg ?? 0) - (a.avg ?? 0);
  const [first, second] = by === 'avg' ? [byAvg, byOver] : [byOver, byAvg];
  return stats
    .filter((s) => s.daysWithData >= 3)
    .sort((a, b) => first(a, b) || unvisitedFirst(a, b) || second(a, b));
}

export type CalendarCell = {date: string; day: number; value: number | null; future: boolean};
export type CalendarMonth = {key: string; label: string; days: CalendarCell[]};

/**
 * One row per month, oldest first, the current month last (the same 12 months
 * as `monthlyAverages`). Each row holds that month's days, 1 to 28–31.
 */
export function monthCalendar(sensor: ScopingSensor, months = 12, today = new Date()): CalendarMonth[] {
  const byDay = new Map(sensor.days);
  const todayIso = isoDay(today);
  const rows: CalendarMonth[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const first = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const days: CalendarCell[] = [];
    for (let day = 1; day <= length; day++) {
      const iso = isoDay(new Date(first.getFullYear(), first.getMonth(), day));
      days.push({date: iso, day, value: byDay.get(iso) ?? null, future: iso > todayIso});
    }
    rows.push({key: isoDay(first).slice(0, 7), label: first.toLocaleString('en-GB', {month: 'short'}), days});
  }
  return rows;
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Average by day of the week over the chosen period (Monday first). */
export function weekdayAverages(sensor: ScopingSensor, periodDays: number, today = new Date()): Array<number | null> {
  const from = isoDay(addDays(today, -periodDays + 1));
  const buckets: number[][] = [[], [], [], [], [], [], []];
  for (const [day, value] of sensor.days) {
    if (day < from) continue;
    const date = new Date(`${day}T12:00:00`);
    buckets[(date.getDay() + 6) % 7].push(value);
  }
  return buckets.map((bucket) => {
    const avg = mean(bucket);
    return avg == null ? null : round1(avg);
  });
}

/** City-wide monthly average over the last 12 months (sensors given), oldest first. */
export function monthlyAverages(sensors: ScopingSensor[], today = new Date()): Array<{key: string; label: string; value: number | null}> {
  const months: Array<{key: string; label: string; value: number | null}> = [];
  for (let i = 11; i >= 0; i--) {
    const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = isoDay(date).slice(0, 7);
    // Average each sensor first, so a sensor reporting every day does not outweigh the rest.
    const perSensor = sensors
      .map((sensor) => mean(sensor.days.filter(([day]) => day.startsWith(key)).map(([, v]) => v)))
      .filter((v): v is number => v != null);
    const avg = mean(perSensor);
    months.push({key, label: date.toLocaleString('en-GB', {month: 'short'}), value: avg == null ? null : round1(avg)});
  }
  return months;
}

export function hourWindow(hours: Array<number | null>, best: boolean): string | null {
  const known = hours.map((v, h) => ({v, h})).filter((x): x is {v: number; h: number} => x.v != null);
  if (known.length < 12) return null;
  // Best or worst 3-hour stretch.
  let pick: {h: number; v: number} | null = null;
  for (let h = 0; h < 24; h++) {
    const window = [h, h + 1, h + 2].map((x) => hours[x % 24]).filter((v): v is number => v != null);
    if (window.length < 3) continue;
    const v = window.reduce((a, b) => a + b, 0) / 3;
    if (!pick || (best ? v < pick.v : v > pick.v)) pick = {h, v};
  }
  if (!pick) return null;
  const pad = (x: number) => `${String(x % 24).padStart(2, '0')}:00`;
  return `${pad(pick.h)}–${pad(pick.h + 3)}`;
}
