import {cookies} from 'next/headers';
import {NextRequest} from 'next/server';
import {BRIEF_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, REFRESH_TOKEN_COOKIE, resolveApiBase} from '@/lib/api/config';
import {AI, DETTY_DECEMBER, MEDIA, PROXY_ALLOWED_PREFIXES} from '@/lib/api/endpoints';
import {ApiError} from '@/lib/api/errors';
import {clearSession, getAccessToken, refreshTokenPair, storeRefreshedTokens} from '@/lib/auth';

/**
 * Same-origin proxy: the browser calls `/api/...`, this forwards to the
 * FastAPI backend and back. Never runs on the Edge runtime — see the Node
 * rationale below. `force-dynamic` guarantees `API_URL` is never evaluated
 * at build time (it may legitimately be absent in CI).
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Hop-by-hop / re-computed headers that must never be forwarded verbatim in
// either direction. content-encoding matters most on the response side:
// undici has already decompressed the upstream body, so forwarding a stale
// `content-encoding: gzip` makes the browser try to gunzip plaintext and the
// response arrives as garbage (ERR_CONTENT_DECODING_FAILED).
const HOP_BY_HOP_HEADERS = [
  'content-length',
  'content-encoding',
  'transfer-encoding',
  'connection',
  'keep-alive',
];

function isAllowedPath(path: string): boolean {
  return PROXY_ALLOWED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function notFound(): Response {
  return Response.json({detail: 'Not Found'}, {status: 404});
}

async function handler(
  request: NextRequest,
  // Next 15 route handler contract — params is a Promise. Kept on the
  // signature to document that, even though the path is derived from the
  // raw URL instead (see below), not from these (already URL-decoded)
  // segments.
  _context: {params: Promise<{path: string[]}>},
): Promise<Response> {
  const {pathname, search} = request.nextUrl;
  // pathname is '/api/auth/login'. slice, not .replace('/api', '') — replace
  // would also mangle a path that has 'api' as a literal segment further in
  // (e.g. '/api/hubs/api-something').
  const upstreamPath = pathname.slice('/api'.length) || '/';

  if (!isAllowedPath(upstreamPath)) {
    return notFound();
  }

  let apiBase: string;
  try {
    apiBase = resolveApiBase();
  } catch (error) {
    if (error instanceof ApiError) {
      console.error('[api-proxy]', request.method, upstreamPath, error.message);
      return Response.json({detail: error.message}, {status: 500});
    }
    throw error;
  }

  const target = `${apiBase}${upstreamPath}${search}`;

  const headers = new Headers(request.headers);
  headers.delete('host');
  for (const name of HOP_BY_HOP_HEADERS) headers.delete(name);
  // The backend is bearer-only. Strip whatever the client sent so it can't
  // override the token we attach from the httpOnly cookie below, and so our
  // own (non-backend) cookies never leak upstream.
  headers.delete('cookie');
  headers.delete('authorization');

  // Renews an expired access token up front (and persists the new pair —
  // this is a Route Handler, so cookie writes are allowed).
  const token = await getAccessToken();

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  // Buffer rather than stream the body. Streaming `request.body` through
  // `fetch` requires `duplex: 'half'`, which isn't in TS's DOM RequestInit
  // typings and is fragile with retries / next dev's request wrapping.
  // Revisit only when a streaming upload (e.g. /media) needs it.
  const body = hasBody ? await request.arrayBuffer() : undefined;
  // Gemini brief generation, PPTX export, multipart image uploads and a data
  // agent turn (several model calls and queries) all routinely outlast the
  // default timeout.
  const slowUpstream =
    /\/brief\/(draft|export)$/.test(upstreamPath) ||
    upstreamPath === AI.chat ||
    // Detty December's chatbot and report explanation are model calls too.
    upstreamPath === DETTY_DECEMBER.chat ||
    upstreamPath === DETTY_DECEMBER.insight ||
    upstreamPath === MEDIA.uploadProjectImage ||
    upstreamPath === MEDIA.profileImages ||
    upstreamPath === MEDIA.deviceReportImages ||
    upstreamPath === MEDIA.feedbackImages ||
    upstreamPath === MEDIA.uploadHubImage ||
    // The first load of a city reads dozens of sensors from OpenAQ and AirQo,
    // and a run's nearby sensors are read hour by hour from both.
    upstreamPath.startsWith('/scoping/cities/') ||
    /^\/scoping\/runs\/\d+\/static$/.test(upstreamPath);
  const timeoutMs = slowUpstream ? BRIEF_TIMEOUT_MS : DEFAULT_TIMEOUT_MS;

  // The body is buffered above, so the same request can be sent twice.
  function forward(bearer: string | null): Promise<Response> {
    const attemptHeaders = new Headers(headers);
    if (bearer) attemptHeaders.set('authorization', `Bearer ${bearer}`);
    return fetch(target, {
      method: request.method,
      headers: attemptHeaders,
      body,
      // Required: without this, a FastAPI trailing-slash 307 or the Google
      // OAuth redirect gets followed server-side instead of reaching the
      // browser, which breaks the redirect entirely.
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
  }

  let upstream: Response;
  try {
    upstream = await forward(token);

    // Fallback for a token the backend rejects despite looking fresh (secret
    // rotated, clock skew): refresh once and retry. Skipped for /auth itself,
    // where a 401 means bad credentials, not an expired session.
    if (upstream.status === 401 && token && !upstreamPath.startsWith('/auth/')) {
      const refreshToken = (await cookies()).get(REFRESH_TOKEN_COOKIE)?.value;
      if (refreshToken) {
        const result = await refreshTokenPair(refreshToken);
        if (result.status === 'refreshed') {
          await storeRefreshedTokens(result.tokens);
          await upstream.body?.cancel();
          upstream = await forward(result.tokens.access_token);
        } else if (result.status === 'invalid') {
          await clearSession();
        }
      }
    }
  } catch (error) {
    // Never surface error.message/String(error) to the client — undici's
    // "fetch failed" carries a `cause` chain whose text includes the
    // upstream host and port. Log the full detail server-side only.
    console.error('[api-proxy]', request.method, upstreamPath, error);
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      return Response.json({detail: 'Upstream request timed out'}, {status: 504});
    }
    return Response.json({detail: 'Upstream service unavailable'}, {status: 502});
  }

  const responseHeaders = new Headers(upstream.headers);
  for (const name of HOP_BY_HOP_HEADERS) responseHeaders.delete(name);
  // Undici exposes separate Set-Cookie values via getSetCookie(). Re-append
  // them individually; folding OAuth's access, refresh and user cookies into
  // one comma-separated header makes browsers keep only the first cookie.
  const setCookies = upstream.headers.getSetCookie?.() ?? [];
  if (setCookies.length) {
    responseHeaders.delete('set-cookie');
    for (const cookie of setCookies) responseHeaders.append('set-cookie', cookie);
  }

  // Never let a redirect hand the browser the backend's real origin.
  const location = responseHeaders.get('location');
  if (location?.startsWith(apiBase)) {
    responseHeaders.set('location', `/api${location.slice(apiBase.length)}`);
  }

  // Constructing a Response with a non-null body on one of these statuses
  // throws (`Response with null body status cannot have body`).
  // /auth/reset-password returns 204 on its happy path, so this is a real
  // case, not a hypothetical one.
  const noBody =
    upstream.status === 204 ||
    upstream.status === 205 ||
    upstream.status === 304 ||
    request.method === 'HEAD';

  return new Response(noBody ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
  handler as HEAD,
  handler as OPTIONS,
};
