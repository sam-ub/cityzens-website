import {cookies} from 'next/headers';
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE_FALLBACK,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_MAX_AGE_FALLBACK,
  SESSION_USER_COOKIE,
} from '@/lib/api/config';
import {maxAgeFromToken} from '@/lib/api/jwt';
import type {TokenPair, UserOut} from '@/lib/api/types';
import type {EarnedLevel, SessionUser, StaffRole} from '@/data/types';
export {can, canAccess, hasLevel, navFor} from './permissions';
export type {Capability, NavKey} from './permissions';

/**
 * Real session, backed by httpOnly cookies set at login/register (see
 * ./actions.ts under login/ and register/). `getSession()` returns null
 * when there's no valid session — dashboard/layout.tsx already redirects to
 * /login on null, so that's the real auth gate.
 *
 * KNOWN GAP: there is no /auth/refresh wiring here and no /users/me
 * endpoint on the backend. That means:
 *   - once the access token expires (30 min), authenticated API calls made
 *     through the proxy will start failing with 401 — nothing here detects
 *     that and signs the user out automatically. A future pass should add
 *     silent refresh (using the stored refresh token) or redirect-on-401.
 *   - the cached user in SESSION_USER_COOKIE (name/role) can go stale if it
 *     changes on the backend after login, since there's nowhere to re-fetch
 *     it from.
 */

/**
 * Mapping from the backend's role and canonical hub id to the UI session.
 */
const STAFF_ROLE_MAP: Record<string, StaffRole[]> = {
  runner: [],
  run_tracker: [],
  run_leader: [],
  hub_coordinator: ['hub-coordinator'],
  hub_supervisor: ['supervisor'],
  comms: ['comms'],
  admin: ['admin'],
};

function mapUserOutToSessionUser(user: UserOut): SessionUser {
  const earnedLevel: EarnedLevel = user.run_leader
    ? 'run-leader'
    : user.run_tracker
      ? 'run-tracker'
      : 'runner';
  const initials =
    `${user.first_name.charAt(0)}${user.last_name.charAt(0)}`.toUpperCase() || '?';

  return {
    id: String(user.id),
    name: `${user.first_name} ${user.last_name}`.trim(),
    email: user.email,
    initials,
    earnedLevel,
    staffRoles: STAFF_ROLE_MAP[user.role] ?? [],
    hubId: user.hub_id == null ? null : String(user.hub_id),
  };
}

export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const accessToken = jar.get(ACCESS_TOKEN_COOKIE)?.value;
  const rawUser = jar.get(SESSION_USER_COOKIE)?.value;
  if (!accessToken || !rawUser) return null;

  try {
    const user = JSON.parse(rawUser) as UserOut;
    return mapUserOutToSessionUser(user);
  } catch {
    return null;
  }
}

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Sets the three session cookies from a successful login/register response.
 * Server-only — called from a 'use server' action, never from a component.
 */
export async function setSession(tokens: TokenPair, user: UserOut): Promise<void> {
  const jar = await cookies();
  const base = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
  };

  jar.set(ACCESS_TOKEN_COOKIE, tokens.access_token, {
    ...base,
    maxAge: maxAgeFromToken(tokens.access_token, ACCESS_TOKEN_MAX_AGE_FALLBACK),
  });
  jar.set(REFRESH_TOKEN_COOKIE, tokens.refresh_token, {
    ...base,
    maxAge: maxAgeFromToken(tokens.refresh_token, REFRESH_TOKEN_MAX_AGE_FALLBACK),
  });
  // Lives as long as the refresh token — outlasts the access token so the
  // display name/role survive an access-token expiry, even though nothing
  // refreshes the underlying access token yet (see the module doc comment).
  jar.set(SESSION_USER_COOKIE, JSON.stringify(user), {
    ...base,
    maxAge: maxAgeFromToken(tokens.refresh_token, REFRESH_TOKEN_MAX_AGE_FALLBACK),
  });
}

/** Refresh the cached user after a profile change (e.g. choosing a hub). */
export async function updateSessionUser(user: UserOut): Promise<void> {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH_TOKEN_COOKIE)?.value;
  jar.set(SESSION_USER_COOKIE, JSON.stringify(user), {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: refreshToken
      ? maxAgeFromToken(refreshToken, REFRESH_TOKEN_MAX_AGE_FALLBACK)
      : REFRESH_TOKEN_MAX_AGE_FALLBACK,
  });
}

/**
 * Network-wide staff can operate without a home hub. Everyone else must pick
 * one before using the rest of the app.
 */
export function needsHub(user: {
  hubId?: string | null;
  hub_id?: number | null;
  staffRoles?: StaffRole[];
  role?: string;
}): boolean {
  const hubId = user.hubId ?? (user.hub_id == null ? null : String(user.hub_id));
  if (hubId) return false;
  if (user.staffRoles?.some((role) => role === 'admin' || role === 'supervisor')) {
    return false;
  }
  return user.role !== 'admin' && user.role !== 'hub_supervisor';
}

export function chooseHubPath(next?: string | null): string {
  if (!next || next === '/dashboard' || next.startsWith('/choose-hub')) return '/choose-hub';
  return `/choose-hub?next=${encodeURIComponent(next)}`;
}

/** Clears the session. Server-only — called from the logout action. */
export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACCESS_TOKEN_COOKIE);
  jar.delete(REFRESH_TOKEN_COOKIE);
  jar.delete(SESSION_USER_COOKIE);
}
