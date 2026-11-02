'use client';

/**
 * "All sensor data" mode of the data portal: AirCasting sessions for a city
 * and date range, personal recordings included. Hidden behind
 * NEXT_PUBLIC_PORTAL_SESSIONS until the backend serves `GET /aircast-sessions`
 * (docs/portal-sessions-endpoint.md).
 */
import {useEffect, useState} from 'react';
import {AIRCAST_SESSIONS, apiFetch, isApiError} from '@/lib/api';
import type {AircastSessionOut, AircastSessionReadingsOut} from '@/lib/api';
import type {PortalRunOption} from '@/data/portal-runs';
import type {RunOverview} from '@/lib/runs/run-overview';
import {fetchAircastSessions, TIME_OF_DAY, type SessionQuery} from '@/lib/sessions/aircast-sessions';
import {cn} from '@/lib/utils';
import type {OverviewItem} from './PortalOverview';

/** What a session row and a session's readings metadata have in common. */
type SessionSummary = Pick<
  AircastSessionOut,
  | 'id'
  | 'title'
  | 'start_time_local'
  | 'end_time_local'
  | 'city'
  | 'sensor_package_name'
  | 'measurements_count'
  | 'pm2_5_average_value'
>;

/**
 * A session opened on its own (or picked for a comparison). It reuses the run
 * shapes so the run header and the compare view can show it: name, date and
 * start time come from the session, the run-only fields stay empty.
 */
export type PortalSession = {
  option: PortalRunOption;
  overview: RunOverview;
  /** The run the session belongs to, or null for a personal recording. */
  runId: number | null;
  sensor: string;
};

/** "addis_ababa" → "Addis Ababa". */
export function sessionCityLabel(city: string | null): string | null {
  const words = city?.replace(/[_-]+/g, ' ').trim();
  return words ? words.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : null;
}

export function toPortalSession(session: SessionSummary, runId: number | null): PortalSession {
  const date = session.start_time_local?.slice(0, 10) ?? null;
  const name = session.title?.trim() || `Session ${session.id}`;
  const dateLabel = shortDate(session.start_time_local);
  const city = sessionCityLabel(session.city);
  const avg = session.pm2_5_average_value;
  return {
    option: {
      id: session.id,
      label: `${name} · ${dateLabel}`,
      hubId: city?.toLowerCase() ?? '',
      year: date?.slice(0, 4) ?? '',
      dateLabel,
      name,
      date,
      slug: '',
      city,
      hubName: null,
      startingTime: session.start_time_local?.slice(11, 19) ?? null,
      startingAddress: null,
      distanceKm: null,
      participants: null,
      projectId: null,
      assignedSensors: 0,
    },
    overview: {
      runId: session.id,
      hasData: (session.measurements_count ?? 0) > 0,
      avgPm25: typeof avg === 'number' && avg > 0 ? Math.round(avg * 10) / 10 : null,
      readings: session.measurements_count ?? 0,
      sensors: 1,
      lat: null,
      lon: null,
      firstTime: session.start_time_local,
      lastTime: session.end_time_local,
    },
    runId,
    sensor: sessionSensor(session),
  };
}

/** For `/data?session=<id>`: the session's details from one sampled reading. */
export async function fetchPortalSession(sessionId: number, signal?: AbortSignal): Promise<PortalSession | null> {
  const data = await apiFetch<AircastSessionReadingsOut>(
    `${AIRCAST_SESSIONS.readings(sessionId)}?per_session=1`,
    {signal},
  );
  const session = data.sessions[0];
  return session ? toPortalSession(session, data.run_id) : null;
}

export type SessionListState =
  | {status: 'idle'}
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'ready'; sessions: AircastSessionOut[]; total: number};

