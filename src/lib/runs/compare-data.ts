/**
 * Everything the compare view shows for one run, fetched once and cached for
 * the page session: every sensor's readings, the heat logger points, the
 * observations, and the summary numbers derived from them.
 */
import type {HeatReadingsOut, ObservationOut, RunObservationsOut} from '@/lib/api';
import {pm25Band, PM25_BANDS} from '@/lib/aqi';
import {
  fetchAllRunObservations,
  fetchAllRunReadings,
  fetchAllSessionReadings,
  fetchRunHeat,
  spotteronImageUrl,
} from '@/lib/runs/run-data';
import {findRunHeatHotspots, findRunHotspots, type RunHotspots} from '@/lib/runs/hotspots';
import {heatIndexC, minutesPerHeatBand} from '@/lib/heat-index';

export type PmPoint = {t: number; lat: number | null; lon: number | null; pm: number; rh: number | null};
export type HeatPoint = {t: number; lat: number; lon: number; temp: number; hum: number};

export type SensorTrack = {
  /** Lower-cased package name, used to match heat logger points. */
  key: string;
  packageName: string;
  /** "AirBeam3 ·1E2C" */
  name: string;
  readings: number;
  /** Readings the portal actually holds for this sensor (can be fewer than `readings`, which is what the sensor reported). */
  stored: number;
  /** Recording sessions merged into this sensor (a sensor stopped and started again). */
  sessions: number;
  start: string | null;
  end: string | null;
  points: PmPoint[];
  heat: HeatPoint[];
};

export type ObservationPoint = {
  id: number;
  lat: number;
  lon: number;
  kind: 'positive' | 'negative' | 'neutral';
  /** Same clock as the readings (see parseTime); NaN when the time is missing. */
  t: number;
  tags: string[];
  photo: string | null;
  description: string | null;
};

export type CompareRunData = {
  runId: number;
  /** Epoch ms of the run's first reading; charts count minutes from here. */
  t0: number | null;
  sensors: SensorTrack[];
  pm: {
    mean: number;
    min: number;
    max: number;
    count: number;
    /** Share of readings per PM2.5 band, same order as PM25_BANDS (0–100). */
    mix: number[];
    aboveWho: number;
  } | null;
  heat: HeatReadingsOut['summary'];
  observations: {
    total: number;
    positive: number;
    negative: number;
    neutral: number;
    points: ObservationPoint[];
    /** Every observation linked to the run, located or not (for spotting the same observations on two runs). */
    ids: number[];
    /** Tag counts over every observation, by kind. */
    tags: {positive: Record<string, number>; negative: Record<string, number>};
  };
  /** Same analysis as the run page (all sensors vote), or null without usable readings. */
  hotspots: RunHotspots | null;
  /** Heat stress from the heat loggers (Heat Index, °C), or null when the run has no heat data. */
  heatIndex: HeatIndexSummary | null;
  /** Heat hotspots (Heat Index), or null without heat data. */
  heatHotspots: RunHotspots | null;
};

export type HeatIndexSummary = {
  /** Median Heat Index over every heat reading, °C: how the walk mostly felt. */
  typical: number;
  mean: number;
  max: number;
  /** Minutes in each HEAT_BANDS level (summed over loggers, then averaged per logger). */
  minutes: number[];
  meanTemperature: number;
  meanHumidity: number;
  readings: number;
  loggers: number;
};

/** Heat Index summary over every logger's readings. */
export function summariseHeatIndex(tracks: Array<{heat: HeatPoint[]}>): HeatIndexSummary | null {
  const loggers = tracks.filter((track) => track.heat.length);
  if (!loggers.length) return null;
  const values: number[] = [];
  const minutes = [0, 0, 0, 0, 0];
  let temp = 0;
  let hum = 0;
  for (const track of loggers) {
    const points = track.heat.map((p) => ({t: p.t, hi: heatIndexC(p.temp, p.hum)})).filter((p) => Number.isFinite(p.hi));
    points.forEach((p) => values.push(p.hi));
    minutesPerHeatBand(points).forEach((m, i) => (minutes[i] += m / loggers.length));
    track.heat.forEach((p) => {
      temp += p.temp;
      hum += p.hum;
    });
  }
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const count = loggers.reduce((n, track) => n + track.heat.length, 0);
  return {
    typical: sorted[Math.floor(sorted.length / 2)],
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    max: sorted[sorted.length - 1],
    minutes,
    meanTemperature: temp / count,
    meanHumidity: hum / count,
    readings: values.length,
    loggers: loggers.length,
  };
}

