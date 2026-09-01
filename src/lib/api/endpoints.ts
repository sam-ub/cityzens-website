/**
 * Every backend path, declared once, as relative paths (never a full URL —
 * `apiFetch` resolves the base depending on server vs. browser context, see
 * `config.ts`). Import these constants instead of writing path strings in
 * components.
 *
 * Status as of this writing: `/health`, `/auth/*`, `GET /users/me/stats`,
 * the run/readings routes, and the project list/detail/create routes are
 * implemented. Project image presigning is also implemented under `MEDIA`.
 * `HUBS`, `COMMS`, and `AI` still declare zero routes —
 * calling them returns 404.
 *
 * There is no `/auth/me`, no `/users/me` profile, and no `/auth/logout`
 * endpoint. Logout is a client-side cookie clear until the backend adds
 * token revocation.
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

export const USERS = {
  me: '/users/me', // UNIMPLEMENTED
  meStats: '/users/me/stats',
  list: '/users', // UNIMPLEMENTED
  role: (userId: number) => `/users/${userId}/role` as const, // UNIMPLEMENTED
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

export const RUNS = {
  list: '/runs',
  byId: (runId: number) => `/runs/${runId}` as const,
  readings: (runId: number) => `/runs/${runId}/readings` as const,
  join: (runId: number) => `/runs/${runId}/join` as const, // UNIMPLEMENTED
  track: (runId: number) => `/runs/${runId}/track` as const, // UNIMPLEMENTED
} as const;

export const PROJECTS = {
  list: '/projects',
  byId: (projectId: number) => `/projects/${projectId}` as const,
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

export const MEDIA = {
  uploadProjectImage: '/media/project-images',
  presignUpload: '/media/presign-upload',
  presignDownload: (key: string) => `/media/${key}/presign-download` as const, // UNIMPLEMENTED
  byKey: (key: string) => `/media/${key}` as const, // UNIMPLEMENTED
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
  '/projects',
  '/comms',
  '/media',
  '/ai',
] as const;