export function useSessionList(query: SessionQuery, enabled: boolean): SessionListState {
  const [state, setState] = useState<SessionListState>({status: 'idle'});
  const {city, from, to, timeOfDay} = query;

  useEffect(() => {
    if (!enabled || !city || !from || !to) {
      setState({status: 'idle'});
      return;
    }
    const abort = new AbortController();
    setState({status: 'loading'});
    fetchAircastSessions({city, from, to, timeOfDay}, {signal: abort.signal})
      .then((data) => {
        if (!abort.signal.aborted) setState({status: 'ready', sessions: data.sessions, total: data.total});
      })
      .catch((error) => {
        if (abort.signal.aborted) return;
        console.error('[data-portal] sessions failed', error);
        setState({
          status: 'error',
          message: isApiError(error) ? error.message : 'Sessions could not be loaded.',
        });
      });
    return () => abort.abort();
  }, [enabled, city, from, to, timeOfDay]);

  return state;
}

function shortDate(iso: string | null): string {
  if (!iso) return 'No date';
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
}

export function sessionSensor(session: Pick<AircastSessionOut, 'sensor_package_name'>): string {
  const name = session.sensor_package_name ?? '';
  const [model, mac] = name.split(':');
  return [model, mac ? `·${mac.slice(-4).toUpperCase()}` : ''].filter(Boolean).join(' ') || 'Sensor';
}

export function sessionToItem(session: AircastSessionOut): OverviewItem {
  const time = session.start_time_local?.slice(11, 16) ?? null;
  return {
    id: session.id,
    name: session.title?.trim() || `Session ${session.id}`,
    date: session.start_time_local?.slice(0, 10) ?? null,
    dateLabel: shortDate(session.start_time_local),
    detail: [time, sessionSensor(session)].filter(Boolean).join(' · '),
    avg: typeof session.pm2_5_average_value === 'number' && session.pm2_5_average_value > 0
      ? Math.round(session.pm2_5_average_value * 10) / 10
      : null,
    lat: session.latitude,
    lon: session.longitude,
    hasData: (session.measurements_count ?? 0) > 0,
    loading: false,
  };
}

const LABEL = 'mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45';
const FIELD =
  'w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40';
const CHIP =
  'h-8 rounded-full border border-navy/12 bg-white px-3 text-xs font-semibold text-navy transition hover:border-orange/30';
const CHIP_ON = 'border-navy bg-navy text-white hover:border-navy';

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function defaultSessionQuery(city: string): SessionQuery {
  const today = new Date().toISOString().slice(0, 10);
  return {city, from: `${today.slice(0, 4)}-01-01`, to: today, timeOfDay: 'all'};
}

export function SessionFilters({
  cities,
  query,
  onChange,
}: {
  cities: Array<{id: string; label: string}>;
  query: SessionQuery;
  onChange: (next: SessionQuery) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const presets = [
    {label: 'Last 30 days', from: isoDaysAgo(30), to: today},
    {label: 'This year', from: `${today.slice(0, 4)}-01-01`, to: today},
    {label: 'All time', from: '2020-01-01', to: today},
  ];
  return (
    <div className="space-y-4">
      <label className="block">
        <span className={LABEL}>City</span>
        <select
          value={query.city}
          onChange={(event) => onChange({...query, city: event.target.value})}
          className={FIELD}
        >
          {cities.map((city) => (
            <option key={city.id} value={city.id}>
              {city.label}
            </option>
          ))}
        </select>
      </label>
      <div>
        <span className={LABEL}>Date range</span>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            aria-label="From"
            value={query.from}
            max={query.to}
            onChange={(event) => onChange({...query, from: event.target.value})}
            className={FIELD}
          />
          <input
            type="date"
            aria-label="To"
            value={query.to}
            min={query.from}
            max={today}
            onChange={(event) => onChange({...query, to: event.target.value})}
            className={FIELD}
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const on = preset.from === query.from && preset.to === query.to;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({...query, from: preset.from, to: preset.to})}
                className={cn(CHIP, on && CHIP_ON)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <span className={LABEL}>Time of day</span>
        <div className="flex flex-wrap gap-1.5">
          {TIME_OF_DAY.map((slot) => {
            const on = query.timeOfDay === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                aria-pressed={on}
                title={slot.hours || undefined}
                onClick={() => onChange({...query, timeOfDay: slot.id})}
                className={cn(CHIP, on && CHIP_ON)}
              >
                {slot.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