/** WHO 2021 24-hour PM2.5 guideline, µg/m³. */
export const WHO_PM25_24H = 15;

export function sensorShortName(packageName: string | null | undefined): string {
  const name = packageName?.trim() ?? '';
  if (!name) return 'Sensor';
  const [model, mac] = name.split(':');
  return mac ? `${model} ·${mac.slice(-4).toUpperCase()}` : model;
}

function parseTime(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  // Readings carry local wall-clock time without a zone; treat every value the
  // same way so differences (minutes from start) stay right.
  return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`);
}

function pgArrayHasItems(value: string | null | undefined): boolean {
  if (!value) return false;
  const inner = value.trim().replace(/^\{|\}$/g, '').trim();
  return inner.length > 0;
}

function pgArrayItems(value: string | null | undefined): string[] {
  if (!value) return [];
  const inner = value.trim().replace(/^\{|\}$/g, '');
  return inner
    .split(',')
    .map((item) => item.replace(/^"|"$/g, '').trim())
    .filter(Boolean)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1));
}

function observationKind(o: ObservationOut): ObservationPoint['kind'] {
  if (pgArrayHasItems(o.negative_features_spot)) return 'negative';
  if (pgArrayHasItems(o.positive_features_spot)) return 'positive';
  return 'neutral';
}

export type CompareKind = 'run' | 'session';

const cache = new Map<string, Promise<CompareRunData>>();

const NO_HEAT: HeatReadingsOut['summary'] = {
  readings_count: 0,
  sensor_count: 0,
  sensors: [],
  mean_temperature: null,
  min_temperature: null,
  max_temperature: null,
  mean_humidity: null,
  min_humidity: null,
  max_humidity: null,
  has_data: false,
};

/** A single session has readings only: observations and heat are logged per run. */
async function fetchSources(kind: CompareKind, id: number) {
  if (kind === 'run') {
    return Promise.all([fetchAllRunReadings(id), fetchAllRunObservations(id), fetchRunHeat(id)]);
  }
  const readings = await fetchAllSessionReadings(id);
  const observations: RunObservationsOut = {run_id: id, observations: [], observations_total: 0, limit: 0, offset: 0};
  const heat: HeatReadingsOut = {run_id: id, summary: NO_HEAT, points: []};
  return [readings, observations, heat] as const;
}

async function load(kind: CompareKind, runId: number): Promise<CompareRunData> {
  const [readings, observations, heat] = await fetchSources(kind, runId);

  const heatByKey = new Map<string, HeatPoint[]>();
  for (const p of heat.points) {
    const t = parseTime(p.recorded_at);
    if (!Number.isFinite(t) || !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue;
    const key = (p.sensor_package_name ?? '').trim().toLowerCase();
    const list = heatByKey.get(key) ?? [];
    list.push({t, lat: p.latitude, lon: p.longitude, temp: p.temperature, hum: p.humidity});
    heatByKey.set(key, list);
  }

  const sessionTracks: SensorTrack[] = readings.sessions
    .map((session) => {
      const points: PmPoint[] = [];
      for (const r of session.readings) {
        const t = parseTime(r.time);
        const pm = Number(r.pm2_5);
        if (!Number.isFinite(t) || !Number.isFinite(pm) || pm <= 0) continue;
        const lat = Number(r.latitude);
        const lon = Number(r.longitude);
        const located = Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0);
        const rh = r.rh == null ? null : Number(r.rh);
        points.push({t, pm, lat: located ? lat : null, lon: located ? lon : null, rh: Number.isFinite(rh) ? rh : null});
      }
      points.sort((a, b) => a.t - b.t);
      const packageName = session.sensor_package_name ?? session.sensor_name ?? `session-${session.id}`;
      const key = packageName.trim().toLowerCase();
      return {
        key,
        packageName,
        name: sensorShortName(session.sensor_package_name ?? session.sensor_name),
        readings: session.measurements_count ?? session.readings.length,
        stored: session.readings.length,
        sessions: 1,
        start: session.start_time_local,
        end: session.end_time_local,
        points,
        heat: (heatByKey.get(key) ?? []).sort((a, b) => a.t - b.t),
      };
    })
    .filter((sensor) => sensor.points.length > 0);

  // A sensor can record more than one session on a run (stopped and started
  // again). It is still one sensor on the map, so its sessions are merged.
  const byKey = new Map<string, SensorTrack>();
  for (const track of sessionTracks) {
    const existing = byKey.get(track.key);
    if (!existing) {
      byKey.set(track.key, track);
      continue;
    }
    existing.points = [...existing.points, ...track.points].sort((a, b) => a.t - b.t);
    existing.readings += track.readings;
    existing.stored += track.stored;
    existing.sessions += track.sessions;
    if (track.start && (!existing.start || track.start < existing.start)) existing.start = track.start;
    if (track.end && (!existing.end || track.end > existing.end)) existing.end = track.end;
  }
  const sensors = [...byKey.values()].sort((a, b) => b.points.length - a.points.length);

  const values = sensors.flatMap((sensor) => sensor.points.map((p) => p.pm));
  let pm: CompareRunData['pm'] = null;
  if (values.length) {
    const counts = PM25_BANDS.map(() => 0);
    let sum = 0;
    let min = Number.POSITIVE_INFINITY;
    let max = 0;
    let above = 0;
    for (const v of values) {
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
      if (v > WHO_PM25_24H) above += 1;
      counts[PM25_BANDS.indexOf(pm25Band(v))] += 1;
    }
    pm = {
      mean: sum / values.length,
      min,
      max,
      count: values.length,
      mix: counts.map((c) => (100 * c) / values.length),
      aboveWho: (100 * above) / values.length,
    };
  }

  const times = sensors.flatMap((sensor) => [sensor.points[0]?.t, ...sensor.heat.slice(0, 1).map((h) => h.t)]);
  const finite = times.filter((t): t is number => typeof t === 'number' && Number.isFinite(t));

  const obsPoints: ObservationPoint[] = [];
  let positive = 0;
  let negative = 0;
  let neutral = 0;
  const tagCounts: CompareRunData['observations']['tags'] = {positive: {}, negative: {}};
  for (const o of observations.observations) {
    const kind = observationKind(o);
    if (kind === 'positive') positive += 1;
    else if (kind === 'negative') negative += 1;
    else neutral += 1;
    const tags = kind === 'negative' ? pgArrayItems(o.negative_features_spot) : pgArrayItems(o.positive_features_spot);
    if (kind !== 'neutral') {
      const counts = tagCounts[kind];
      for (const tag of tags) counts[tag] = (counts[tag] ?? 0) + 1;
    }
    const lat = Number(o.latitude);
    const lon = Number(o.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
      obsPoints.push({
        id: o.root_id,
        lat,
        lon,
        kind,
        t: parseTime(o.spotted_at),
        tags,
        photo: spotteronImageUrl(o.image ?? o.images_path?.[0]),
        description: o.description,
      });
    }
  }

  let hotspots: RunHotspots | null = null;
  try {
    hotspots = findRunHotspots(
      sensors.map((sensor) => ({
        key: sensor.key,
        label: sensor.name,
        points: sensor.points
          .filter((p) => p.lat != null && p.lon != null)
          .map((p) => ({t: p.t, lat: p.lat!, lon: p.lon!, pm: p.pm, rh: p.rh})),
      })),
      obsPoints
    );
  } catch (error) {
    // An extra reading of the data; the comparison still works without it.
    console.error('[compare] hotspot analysis failed', runId, error);
  }

  let heatIndex: HeatIndexSummary | null = null;
  let heatHotspots: RunHotspots | null = null;
  try {
    heatIndex = summariseHeatIndex(sensors);
    if (heatIndex) {
      heatHotspots = findRunHeatHotspots(
        sensors.filter((sensor) => sensor.heat.length).map((sensor) => ({key: sensor.key, label: sensor.name, points: sensor.heat})),
        obsPoints
      );
    }
  } catch (error) {
    console.error('[compare] heat analysis failed', runId, error);
  }

  return {
    runId,
    t0: finite.length ? Math.min(...finite) : null,
    sensors,
    pm,
    heat: heat.summary,
    observations: {
      total: observations.observations_total,
      positive,
      negative,
      neutral,
      points: obsPoints,
      ids: observations.observations.map((o) => o.root_id),
      tags: tagCounts,
    },
    hotspots,
    heatIndex,
    heatHotspots,
  };
}

/** Loads a run (or, with kind 'session', one AirCasting session) for the compare view. */
export function loadCompareRun(runId: number, kind: CompareKind = 'run'): Promise<CompareRunData> {
  const key = `${kind}:${runId}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const request = load(kind, runId).catch((error) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, request);
  return request;
}
