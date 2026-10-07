'use client';

import {useEffect, useMemo, useState} from 'react';
import {apiFetch, isApiError, RUNS, type RunOut, type SessionReadingsOut} from '@/lib/api';
import {fetchAllRunReadings} from '@/lib/runs/run-data';
import {
  clockMillis,
  matchHeatCoordinates,
  parseCsv,
  parseMeasure,
  wallClock,
  type CoordReading,
  type HeatCsvRow,
  type HeatPreviewRow,
  type MatchedHeatPoint,
} from '@/lib/runs/heat-match';

const FIELDS = [
  {key: 'date', label: 'Date'},
  {key: 'time', label: 'Time'},
  {key: 'temp', label: 'Temp'},
  {key: 'humidity', label: 'Humidity'},
] as const;

type FieldKey = (typeof FIELDS)[number]['key'];
type ColumnMap = Record<FieldKey, string>;

function messageFrom(error: unknown) {
  return isApiError(error) ? error.message : 'Something went wrong. Please try again.';
}

function guessColumn(headers: string[], hints: string[]) {
  const lowered = headers.map((header) => header.toLowerCase());
  const index = lowered.findIndex((header) => hints.some((hint) => header.includes(hint)));
  return index >= 0 ? headers[index] : '';
}

export function HeatDataUpload({run, onClose}: {run: RunOut; onClose: () => void}) {
  const [sessions, setSessions] = useState<SessionReadingsOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [table, setTable] = useState<string[][]>([]);
  const [columns, setColumns] = useState<ColumnMap>({date: '', time: '', temp: '', humidity: ''});
  const [sensor, setSensor] = useState('');
  const [matched, setMatched] = useState<MatchedHeatPoint[] | null>(null);
  const [preview, setPreview] = useState<HeatPreviewRow[]>([]);
  const [rowErrors, setRowErrors] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setLoadError('');
    void fetchAllRunReadings(run.id, {signal: abort.signal})
      .then((payload) => setSessions(payload.sessions))
      .catch((loadFailure) => {
        if (!abort.signal.aborted) setLoadError(messageFrom(loadFailure));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [run.id]);

  const sensors = useMemo(() => {
    const seen = new Map<string, string>();
    for (const session of sessions) {
      const name = session.sensor_package_name;
      if (!name || seen.has(name)) continue;
      seen.set(name, session.sensor_name ? `${name} · ${session.sensor_name}` : name);
    }
    return [...seen.entries()].map(([value, label]) => ({value, label}));
  }, [sessions]);

  function onFile(file: File | undefined) {
    setMatched(null);
    setPreview([]);
    setDone('');
    setError('');
    setRowErrors(0);
    if (!file) return;
    void file.text().then((text) => {
      const rows = parseCsv(text);
      const [headerRow, ...body] = rows;
      if (!headerRow?.length || !body.length) {
        setError('The CSV needs a header row and at least one data row.');
        setHeaders([]);
        setTable([]);
        return;
      }
      setHeaders(headerRow);
      setTable(body);
      setColumns({
        date: guessColumn(headerRow, ['date']),
        time: guessColumn(headerRow, ['time']),
        temp: guessColumn(headerRow, ['temp']),
        humidity: guessColumn(headerRow, ['humid', 'rh']),
      });
    });
  }

  function readingsForSensor(): CoordReading[] {
    const wanted = sensor.toLowerCase();
    const points: CoordReading[] = [];
    for (const session of sessions) {
      if ((session.sensor_package_name ?? '').toLowerCase() !== wanted) continue;
      for (const reading of session.readings) {
        const at = clockMillis(reading.time);
        if (at == null || reading.latitude == null || reading.longitude == null) continue;
        if (!Number.isFinite(reading.latitude) || !Number.isFinite(reading.longitude)) continue;
        points.push({at, time: reading.time, latitude: reading.latitude, longitude: reading.longitude});
      }
    }
    return points;
  }

  function match() {
    setError('');
    setDone('');
    if (!sensor) {
      setError('Select the AirBeam this heat sensor was paired with.');
      return;
    }
    if (FIELDS.some((field) => !columns[field.key])) {
      setError('Map Date, Time, Temp, and Humidity to columns in the CSV.');
      return;
    }
    const headerIndex = new Map(headers.map((header, index) => [header, index]));
    const rows: HeatCsvRow[] = [];
    let skipped = 0;
    for (const line of table) {
      const recordedAt = wallClock(
        line[headerIndex.get(columns.date) ?? -1] ?? '',
        line[headerIndex.get(columns.time) ?? -1] ?? '',
      );
      const temperature = parseMeasure(line[headerIndex.get(columns.temp) ?? -1] ?? '');
      const humidity = parseMeasure(line[headerIndex.get(columns.humidity) ?? -1] ?? '');
      if (!recordedAt || temperature == null || humidity == null) {
        skipped += 1;
        continue;
      }
      rows.push({recordedAt, temperature, humidity});
    }
    const coordinates = readingsForSensor();
    const result = matchHeatCoordinates(rows, coordinates);
    setMatched(result.matched);
    setPreview(result.rows);
    setRowErrors(skipped);
    if (!coordinates.length) {
      setError('That AirBeam has no coordinates on this run. Pull its data first.');
    }
  }

  async function upload() {
    if (!matched?.length) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(RUNS.heat(run.id), {
        method: 'PUT',
        body: {sensor_package_name: sensor, points: matched},
      });
      setDone(`Saved ${matched.length} heat points for ${sensor}. A new upload for this AirBeam replaces these rows.`);
    } catch (uploadError) {
      setError(messageFrom(uploadError));
    } finally {
      setSubmitting(false);
    }
  }

  const unmatchedCount = preview.filter((row) => !row.matched).length;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-white" role="dialog" aria-modal="true" aria-labelledby="heat-upload-title">
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col px-6 py-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="heat-upload-title" className="text-2xl font-semibold text-navy">
              Heat data · {run.run_name || 'Untitled run'}
            </h2>
            <p className="mt-1 text-sm text-navy/50">
              Map the CSV columns, pair them with an AirBeam, then fill coordinates from that sensor&apos;s timestamps.
            </p>
          </div>
          <button type="button" className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy" onClick={onClose}>
            Close
          </button>
        </div>

        {loading ? <p role="status" className="mt-6 text-sm text-navy/50">Loading AirBeam readings…</p> : null}
        {loadError ? <p role="alert" className="mt-6 text-sm text-red-700">{loadError}</p> : null}
        {!loading && !sensors.length ? (
          <p className="mt-6 text-sm text-navy/55">This run has no AirBeam readings to pair with yet.</p>
        ) : null}

        {!loading && sensors.length ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <label className="block text-sm text-navy">
              <span className="font-medium">CSV file</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="mt-1 block w-full text-sm"
                onChange={(event) => onFile(event.target.files?.[0])}
              />
            </label>
            <label className="block text-sm text-navy">
              <span className="font-medium">Paired AirBeam</span>
              <select
                className="mt-1 w-full rounded-xl border border-navy/15 px-3 py-2"
                value={sensor}
                onChange={(event) => {
                  setSensor(event.target.value);
                  setMatched(null);
                  setPreview([]);
                }}
              >
                <option value="">Select a sensor</option>
                {sensors.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            {headers.length ? FIELDS.map((field) => (
              <label key={field.key} className="block text-sm text-navy">
                <span className="font-medium">{field.label}</span>
                <select
                  className="mt-1 w-full rounded-xl border border-navy/15 px-3 py-2"
                  value={columns[field.key]}
                  onChange={(event) => {
                    setColumns((current) => ({...current, [field.key]: event.target.value}));
                    setMatched(null);
                    setPreview([]);
                  }}
                >
                  <option value="">Select a column</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>{header}</option>
                  ))}
                </select>
              </label>
            )) : null}
            <div className="md:col-span-2">
              <button
                type="button"
                disabled={!headers.length || submitting}
                onClick={match}
                className="rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy disabled:opacity-40"
              >
                Extract coordinates
              </button>
            </div>
          </div>
        ) : null}

        {matched ? (
          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-navy">{matched.length} matched · {unmatchedCount} not matched</p>
                {rowErrors ? <p className="mt-1 text-sm text-navy/60">{rowErrors} rows skipped because the date, time, or numbers could not be read.</p> : null}
                <p className="mt-1 text-sm text-navy/60">Uploading saves the matched rows and replaces heat data already saved for this run and this AirBeam.</p>
              </div>
              <button
                type="button"
                disabled={!matched.length || submitting || Boolean(done)}
                onClick={() => void upload()}
                className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {submitting ? 'Uploading…' : `Upload ${matched.length} points`}
              </button>
            </div>
            <div className="mt-4 overflow-x-auto rounded-xl border border-navy/10">
              <table className="min-w-full text-left text-sm text-navy">
                <thead className="bg-navy/[0.04] text-xs uppercase tracking-wide text-navy/55">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Latitude</th>
                    <th className="px-3 py-2 font-semibold">Longitude</th>
                    <th className="px-3 py-2 font-semibold">Heat sensor time</th>
                    <th className="px-3 py-2 font-semibold">AirBeam time</th>
                    <th className="px-3 py-2 font-semibold">Temp</th>
                    <th className="px-3 py-2 font-semibold">Humidity</th>
                    <th className="px-3 py-2 font-semibold">Match</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, index) => (
                    <tr key={`${row.recorded_at}-${index}`} className={row.matched ? '' : 'bg-red-50'}>
                      <td className="px-3 py-2">{row.latitude ?? '—'}</td>
                      <td className="px-3 py-2">{row.longitude ?? '—'}</td>
                      <td className="px-3 py-2">{row.recorded_at.replace('T', ' ')}</td>
                      <td className="px-3 py-2">{row.airbeam_time ? row.airbeam_time.replace('T', ' ').slice(0, 19) : '—'}</td>
                      <td className="px-3 py-2">{row.temperature}</td>
                      <td className="px-3 py-2">{row.humidity}</td>
                      <td className="px-3 py-2">{row.matched ? 'Matched' : 'Not matched'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
        {error ? <p role="alert" className="mt-5 text-sm text-red-700">{error}</p> : null}
        {done ? <p role="status" className="mt-5 text-sm text-green-700">{done}</p> : null}
      </div>
    </div>
  );
}
