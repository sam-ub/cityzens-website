/**
 * Every backend path, declared once, as relative paths (never a full URL —
 * `apiFetch` resolves the base depending on server vs. browser context, see
 * `config.ts`). Import these constants instead of writing path strings in
 * components.
 *
 * Keep paths here in sync with the FastAPI routers. Paths the backend does
 * not serve yet are marked `// UNIMPLEMENTED` inline.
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
  me: '/users/me',
  meStats: '/users/me/stats',
  list: '/users',
  summary: '/users/summary',
  role: (userId: number) => `/users/${userId}/role` as const, // UNIMPLEMENTED
} as const;

export const HUBS = {
  list: '/hubs',
  impact: '/hubs/impact',
  networkSummary: '/hubs/network-summary',
  byId: (hubId: string) => `/hubs/${hubId}` as const,
  members: (hubId: string) => `/hubs/${hubId}/members` as const,
  /** Public hub page (coordinators' content + live counts, runs, people, stories). */
  publicPage: (slug: string) => `/hubs/pages/${encodeURIComponent(slug)}` as const,
  /** Coordinator editor: GET loads the page (even unpublished), PUT saves it. */
  page: (hubId: number | string) => `/hubs/${hubId}/page` as const,
} as const;

export const DEVICES = {
  list: '/devices',
  bySensorPackage: (sensorPackageName: string) =>
    `/devices/${encodeURIComponent(sensorPackageName)}` as const,
  reports: '/devices/reports',
  report: (reportId: number) => `/devices/reports/${reportId}` as const,
  createReport: (sensorPackageName: string) =>
    `/devices/${encodeURIComponent(sensorPackageName)}/reports` as const,
} as const;

export const NOTIFICATIONS = {
  list: '/notifications',
  unreadCount: '/notifications/unread-count',
  socketTicket: '/notifications/socket-ticket',
  markRead: (notificationId: number) =>
    `/notifications/${notificationId}/read` as const,
  markAllRead: '/notifications/read-all',
} as const;

export const FEEDBACK = {
  list: '/feedback',
} as const;

/** The training day's Shared Reflections wheel (/portal_training_feedback). */
export const TRAINING_REFLECTIONS = {
  /** Public: score summary, plus this browser's own answer when `?client_id=` is given. */
  summary: '/training-reflections/summary',
  /** Public PUT: create or replace this browser's answer. Admin GET: every written answer. */
  root: '/training-reflections',
} as const;

export const TRAINING = {
  progress: '/training/progress',
  completeItem: (itemId: string) =>
    `/training/items/${encodeURIComponent(itemId)}/complete` as const,
  submitQuiz: (itemId: string) =>
    `/training/items/${encodeURIComponent(itemId)}/quiz` as const,
  certificate: (trackId: string) =>
    `/training/tracks/${encodeURIComponent(trackId)}/certificate` as const,
} as const;

export const RUNS = {
  list: '/runs',
  mine: '/runs/mine',
  pending: '/runs/pending',
  sensors: '/runs/sensors',
  importGoogleRoute: '/runs/import-google-route',
  bySlug: (slug: string) => `/runs/by-slug/${encodeURIComponent(slug)}` as const,
  byId: (runId: number) => `/runs/${runId}` as const,
  readings: (runId: number) => `/runs/${runId}/readings` as const,
  observations: (runId: number) => `/runs/${runId}/observations` as const,
  heat: (runId: number) => `/runs/${runId}/heat` as const,
  aircastSync: (runId: number) => `/runs/${runId}/aircast-sync` as const,
  join: (runId: number) => `/runs/${runId}/join` as const,
  participants: (runId: number) => `/runs/${runId}/participants` as const,
  invitations: (runId: number) => `/runs/${runId}/invitations` as const,
  invitation: (token: string) => `/runs/invitations/${encodeURIComponent(token)}` as const,
  acceptInvitation: (token: string) =>
    `/runs/invitations/${encodeURIComponent(token)}/accept` as const,
  approve: (runId: number) => `/runs/${runId}/approve` as const,
  reject: (runId: number) => `/runs/${runId}/reject` as const,
  track: (runId: number) => `/runs/${runId}/track` as const, // UNIMPLEMENTED
  briefFacts: (runId: number) => `/runs/${runId}/brief/facts` as const,
  briefDraft: (runId: number) => `/runs/${runId}/brief/draft` as const,
  briefExport: (runId: number) => `/runs/${runId}/brief/export` as const,
  story: (runId: number) => `/runs/${runId}/story` as const,
  storyPhotos: (runId: number) => `/runs/${runId}/story/photos` as const,
  storyPhotoPresign: (runId: number) => `/runs/${runId}/story/photos/presign` as const,
  storyPhoto: (runId: number, photoId: number) => `/runs/${runId}/story/photos/${photoId}` as const,
} as const;

export const PROJECTS = {
  list: '/projects',
  byId: (projectId: number) => `/projects/${projectId}` as const,
} as const;

/**
 * Public AirCasting sessions outside the run model (contributed personal
 * recordings as well as run sessions), behind the data portal's "All sensor
 * data" tab. Contract: docs/portal-sessions-endpoint.md.
 */
export const AIRCAST_SESSIONS = {
  list: '/aircast-sessions',
  cities: '/aircast-sessions/cities',
  readings: (sessionId: number) => `/aircast-sessions/${sessionId}/readings` as const,
} as const;

