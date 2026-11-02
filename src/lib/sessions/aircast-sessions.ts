/**
 * Client for `GET /aircast-sessions` and `/aircast-sessions/cities`, which
 * back the data portal's "All sensor data" tab (public sessions: run sessions
 * and contributed personal recordings). Set NEXT_PUBLIC_PORTAL_SESSIONS=true
 * to show the tab.
 */
import {AIRCAST_SESSIONS, apiFetch} from '@/lib/api';
import type {AircastSessionsOut, SessionCityOut} from '@/lib/api';

export const PORTAL_SESSIONS_ENABLED = process.env.NEXT_PUBLIC_PORTAL_SESSIONS === 'true';

export type TimeOfDay = 'all' | 'morning' | 'day' | 'evening' | 'night';

export const TIME_OF_DAY: Array<{id: TimeOfDay; label: string; hours: string}> = [
  {id: 'all', label: 'All day', hours: ''},
  {id: 'morning', label: 'Morning', hours: '06–10'},
  {id: 'day', label: 'Day', hours: '10–16'},
  {id: 'evening', label: 'Evening', hours: '16–20'},
  {id: 'night', label: 'Night', hours: '20–06'},
];

export type SessionQuery = {
  /** A key from `fetchSessionCities` ("addis ababa"). */
  city: string;
  /** Inclusive ISO dates, `YYYY-MM-DD`. */
  from: string;
  to: string;
  timeOfDay: TimeOfDay;
};

export async function fetchAircastSessions(
  query: SessionQuery,
  {signal}: {signal?: AbortSignal} = {},
): Promise<AircastSessionsOut> {
  const params = new URLSearchParams({
    city: query.city,
    from: query.from,
    to: query.to,
    limit: '500',
  });
  if (query.timeOfDay !== 'all') params.set('time_of_day', query.timeOfDay);
  return apiFetch<AircastSessionsOut>(`${AIRCAST_SESSIONS.list}?${params}`, {signal});
}

export async function fetchSessionCities({signal}: {signal?: AbortSignal} = {}): Promise<SessionCityOut[]> {
  return apiFetch<SessionCityOut[]>(AIRCAST_SESSIONS.cities, {signal});
}
