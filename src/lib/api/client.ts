import {resolveApiBase, DEFAULT_TIMEOUT_MS} from './config';
import {ApiError, toApiError} from './errors';

type NextFetchOptions = {
  revalidate?: number | false;
  tags?: string[];
};

export type ApiFetchOptions = Omit<RequestInit, 'body'> & {
  /** Plain object -> JSON.stringify'd with content-type set. FormData/string/Blob pass through untouched. */
  body?: unknown;
  /** Explicit bearer token — for server-side calls that aren't going through the cookie-reading proxy. */
  token?: string;
  timeoutMs?: number;
  /** Only honored server-side; the browser ignores it. See the cache-safety guard below. */
  next?: NextFetchOptions;
};

function isPlainObjectBody(body: unknown): body is Record<string, unknown> {
  if (body === null || typeof body !== 'object') return false;
  if (
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof ArrayBuffer ||
    body instanceof URLSearchParams
  ) {
    return false;
  }
  return true;
}

const NO_BODY_STATUSES = new Set([204, 205, 304]);

/**
 * The single fetch entrypoint for backend calls. Resolves its base URL by
 * context (see `resolveApiBase`), normalizes errors to `ApiError`, and
 * handles the backend's empty-body 204s.
 *
 * Contract: a 204 endpoint (e.g. AUTH.resetPassword) must be called as
 * `apiFetch<void>(...)`. The `undefined as T` below is one deliberate,
 * documented cast confined to this line — the alternative, threading
 * `| null` through every caller's return type to accommodate two endpoints,
 * is a worse trade.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const {body, token, timeoutMs, next, headers: headersInit, signal, ...rest} = options;

  // Next's Data Cache is shared across ALL users and requests. Caching a
  // request that carries a per-user Authorization header would serve one
  // user's private response to everyone else. Refuse outright rather than
  // relying on callers to remember not to combine these.
  if (token && (next?.revalidate || rest.cache === 'force-cache')) {
    throw new Error('apiFetch: refusing to cache an authenticated request');
  }

  const base = resolveApiBase();
  const url = `${base}${path}`;

  const headers = new Headers(headersInit);
  let requestBody: BodyInit | undefined;

  if (body !== undefined) {
    if (isPlainObjectBody(body) || Array.isArray(body)) {
      requestBody = JSON.stringify(body);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    } else {
      // FormData/Blob/string/etc — pass through so the browser can set its
      // own headers (e.g. the multipart boundary for FormData).
      requestBody = body as BodyInit;
    }
  }

  headers.set('accept', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);

  // fetch() defaults to GET when no method is given, and GET/HEAD requests
  // cannot carry a body — without this, every caller that passes `body`
  // without an explicit `method` fails immediately with "Request with
  // GET/HEAD method cannot have body", before any network attempt happens.
  const method = rest.method ?? (requestBody !== undefined ? 'POST' : 'GET');

  const ownAbort = new AbortController();
  const timeout = AbortSignal.timeout(timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onTimeout = () => ownAbort.abort(timeout.reason);
  timeout.addEventListener('abort', onTimeout);
  if (signal) {
    if (signal.aborted) ownAbort.abort(signal.reason);
    else signal.addEventListener('abort', () => ownAbort.abort(signal.reason));
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      method,
      headers,
      body: requestBody,
      // Next warns (and ignores `cache`) when both `cache` and
      // `next.revalidate` are set, so a revalidating call leaves `cache`
      // to Next; everything else stays uncached by default.
      cache:
        typeof window === 'undefined'
          ? (rest.cache ?? (next?.revalidate !== undefined ? undefined : 'no-store'))
          : undefined,
      next: typeof window === 'undefined' ? next : undefined,
      signal: ownAbort.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ApiError(504, 'Request timed out');
    }
    if (ownAbort.signal.aborted && ownAbort.signal.reason === timeout.reason) {
      throw new ApiError(504, 'Request timed out');
    }
    // Status 0 is the "never reached the server" sentinel — distinct from a
    // real backend error, useful for callers deciding retry vs. validation UI.
    // Logged here because this branch also catches non-network bugs (a bad
    // fetch() argument throws synchronously, before any request is sent) —
    // without this, such a bug is indistinguishable from a real network
    // failure at the call site.
    console.error('[apiFetch] fetch threw before a response was received:', method, url, error);
    throw new ApiError(0, 'Network error');
  } finally {
    timeout.removeEventListener('abort', onTimeout);
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  if (
    NO_BODY_STATUSES.has(response.status) ||
    response.headers.get('content-length') === '0'
  ) {
    return undefined as T;
  }

  const raw = await response.text();
  if (!raw) return undefined as T;

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new ApiError(response.status, 'Malformed JSON response');
  }
}

function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf?.[1]) return decodeURIComponent(utf[1]);
  const plain = header.match(/filename="?([^";]+)"?/i);
  return plain?.[1] ?? null;
}

/** Same as `apiFetch`, but returns a binary download instead of JSON. */
export async function apiFetchBlob(
  path: string,
  options: ApiFetchOptions = {},
): Promise<{blob: Blob; filename: string | null}> {
  const {body, token, timeoutMs, next, headers: headersInit, signal, ...rest} = options;

  if (token && (next?.revalidate || rest.cache === 'force-cache')) {
    throw new Error('apiFetch: refusing to cache an authenticated request');
  }

  const url = `${resolveApiBase()}${path}`;
  const headers = new Headers(headersInit);
  let requestBody: BodyInit | undefined;

  if (body !== undefined) {
    if (isPlainObjectBody(body) || Array.isArray(body)) {
      requestBody = JSON.stringify(body);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    } else {
      requestBody = body as BodyInit;
    }
  }

  if (token) headers.set('authorization', `Bearer ${token}`);
  const method = rest.method ?? (requestBody !== undefined ? 'POST' : 'GET');

  const ownAbort = new AbortController();
  const timeout = AbortSignal.timeout(timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onTimeout = () => ownAbort.abort(timeout.reason);
  timeout.addEventListener('abort', onTimeout);
  if (signal) {
    if (signal.aborted) ownAbort.abort(signal.reason);
    else signal.addEventListener('abort', () => ownAbort.abort(signal.reason));
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      method,
      headers,
      body: requestBody,
      cache: typeof window === 'undefined' ? (rest.cache ?? 'no-store') : undefined,
      next: typeof window === 'undefined' ? next : undefined,
      signal: ownAbort.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ApiError(504, 'Request timed out');
    }
    if (ownAbort.signal.aborted && ownAbort.signal.reason === timeout.reason) {
      throw new ApiError(504, 'Request timed out');
    }
    console.error('[apiFetch] fetch threw before a response was received:', method, url, error);
    throw new ApiError(0, 'Network error');
  } finally {
    timeout.removeEventListener('abort', onTimeout);
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  return {
    blob: await response.blob(),
    filename: filenameFromDisposition(response.headers.get('content-disposition')),
  };
}
