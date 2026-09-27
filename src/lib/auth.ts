import {cookies} from 'next/headers';
import {apiFetch} from '@/lib/api/client';
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE_FALLBACK,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_MAX_AGE_FALLBACK,
  SESSION_USER_COOKIE,
} from '@/lib/api/config';
import {AUTH} from '@/lib/api/endpoints';
import {isApiError} from '@/lib/api/errors';
import {decodeJwtExpirySeconds, maxAgeFromToken} from '@/lib/api/jwt';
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
 * Access tokens live 30 minutes; refresh tokens 30 days. The session is
 * considered alive while either cookie is present. Renewal happens in two
 * places:
 *   - `getAccessToken()` refreshes proactively when the access token is
 *     expired or about to be, for server-side callers.
 *   - the /api proxy (src/app/api/[...path]/route.ts) also retries a 401
 *     once after refreshing, as a fallback.
 * Cookies can only be written from a Server Action or Route Handler. A
 * Server Component that triggers a refresh uses the new pair for that one
 * request; the next proxied call persists it.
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
  const rawUser = jar.get(SESSION_USER_COOKIE)?.value;
  // An expired access cookie is not a logout while the refresh cookie is
  // still there — the next API call renews it.
  const hasToken = Boolean(
    jar.get(ACCESS_TOKEN_COOKIE)?.value || jar.get(REFRESH_TOKEN_COOKIE)?.value,
  );
  if (!rawUser || !hasToken) return null;

  try {
    const user = JSON.parse(rawUser) as UserOut;
    return mapUserOutToSessionUser(user);
  } catch {
    return null;
  }
}

const isProduction = process.env.NODE_ENV === 'production';

type CookieJar = Awaited<ReturnType<typeof cookies>>;

const COOKIE_BASE = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax' as const,
  path: '/',
};

function writeTokenCookies(jar: CookieJar, tokens: TokenPair): void {
  jar.set(ACCESS_TOKEN_COOKIE, tokens.access_token, {
    ...COOKIE_BASE,
    maxAge: maxAgeFromToken(tokens.access_token, ACCESS_TOKEN_MAX_AGE_FALLBACK),
  });
  jar.set(REFRESH_TOKEN_COOKIE, tokens.refresh_token, {
    ...COOKIE_BASE,
    maxAge: maxAgeFromToken(tokens.refresh_token, REFRESH_TOKEN_MAX_AGE_FALLBACK),
  });
}

// The user cookie lives as long as the refresh token, so the display
// name/role survive an access-token expiry.
function writeUserCookie(jar: CookieJar, rawUser: string, refreshToken: string | undefined): void {
  jar.set(SESSION_USER_COOKIE, rawUser, {
    ...COOKIE_BASE,
    maxAge: refreshToken
      ? maxAgeFromToken(refreshToken, REFRESH_TOKEN_MAX_AGE_FALLBACK)
      : REFRESH_TOKEN_MAX_AGE_FALLBACK,
  });
}

/**
 * Sets the three session cookies from a successful login/register response.
 * Server-only — called from a 'use server' action, never from a component.
 */
export async function setSession(tokens: TokenPair, user: UserOut): Promise<void> {
  const jar = await cookies();
  writeTokenCookies(jar, tokens);
  writeUserCookie(jar, JSON.stringify(user), tokens.refresh_token);
}

/**
 * Stores a rotated token pair from /auth/refresh, extending the user cookie
 * to match the new refresh token. Server Action / Route Handler only.
 */
export async function storeRefreshedTokens(tokens: TokenPair): Promise<void> {
  const jar = await cookies();
  writeTokenCookies(jar, tokens);
  const rawUser = jar.get(SESSION_USER_COOKIE)?.value;
  if (rawUser) writeUserCookie(jar, rawUser, tokens.refresh_token);
}

/** Refresh the cached user after a profile change (e.g. choosing a hub). */
export async function updateSessionUser(user: UserOut): Promise<void> {
  const jar = await cookies();
  writeUserCookie(jar, JSON.stringify(user), jar.get(REFRESH_TOKEN_COOKIE)?.value);
}

/** Refresh a little early so a request never leaves with a token that dies in flight. */
const ACCESS_TOKEN_SKEW_SECONDS = 30;

function accessTokenIsFresh(token: string): boolean {
  const exp = decodeJwtExpirySeconds(token);
  // Unreadable exp: let the backend be the judge rather than refreshing blind.
  if (exp === null) return true;
  return exp - Math.floor(Date.now() / 1000) > ACCESS_TOKEN_SKEW_SECONDS;
}

export type RefreshResult =
  | {status: 'refreshed'; tokens: TokenPair}
  /** The backend rejected the refresh token — the session is over. */
  | {status: 'invalid'}
  /** The backend could not be reached — keep the session, fail this call. */
  | {status: 'unavailable'};

// A page load fires several API calls at once, and every one of them notices
// the same expired token. Share one refresh per token instead of minting a
// pair for each.
const inflightRefreshes = new Map<string, Promise<RefreshResult>>();

export function refreshTokenPair(refreshToken: string): Promise<RefreshResult> {
  const pending = inflightRefreshes.get(refreshToken);
  if (pending) return pending;

  const attempt = apiFetch<TokenPair>(AUTH.refresh, {body: {refresh_token: refreshToken}})
    .then((tokens): RefreshResult => ({status: 'refreshed', tokens}))
    .catch((error): RefreshResult =>
      isApiError(error) && error.status >= 400 && error.status < 500
        ? {status: 'invalid'}
        : {status: 'unavailable'},
    )
    .finally(() => inflightRefreshes.delete(refreshToken));
  inflightRefreshes.set(refreshToken, attempt);
  return attempt;
}

// Server Components cannot write cookies; the refreshed pair still serves the
// current request, and the next proxied call persists it.
async function persistQuietly(write: () => Promise<void>): Promise<void> {
  try {
    await write();
  } catch {
    // Not in a Server Action or Route Handler.
  }
}

/**
 * Access token for a server-side backend call, renewed first if it has
 * expired. Returns null when there is no session left to renew.
 */
export async function getAccessToken(): Promise<string | null> {
  const jar = await cookies();
  const accessToken = jar.get(ACCESS_TOKEN_COOKIE)?.value;
  if (accessToken && accessTokenIsFresh(accessToken)) return accessToken;

  const refreshToken = jar.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshToken) return accessToken ?? null;

  const result = await refreshTokenPair(refreshToken);
  if (result.status === 'refreshed') {
    await persistQuietly(() => storeRefreshedTokens(result.tokens));
    return result.tokens.access_token;
  }
  if (result.status === 'invalid') {
    await persistQuietly(clearSession);
    return null;
  }
  return accessToken ?? null;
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
