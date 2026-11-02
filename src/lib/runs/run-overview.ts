/**
 * A cheap summary of one run for the data portal overview: its average
 * PM2.5, where it happened and when its sensors recorded.
 *
 * `GET /runs/{id}/readings?per_session=1` returns every session's stored
 * averages and counts plus a single reading each, which is all the overview
 * needs — no full reading download per run. Results are cached for the page
 * session so changing hub or year back and forth costs nothing.
 */
import {apiFetch, RUNS} from '@/lib/api';
import type {RunReadingsOut} from '@/lib/api';

export type RunOverview = {
  runId: number;
  hasData: boolean;
  /** Average PM2.5 across sessions, weighted by each session's reading count. */
  avgPm25: number | null;
  readings: number;
  sensors: number;
  lat: number | null;
  lon: number | null;
  /** Local timestamps (`YYYY-MM-DDTHH:mm:ss`) of the first and last session. */
  firstTime: string | null;
  lastTime: string | null;
};

const cache = new Map<number, Promise<RunOverview>>();

function usable(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toOverview(runId: number, data: RunReadingsOut): RunOverview {
  const sessions = data.sessions.filter(
    (session) => (session.measurements_count ?? session.readings.length) > 0,
  );

  let weighted = 0;
  let weight = 0;
  for (const session of sessions) {
    const count = session.measurements_count ?? session.readings.length;
    if (usable(session.pm2_5_average_value) && session.pm2_5_average_value > 0 && count > 0) {
      weighted += session.pm2_5_average_value * count;
      weight += count;
    }
  }
  let avgPm25 = weight ? weighted / weight : null;
  if (avgPm25 == null) {
    const values = sessions
      .flatMap((session) => session.readings.map((reading) => reading.pm2_5))
      .filter((value): value is number => usable(value) && value > 0);
    avgPm25 = values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
  }

  // Place the run where its busiest sensor recorded.
  const byCount = [...sessions].sort(
    (a, b) => (b.measurements_count ?? 0) - (a.measurements_count ?? 0),
  );
  let lat: number | null = null;
  let lon: number | null = null;
  for (const session of byCount) {
    const reading = session.readings.find(
      (r) => usable(r.latitude) && usable(r.longitude) && (r.latitude !== 0 || r.longitude !== 0),
    );
    if (reading) {
      lat = reading.latitude;
      lon = reading.longitude;
      break;
    }
  }

  const starts = sessions.map((s) => s.start_time_local).filter((t): t is string => Boolean(t)).sort();
  const ends = sessions.map((s) => s.end_time_local).filter((t): t is string => Boolean(t)).sort();

  return {
    runId,
    hasData: sessions.length > 0 && data.readings_total > 0,
    avgPm25: avgPm25 == null ? null : Math.round(avgPm25 * 10) / 10,
    readings: data.readings_total,
    sensors: sessions.length,
    lat,
    lon,
    firstTime: starts[0] ?? null,
    lastTime: ends[ends.length - 1] ?? null,
  };
}

export function fetchRunOverview(runId: number): Promise<RunOverview> {
  const cached = cache.get(runId);
  if (cached) return cached;
  // No abort signal on purpose: the result is cached and shared, so one
  // caller leaving must not cancel it for the others.
  const request = apiFetch<RunReadingsOut>(`${RUNS.readings(runId)}?per_session=1`)
    .then((data) => toOverview(runId, data))
    .catch((error) => {
      cache.delete(runId);
      throw error;
    });
  cache.set(runId, request);
  return request;
}

/**
 * Fetches overviews a few at a time and reports each as it lands, so the map
 * fills in progressively instead of waiting for the slowest run.
 */
export async function fetchRunOverviews(
  runIds: number[],
  onEach: (overview: RunOverview) => void,
  {signal, concurrency = 6}: {signal?: AbortSignal; concurrency?: number} = {},
): Promise<void> {
  const queue = [...new Set(runIds)];
  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) return;
      const runId = queue.shift() as number;
      try {
        const overview = await fetchRunOverview(runId);
        if (!signal?.aborted) onEach(overview);
      } catch (error) {
        console.error('[data-portal] run overview failed', runId, error);
        if (!signal?.aborted) {
          onEach({
            runId,
            hasData: false,
            avgPm25: null,
            readings: 0,
            sensors: 0,
            lat: null,
            lon: null,
            firstTime: null,
            lastTime: null,
          });
        }
      }
    }
  };
  await Promise.all(Array.from({length: Math.min(concurrency, queue.length)}, worker));
}
