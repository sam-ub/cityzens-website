/**
 * Complete readings and observations for one run (or readings for one
 * AirCasting session).
 *
 * `GET /runs/{id}/readings` and `/observations` page at most 10,000 rows per
 * call. The data portal map and the CSV download both want every row, so
 * these helpers walk the pages and merge them. Readings are ordered by time
 * then session on the backend, which keeps the pages stable while walking.
 */
import {AIRCAST_SESSIONS, apiFetch, RUNS} from '@/lib/api';
import type {
  AircastSessionReadingsOut,
  HeatReadingsOut,
  ObservationOut,
  ReadingOut,
  RunObservationsOut,
  RunReadingsOut,
  SessionReadingsOut,
} from '@/lib/api';

/** Backend's `le=10000` cap on both endpoints' `limit`. */
export const RUN_DATA_PAGE_SIZE = 10_000;
const SPOTTERON_MEDIA_BASE = 'https://dl.spotteron.com/m/s/';

type FetchOptions = {signal?: AbortSignal};

/** What run and single-session readings pages have in common. */
type ReadingPages = Omit<RunReadingsOut, 'run_id'>;

export async function fetchAllRunReadings(
  runId: number,
  {signal}: FetchOptions = {},
): Promise<RunReadingsOut> {
  return fetchAllReadingPages<RunReadingsOut>(RUNS.readings(runId), {signal});
}

/** Every reading of one AirCasting session, in the run readings shape. */
export async function fetchAllSessionReadings(
  sessionId: number,
  {signal}: FetchOptions = {},
): Promise<AircastSessionReadingsOut> {
  return fetchAllReadingPages<AircastSessionReadingsOut>(AIRCAST_SESSIONS.readings(sessionId), {signal});
}

async function fetchAllReadingPages<T extends ReadingPages>(
  path: string,
  {signal}: FetchOptions,
): Promise<T> {
  const first = await apiFetch<T>(`${path}?limit=${RUN_DATA_PAGE_SIZE}&offset=0`, {signal});
  const bySession = new Map<number, SessionReadingsOut>();
  for (const session of first.sessions) {
    bySession.set(session.id, {...session, readings: [...session.readings]});
  }

  let fetched = first.readings_returned;
  while (fetched < first.readings_total) {
    const page = await apiFetch<T>(`${path}?limit=${RUN_DATA_PAGE_SIZE}&offset=${fetched}`, {signal});
    if (!page.readings_returned) break;
    for (const session of page.sessions) {
      if (!session.readings.length) continue;
      const existing = bySession.get(session.id);
      if (existing) existing.readings.push(...session.readings);
      else bySession.set(session.id, {...session, readings: [...session.readings]});
    }
    fetched += page.readings_returned;
  }

  return {
    ...first,
    sessions: [...bySession.values()],
    readings_returned: fetched,
    limit: RUN_DATA_PAGE_SIZE,
    offset: 0,
    per_session: null,
  };
}

export async function fetchRunHeat(
  runId: number,
  {signal}: FetchOptions = {},
): Promise<HeatReadingsOut> {
  return apiFetch<HeatReadingsOut>(RUNS.heat(runId), {signal});
}

export async function fetchAllRunObservations(
  runId: number,
  {signal}: FetchOptions = {},
): Promise<RunObservationsOut> {
  const observations: ObservationOut[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (observations.length < total) {
    const page = await apiFetch<RunObservationsOut>(
      `${RUNS.observations(runId)}?limit=${RUN_DATA_PAGE_SIZE}&offset=${observations.length}`,
      {signal},
    );
    total = page.observations_total;
    if (!page.observations.length) break;
    observations.push(...page.observations);
  }
  return {
    run_id: runId,
    observations,
    observations_total: Number.isFinite(total) ? total : observations.length,
    limit: RUN_DATA_PAGE_SIZE,
    offset: 0,
  };
}

// --- CSV -------------------------------------------------------------------

type CsvCell = string | number | boolean | null | undefined;

function csvCell(value: CsvCell): string {
  if (value == null) return '';
  const text = String(value);
  // Quote anything that would otherwise break the row or be read as a formula.
  if (/[",\r\n]/.test(text) || /^[=+\-@\t]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  // BOM so Excel opens the UTF-8 (e.g. µg/m³ in descriptions) correctly.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

const READINGS_HEADER = [
  'run_id',
  'session_id',
  'session_title',
  'sensor_name',
  'sensor_package_name',
  'city',
  'time',
  'latitude',
  'longitude',
  'pm1',
  'pm2_5',
  'pm10',
  'rh',
  'f',
  'pm2_5_airquality',
];

/** Run readings, or one session's (run_id is null for a personal recording). */
export function readingsToCsv(payload: Pick<RunReadingsOut, 'sessions'> & {run_id: number | null}): string {
  const rows: CsvCell[][] = [];
  for (const session of payload.sessions) {
    const readings = [...session.readings].sort((a, b) => a.time.localeCompare(b.time));
    for (const reading of readings) {
      rows.push(readingRow(payload.run_id, session, reading));
    }
  }
  return toCsv(READINGS_HEADER, rows);
}

function readingRow(
  runId: number | null,
  session: SessionReadingsOut,
  reading: ReadingOut,
): CsvCell[] {
  return [
    runId,
    session.id,
    session.title,
    session.sensor_name,
    session.sensor_package_name ?? session.device?.sensor_package_name ?? null,
    session.city,
    reading.time,
    reading.latitude,
    reading.longitude,
    reading.pm1,
    reading.pm2_5,
    reading.pm10,
    reading.rh,
    reading.f,
    reading.pm2_5_airquality,
  ];
}

const OBSERVATIONS_HEADER = [
  'run_id',
  'root_id',
  'spotted_at',
  'latitude',
  'longitude',
  'city',
  'observation_type_on_the_move',
  'positive_features_spot',
  'negative_features_spot',
  'description',
  'image_url',
  'images_path',
];

export function spotteronImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${SPOTTERON_MEDIA_BASE}${path.replace(/^\/+/, '')}`;
}

export function observationsToCsv(payload: RunObservationsOut): string {
  const rows: CsvCell[][] = payload.observations.map((o) => [
    payload.run_id,
    o.root_id,
    o.spotted_at,
    o.latitude,
    o.longitude,
    o.city,
    o.observation_type_on_the_move,
    o.positive_features_spot,
    o.negative_features_spot,
    o.description,
    spotteronImageUrl(o.image ?? o.images_path?.[0]),
    o.images_path?.join('|') ?? null,
  ]);
  return toCsv(OBSERVATIONS_HEADER, rows);
}

const HEAT_HEADER = [
  'run_id',
  'sensor_package_name',
  'recorded_at',
  'latitude',
  'longitude',
  'temperature',
  'humidity',
];

export function heatToCsv(payload: HeatReadingsOut): string {
  const points = [...payload.points].sort((a, b) => {
    const sensor = a.sensor_package_name.localeCompare(b.sensor_package_name);
    return sensor || a.recorded_at.localeCompare(b.recorded_at);
  });
  const rows: CsvCell[][] = points.map((point) => [
    payload.run_id,
    point.sensor_package_name,
    point.recorded_at,
    point.latitude,
    point.longitude,
    point.temperature,
    point.humidity,
  ]);
  return toCsv(HEAT_HEADER, rows);
}

/** Browser-only: hands a text file to the download manager. */
export function downloadTextFile(filename: string, text: string, mime = 'text/csv'): void {
  const blob = new Blob([text], {type: `${mime};charset=utf-8`});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke after the click has been handed off; revoking synchronously can
  // cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