/** The blog: cityzen_backend app/modules/blog/router.py. */
export const BLOG = {
  /** Public: published posts, newest first (no body). */
  published: '/blog/posts',
  /** Public: one published post. */
  bySlug: (slug: string) => `/blog/posts/by-slug/${encodeURIComponent(slug)}` as const,
  /** Public: count a read. */
  reads: (postId: number | string) => `/blog/posts/${postId}/reads` as const,
  mine: '/blog/me/posts',
  reviewQueue: '/blog/review-queue',
  create: '/blog/posts',
  /** GET (signed in), PATCH (writer), DELETE. */
  byId: (postId: number | string) => `/blog/posts/${postId}` as const,
  submit: (postId: number | string) => `/blog/posts/${postId}/submit` as const,
  withdraw: (postId: number | string) => `/blog/posts/${postId}/withdraw` as const,
  approve: (postId: number | string) => `/blog/posts/${postId}/approve` as const,
  requestChanges: (postId: number | string) => `/blog/posts/${postId}/request-changes` as const,
  decline: (postId: number | string) => `/blog/posts/${postId}/decline` as const,
  feature: (postId: number | string) => `/blog/posts/${postId}/feature` as const,
  imagePresign: '/blog/images/presign',
} as const;

/** Hub insight briefs: PDFs on a hub's page. Reads are public; admins upload. */
export const INSIGHT_BRIEFS = {
  list: '/insight-briefs',
  presign: '/insight-briefs/presign',
  byId: (briefId: number) => `/insight-briefs/${briefId}` as const,
  /** Redirects to the PDF. With `download`, the browser saves it instead of opening it. */
  file: (briefId: number, download = false) =>
    `/insight-briefs/${briefId}/file${download ? '?download=true' : ''}` as const,
} as const;

export const PARTNERS = {
  list: '/partners',
  byId: (partnerId: number) => `/partners/${partnerId}` as const,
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
  runImages: '/media/run-images',
  profileImages: '/media/profile-images',
  deviceReportImages: '/media/device-report-images',
  feedbackImages: '/media/feedback-images',
  uploadProjectImage: '/media/project-images',
  uploadProjectReport: '/media/project-reports',
  uploadPartnerLogo: '/media/partner-logos',
  /** Multipart: file, hub_id, kind ("photo" | "logo"). The hub's coordinators and up. */
  uploadHubImage: '/media/hub-images',
  presignUpload: '/media/presign-upload',
  presignReportUpload: '/media/presign-report-upload',
  presignDownload: (key: string) => `/media/${key}/presign-download` as const, // UNIMPLEMENTED
  byKey: (key: string) => `/media/${key}` as const, // UNIMPLEMENTED
} as const;

/**
 * The data portal's agent (run leaders and up). `chat` and `starter` are
 * live; conversations aren't stored yet, so the last two return 404.
 */
export const AI = {
  chat: '/ai/chat',
  starter: '/ai/starter',
  conversations: '/ai/conversations', // UNIMPLEMENTED
  conversation: (id: string) => `/ai/conversations/${id}` as const, // UNIMPLEMENTED
} as const;

/**
 * Router prefixes the proxy (src/app/api/[...path]/route.ts) will forward.
 * Anything outside this list gets a 404 from the proxy without the backend
 * ever seeing the request — this is what keeps the catch-all route from
 * becoming an open relay to the full backend surface. Adding a new backend
 * router means adding its prefix here.
 */
/** Data portal Scoping view: open, fixed sensors (OpenAQ, AirQo) around a hub city. Public. */
export const SCOPING = {
  cities: '/scoping/cities',
  city: (key: string) => `/scoping/cities/${encodeURIComponent(key)}` as const,
  /** Cityzens app (Spotteron) observations in the city, last 24 months. */
  observations: (key: string) => `/scoping/cities/${encodeURIComponent(key)}/observations` as const,
  /** One observation in full, for the side panel. */
  observation: (id: number) => `/scoping/observations/${id}` as const,
  hours: (sensorId: string) => `/scoping/sensors/${encodeURIComponent(sensorId)}/hours` as const,
  /** Open fixed sensors within 5 km of a run's route, hourly around the run. */
  runStatic: (runId: number) => `/scoping/runs/${runId}/static` as const,
} as const;

/** Detty December: public Lagos heat and air-quality explorer (no sign-in). */
export const DETTY_DECEMBER = {
  overview: '/detty-december/overview',
  lgas: '/detty-december/lgas',
  observations: '/detty-december/observations',
  search: '/detty-december/search',
  site: (siteId: string) => `/detty-december/sites/${encodeURIComponent(siteId)}` as const,
  report: '/detty-december/report',
  insight: '/detty-december/report/insight',
  chat: '/detty-december/chat',
  point: '/detty-december/point',
} as const;

export const PROXY_ALLOWED_PREFIXES = [
  HEALTH,
  '/auth',
  '/users',
  '/hubs',
  '/devices',
  '/notifications',
  '/feedback',
  '/training',
  '/training-reflections',
  '/runs',
  '/projects',
  '/aircast-sessions',
  '/partners',
  '/insight-briefs',
  '/blog',
  '/comms',
  '/media',
  '/ai',
  '/scoping',
  '/detty-december',
] as const;
