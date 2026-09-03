import {ApiError} from './errors';

/** Same-origin proxy base for browser calls — see src/app/api/[...path]/route.ts. */
export const CLIENT_API_BASE = '/api';

/**
 * Resolves the base URL `apiFetch` should call against, depending on where
 * it's running:
 *   - browser  -> the same-origin proxy ('/api'), which forwards to the
 *                 backend and is where the httpOnly auth cookie gets read
 *   - server   -> the backend directly (API_URL), since server components
 *                 already run server-side and routing back through our own
 *                 proxy would just be a wasted self-hop
 *
 * IMPORTANT: `process.env.API_URL` must stay a static dot-access. Next's
 * bundler does a *textual* replacement of exactly that form when building
 * the client bundle (turning it into the literal `undefined`, which is dead
 * code behind the `typeof window` guard). `process.env['API_URL']` or
 * destructuring `const {API_URL} = process.env` is NOT replaced, and
 * `process` doesn't exist in the browser — either form throws a
 * ReferenceError at module load on the client.
 *
 * No fallback default is provided for API_URL. A silent dev default is how
 * a misconfigured staging/prod environment ends up pointed at nothing and
 * fails in a confusing way instead of a loud one.
 */
export function resolveApiBase(): string {
  if (typeof window !== 'undefined') return CLIENT_API_BASE;

  const url = process.env.API_URL;
  if (!url) {
    throw new ApiError(500, 'API_URL is not configured');
  }
  return url.replace(/\/+$/, '');
}

/**
 * Cookie the proxy reads to attach `Authorization: Bearer <token>` to
 * forwarded requests. Set by the login/register server actions on success.
 * Dash-cased to match the existing `PERSONA_COOKIE` convention in
 * src/data/dashboard.ts.
 */
export const ACCESS_TOKEN_COOKIE = 'cityzens-access-token';

/** Used only by the refresh flow (not implemented yet — see note in auth.ts). */
export const REFRESH_TOKEN_COOKIE = 'cityzens-refresh-token';

/**
 * The backend's LoginResponse.user, JSON-stringified. There is no /users/me
 * endpoint, so this cookie — set once at login from the response body — is
 * the only source `getSession()` has for the signed-in user's name/role.
 * It goes stale if the user's role changes elsewhere until they log in
 * again; there's no way to refresh it without a /users/me endpoint.
 */
export const SESSION_USER_COOKIE = 'cityzens-user';

export const DEFAULT_TIMEOUT_MS = 15_000;
/** Gemini draft + PPTX export can outlast the default proxy timeout. */
export const BRIEF_TIMEOUT_MS = 90_000;

/**
 * Cookie maxAge fallbacks if a token's `exp` claim can't be read (see
 * jwt.ts). Mirror the backend's current defaults (app/core/config.py:
 * ACCESS_TOKEN_EXPIRE_MINUTES=30, REFRESH_TOKEN_EXPIRE_DAYS=30) — update
 * these if that config changes.
 */
export const ACCESS_TOKEN_MAX_AGE_FALLBACK = 30 * 60;
export const REFRESH_TOKEN_MAX_AGE_FALLBACK = 30 * 24 * 60 * 60;
