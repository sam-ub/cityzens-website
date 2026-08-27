/**
 * Every backend path, declared once, as relative paths (never a full URL —
 * `apiFetch` resolves the base depending on server vs. browser context, see
 * `config.ts`). Import these constants instead of writing path strings in
 * components.
 *
 * Status as of this writing: only `/health` and `/auth/*` are implemented.
 * `USERS`, `HUBS`, `RUNS`, `COMMS`, `MEDIA`, `AI` are routers mounted on the
 * backend with these prefixes but currently declare ZERO routes — every
 * path below those banners is a placeholder shape, calling any of them
 * returns 404 today. Do not wire them into UI yet.
 *
 * There is no `/auth/me`, no `/users/me`, and no `/auth/logout` endpoint.
 * Logout will be a purely client-side token/cookie clear until the backend
 * adds token revocation.
 */

export const HEALTH = '/health' as const;

export const AUTH = {
  register: '/auth/register',
  login: '/auth/login',
  refresh: '/auth/refresh',
  forgotPassword: '/auth/forgot-password',
  resetPassword: '/auth/reset-password',
  googleLogin: '/auth/google/login', // UNIMPLEMENTED — currently raises 501
  googleCallback: '/auth/google/callback', // UNIMPLEMENTED — currently raises 501/500
} as const;

/**
 * NOT IMPLEMENTED — the router is mounted on the backend with this prefix
 * but declares zero routes. Every path below is a placeholder shape; calling
 * one today returns 404.
 */
export const USERS = {
  me: '/users/me',
  list: '/users',
  role: (userId: number) => `/users/${userId}/role` as const,
} as const;

/**
 * NOT IMPLEMENTED — the router is mounted on the backend with this prefix
 * but declares zero routes. Every path below is a placeholder shape; calling
 * one today returns 404.
 */
export const HUBS = {
  list: '/hubs',
  byId: (hubId: string) => `/hubs/${hubId}` as const,
  members: (hubId: string) => `/hubs/${hubId}/members` as const,
} as const;

/**
 * NOT IMPLEMENTED — the router is mounted on the backend with this prefix
 * but declares zero routes. Every path below is a placeholder shape; calling
 * one today returns 404.
 */
export const RUNS = {
  list: '/runs',
  byId: (runId: string) => `/runs/${runId}` as const,
  join: (runId: string) => `/runs/${runId}/join` as const,
  track: (runId: string) => `/runs/${runId}/track` as const,
} as const;

/**
 * NOT IMPLEMENTED — the router is mounted on the backend with this prefix
 * but declares zero routes. Every path below is a placeholder shape; calling
 * one today returns 404.
 */
export const COMMS = {
  announcements: '/comms/announcements',
  notify: '/comms/notify',
} as const;

/**
 * NOT IMPLEMENTED — the router is mounted on the backend with this prefix
 * but declares zero routes. Every path below is a placeholder shape; calling
 * one today returns 404.
 */
export const MEDIA = {
  presignUpload: '/media/presign-upload',
  presignDownload: (key: string) => `/media/${key}/presign-download` as const,
  byKey: (key: string) => `/media/${key}` as const,
} as const;

/**
 * NOT IMPLEMENTED — the router is mounted on the backend with this prefix
 * but declares zero routes. Every path below is a placeholder shape; calling
 * one today returns 404.
 */
export const AI = {
  chat: '/ai/chat',
  conversations: '/ai/conversations',
  conversation: (id: string) => `/ai/conversations/${id}` as const,
} as const;

/**
 * Router prefixes the proxy (src/app/api/[...path]/route.ts) will forward.
 * Anything outside this list gets a 404 from the proxy without the backend
 * ever seeing the request — this is what keeps the catch-all route from
 * becoming an open relay to the full backend surface. Adding a new backend
 * router means adding its prefix here.
 */
export const PROXY_ALLOWED_PREFIXES = [
  HEALTH,
  '/auth',
  '/users',
  '/hubs',
  '/runs',
  '/comms',
  '/media',
  '/ai',
] as const;
