/**
 * Response/request shapes for the backend's implemented surface.
 *
 * These mirror the FastAPI Pydantic models verbatim — snake_case, no
 * camelCase mapping layer. There are no callers yet to justify one; add a
 * mapping layer only once real conversion work needs it.
 *
 * `UserOut` is mapped to the UI's `SessionUser` at the session boundary.
 */

export type UserOut = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  hub_id: number | null;
  whatsapp_number: string | null;
  sex: string;
  user_location_country: string | null;
  short_bio: string | null;
  profile_photo_url: string | null;
  runner: boolean;
  run_tracker: boolean;
  run_leader: boolean;
  is_active: boolean;
  is_verified: boolean;
};

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
};

/**
 * What POST /auth/login actually returns: tokens plus who just logged in, so
 * the client can render a name/role without a second round-trip. (There is
 * still no /users/me — /auth/refresh keeps returning a bare TokenPair, since
 * by then the client already knows who the user is.)
 */
export type LoginResponse = TokenPair & {
  user: UserOut;
};

export type RegisterRequest = {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  hub_id: number | null;
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type RefreshRequest = {
  refresh_token: string;
};

export type ForgotPasswordRequest = {
  email: string;
};

export type ResetPasswordRequest = {
  token: string;
  new_password: string;
};

export type DetailResponse = {
  detail: string;
};

export type LeadershipStats = {
  runs_created: number;
  awaiting_approval: number;
};

export type HubOverviewStats = {
  members: number;
  pending_approvals: number;
  upcoming_runs: number;
};

export type NetworkOverviewStats = {
  people: number;
  live_hubs: number;
  coordinators: number;
  media_tasks: number;
};

export type UserStats = {
  role: string;
  km_collected: number;
  points_collected: number;
  runs_joined: number;
  training_completed: number | null;
  leadership: LeadershipStats | null;
  hub: HubOverviewStats | null;
  network: NetworkOverviewStats | null;
};

export type TrainingQuizAttempt = {
  score: number;
  total: number;
  passed: boolean;
  completed_at: string | null;
};

export type TrainingProgress = {
  completed_item_ids: string[];
  quiz_attempts: Record<string, TrainingQuizAttempt>;
};

export type RunOut = {
  id: number;
  public_slug: string;
  run_name: string | null;
  run_description: string | null;
  run_distance: number | null;
  route?: GeoJsonRoute | null;
  /** ISO date, `YYYY-MM-DD`. */
  date: string | null;
  starting_time: string | null;
  city: string | null;
  country: string | null;
  starting_address: string | null;
  end_address: string | null;
  hub_ref_id: number | null;
  hub_name?: string | null;
  organiser_id: number | null;
  organiser_email_address?: string | null;
  cct_status: string | null;
  run_image?: string | null;
  project_id?: number | null;
  whatsapp_group_chat_link?: string | null;
  participant_count?: number;
  is_joined?: boolean;
  /** Still taking registrations: until an hour after the start, in the run's local time. */
  registration_open?: boolean;
  /** ISO datetime (UTC) when registration closes; null without a date. */
  registration_closes_at?: string | null;
  sensor_package_names: string[];
};

export type GeoJsonLineString = {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: {type: 'LineString'; coordinates: Array<[number, number]>};
};

export type GeoJsonRoute =
  | GeoJsonLineString
  | {type: 'LineString'; coordinates: Array<[number, number]>};

export type RunWrite = {
  run_name: string;
  description: string;
  image_url: string;
  date: string;
  start_time: string;
  starting_address: string;
  country: string;
  hub_ref_id: number;
  project_id?: number;
  whatsapp_link: string;
  sensor_package_names: string[];
  route: GeoJsonLineString;
};

export type GoogleRouteImportOut = {
  route: GeoJsonLineString;
};

export type AssignableSensorOut = {
  sensor_package_name: string;
  hub_id: number | null;
  hub_name: string | null;
  city: string | null;
};

export type JoinRunOut = {
  booking: BookingOut;
  whatsapp_group_chat_link: string;
};

export type HubOut = {
  id?: number;
  _id?: number;
  name?: string | null;
  hub_name?: string | null;
  hub_city?: string | null;
  city?: string | null;
  country?: string | null;
  hub_address?: string | null;
  hosting_organisation?: string | null;
  members?: RoleCounts;
};

export type RoleCounts = {
  total: number;
  runners: number;
  run_trackers: number;
  run_leaders: number;
  hub_coordinators: number;
  supervisors: number;
  admins: number;
};

export type NetworkSummary = RoleCounts & {hubs: number};

export type ProjectOut = {
  id: number;
  name?: string | null;
  project_name?: string | null;
  title?: string | null;
};

export type UserListOut = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  whatsapp_number: string | null;
  hub_id: number | null;
  role: string;
  runner: boolean;
  run_tracker: boolean;
  run_leader: boolean;
  last_login_at: string | null;
  training_completed: number;
};

export type PeopleSummary = {
  total: number;
  runners: number;
  run_trackers: number;
  run_leaders: number;
};

export type BookingOut = {
  id: number;
  run_id: number | null;
  runner_id: number | null;
  runner_first_name: string | null;
  runner_last_name: string | null;
  runner_shirt_size: string | null;
  email_address: string | null;
  whatsapp_number: string | null;
  /** Consent terms version the runner agreed to; null for older or organiser-added bookings. */
  consent_version?: string | null;
  consent_given_at?: string | null;
};

export type RunParticipantInput = {
  user_id: number;
  shirt_size?: string;
  whatsapp_number?: string;
};

export type RunInvitationOut = {
  token?: string;
  email?: string;
  detail?: string;
};

export type RunInvitationDetails = {
  email: string;
  run: RunOut;
  accepted?: boolean;
  expires_at?: string | null;
};

export type MediaUploadOut = {
  file_url?: string;
  object_key?: string;
  url?: string;
  key?: string;
  image_url?: string;
};

export type DeviceOut = {
  sensor_package_name: string;
  city: string | null;
  hub_id: number | null;
};

export type DeviceCondition = 'working' | 'faulty' | 'retired';
export type DeviceReportStatus = 'open' | 'in_progress' | 'resolved';

export type ManagedDeviceOut = DeviceOut & {
  id: number;
  hub_name: string | null;
  device_condition: DeviceCondition;
  created_at: string | null;
  updated_at: string | null;
};

export type DeviceReportOut = {
  id: number;
  device_sensor_package_name: string;
  device_id: number | null;
  hub_id: number | null;
  hub_name: string | null;
  reporter_id: number;
  reporter_name: string | null;
  issue_details: string;
  picture_url: string | null;
  status: DeviceReportStatus;
  resolution_notes: string | null;
  reported_at: string;
  updated_at: string;
  resolved_at: string | null;
};

export type NotificationOut = {
  id: number;
  type: string;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

export type FeedbackOut = {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  title: string;
  description: string;
  picture_url: string | null;
  created_at: string;
};

export type FeedbackCreate = {
  title: string;
  description: string;
  picture_url: string | null;
};

export type ReadingOut = {
  time: string;
  latitude: number | null;
  longitude: number | null;
  pm2_5: number | null;
  pm10: number | null;
  pm1: number | null;
  rh: number | null;
  f: number | null;
  pm2_5_airquality: string | null;
};

export type SessionReadingsOut = {
  id: number;
  title: string | null;
  start_time_local: string | null;
  end_time_local: string | null;
  city: string | null;
  sensor_package_name: string | null;
  sensor_name: string | null;
  measurements_count: number | null;
  pm2_5_average_value: number | null;
  pm10_average_value: number | null;
  pm1_average_value: number | null;
  device: DeviceOut | null;
  readings: ReadingOut[];
};

/**
 * `readings_total` counts every measurement across the run's sessions, not
 * the number returned. Pass `per_session` to get an evenly spaced sample from
 * each session instead of one `limit`/`offset` page shared across all of them
 * — a shared page is spent on whichever sensors started first, leaving the
 * rest empty.
 */
export type RunReadingsOut = {
  run_id: number;
  sessions: SessionReadingsOut[];
  readings_total: number;
  readings_returned: number;
  limit: number;
  offset: number;
  per_session: number | null;
};

/**
 * `positive_features_spot` / `negative_features_spot` come straight from
 * Spotteron as Postgres array literals (`{Traffic,Waste management}`), not
 * JSON arrays.
 */
export type ObservationOut = {
  root_id: number;
  spotted_at: string | null;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
  description: string | null;
  image: string | null;
  images_path: string[] | null;
  positive_features_spot: string | null;
  negative_features_spot: string | null;
  observation_type_on_the_move: string | null;
};

/**
 * One row of `GET /aircast-sessions` (see docs/portal-sessions-endpoint.md).
 * Mirrors the `aircast_sessions` table.
 */
export type AircastSessionOut = {
  id: number;
  title: string | null;
  start_time_local: string | null;
  end_time_local: string | null;
  city: string | null;
  sensor_package_name: string | null;
  measurements_count: number | null;
  pm2_5_average_value: number | null;
  /** A representative point for the session (e.g. its first located reading). */
  latitude: number | null;
  longitude: number | null;
  /** Set when the session belongs to an organised run. */
  run_id: number | null;
};

export type AircastSessionsOut = {
  sessions: AircastSessionOut[];
  total: number;
  limit: number;
  offset: number;
};

/** `GET /aircast-sessions/cities`: cities with public sessions, busiest first. */
export type SessionCityOut = {
  /** Normalised key to send back as `city` ("addis ababa"). */
  key: string;
  label: string;
  sessions: number;
};

/** `GET /aircast-sessions/{id}/readings`: same shape as RunReadingsOut, one session. */
export type AircastSessionReadingsOut = Omit<RunReadingsOut, 'run_id'> & {
  session_id: number;
  /** Null for a personal recording. */
  run_id: number | null;
};

export type RunObservationsOut = {
  run_id: number;
  observations: ObservationOut[];
  observations_total: number;
  limit: number;
  offset: number;
};

export type TagCount = {
  label: string;
  count: number;
};

export type PeakReading = {
  pm2_5: number;
  time: string | null;
  latitude: number | null;
  longitude: number | null;
  air_quality: string | null;
};

export type SensorReadingPoint = {
  time: string;
  pm2_5: number;
  latitude: number | null;
  longitude: number | null;
};

export type SensorFacts = {
  session_id: number;
  name: string;
  sensor_package_name?: string | null;
  readings_count: number;
  duration_minutes: number | null;
  mean_pm2_5: number | null;
  max_pm2_5: number | null;
  min_pm2_5: number | null;
  aqi_band: string | null;
  readings: SensorReadingPoint[];
  has_data: boolean;
};

export type AirQualityFacts = {
  sensor_count: number;
  sensor_names: string[];
  sensors: SensorFacts[];
  readings_count: number;
  duration_minutes: number | null;
  mean_pm2_5: number | null;
  max_pm2_5: number | null;
  min_pm2_5: number | null;
  aqi_band: string | null;
  peak: PeakReading | null;
  has_data: boolean;
};

export type ObservationHighlight = {
  root_id: number;
  description: string | null;
  image_url: string | null;
  tags: string[];
  spotted_at: string | null;
};

export type ObservationFacts = {
  total: number;
  positive_tags: TagCount[];
  negative_tags: TagCount[];
  types: TagCount[];
  snippets: string[];
  photo_urls: string[];
  positive_highlights: ObservationHighlight[];
  negative_highlights: ObservationHighlight[];
  has_data: boolean;
};

export type HeatSensorFacts = {
  sensor_package_name: string;
  readings_count: number;
  mean_temperature: number | null;
  min_temperature: number | null;
  max_temperature: number | null;
  mean_humidity: number | null;
  min_humidity: number | null;
  max_humidity: number | null;
};

export type HeatFacts = {
  readings_count: number;
  sensor_count: number;
  sensors: HeatSensorFacts[];
  mean_temperature: number | null;
  min_temperature: number | null;
  max_temperature: number | null;
  mean_humidity: number | null;
  min_humidity: number | null;
  max_humidity: number | null;
  has_data: boolean;
};

export type HeatPointOut = {
  id: number;
  sensor_package_name: string;
  latitude: number;
  longitude: number;
  temperature: number;
  humidity: number;
  recorded_at: string;
};

export type HeatReadingsOut = {
  run_id: number;
  summary: HeatFacts;
  points: HeatPointOut[];
};

/** Where a story-map photo sits in the story. `start_group` and `end_group` are compulsory. */
export type StorySlot = 'start_group' | 'process' | 'end_group';

export type StoryPhotoOut = {
  id: number;
  slot: StorySlot;
  caption: string | null;
  image_url: string;
  created_at: string;
};

/** The run, as the story map's opening slide describes it. */
export type StoryRunOut = {
  id: number;
  name: string | null;
  description: string | null;
  date: string | null;
  starting_time: string | null;
  starting_address: string | null;
  city: string | null;
  country: string | null;
  hub_name: string | null;
  project_name: string | null;
  distance_km: number | null;
  participant_count: number;
};

/** GET /runs/{id}/story: the coordinator's photos and whether the story map can open. */
export type RunStoryOut = {
  run_id: number;
  run: StoryRunOut;
  photos: StoryPhotoOut[];
  has_gps_track: boolean;
  /** Compulsory slots that still have no photo. */
  missing_slots: StorySlot[];
  /** Both group photos uploaded and the run has a GPS track. */
  ready: boolean;
};

export type HeatUpload = {
  sensor_package_name: string;
  points: Array<{
    recorded_at: string;
    latitude: number;
    longitude: number;
    temperature: number;
    humidity: number;
  }>;
};

export type BriefFacts = {
  run_id: number;
  run_name: string | null;
  run_description: string | null;
  run_image: string | null;
  date: string | null;
  starting_time: string | null;
  city: string | null;
  country: string | null;
  starting_address: string | null;
  hub_name: string | null;
  project_name: string | null;
  organiser_name: string | null;
  distance_km: number | null;
  participant_count: number;
  air_quality: AirQualityFacts;
  observations: ObservationFacts;
  heat?: HeatFacts;
};

export type BriefNarrative = {
  headline: string;
  what_we_did: string;
  findings: string[];
  lived_experience: string;
  recommendations: string[];
  ask: string;
};

export type BriefDraft = {
  facts: BriefFacts;
  narrative: BriefNarrative;
};

/**
 * What the report page works out in the browser (hotspots, plain words, data
 * checks, per-sensor stats), sent with the PowerPoint export so the slides
 * show the same sections. Text is already translated. Times are epoch ms of
 * the local wall clock, as the report charts use them.
 */
export type BriefExportStat = {label: string; value: string; note?: string | null};
export type BriefExportTextBlock = {title: string; items: string[]};

export type BriefExportHotspotCard = {
  rank: number;
  name: string;
  where: string;
  tags: string[];
  confirmed: boolean;
  levels: string[];
  details: BriefExportStat[];
  photos: string[];
};

export type BriefExportReport = {
  glance: BriefExportStat[];
  time_label: string | null;
  distance_label: string | null;
  checks: BriefExportTextBlock | null;
  metrics: BriefExportStat[];
  plain: {
    title: string;
    text: string;
    mix: number[];
    mix_label: string;
    health_title: string;
    health: string[];
    note: string | null;
  } | null;
  sensors: Array<{
    name: string;
    subtitle: string;
    stats: BriefExportStat[];
    notes: string[];
    /** [t, PM2.5] */
    chart: Array<[number, number]>;
    /** [lat, lon, PM2.5] */
    track: Array<[number, number, number]>;
  }>;
  chart_start: number | null;
  chart_end: number | null;
  windows: Array<{start: number; end: number; rank: number}>;
  sensor_caption: string | null;
  hotspots: {
    eyebrow: string;
    title: string;
    intro: string;
    map_title: string;
    legend: string[];
    route: Array<[number, number, number]>;
    shapes: Array<{rank: number; colour: string; confirmed: boolean; line: Array<[number, number]>; pin: [number, number]}>;
    items: BriefExportHotspotCard[];
    none: string | null;
    more: string | null;
  } | null;
  heat_missing: string | null;
  /** Heat stress (Heat Index), only for runs with heat-logger data. */
  heat?: {
    section_title: string;
    note: string;
    tiles: Array<{label: string; value: string; note: string | null; colour: string | null; text_colour: string | null}>;
    time_title: string;
    time_note: string;
    bands: Array<{label: string; minutes: number; colour: string}>;
    finding: string;
    hotspots_title: string;
    hotspots_intro: string;
    hotspots_none: string | null;
    hotspot_items: BriefExportHotspotCard[];
    checks_title: string;
    checks: string[];
  } | null;
  linked: BriefExportTextBlock | null;
  analysts: {
    eyebrow: string;
    title: string;
    columns: string[];
    rows: string[][];
    methods_title: string;
    methods: string[];
  } | null;
};

export type ProjectStatus =
  | 'draft'
  | 'upcoming'
  | 'live'
  | 'completed'
  | 'cancelled';

export type ProjectStageStatus = 'upcoming' | 'live' | 'completed';

export type ProjectActivationStatus =
  | 'draft'
  | 'pending'
  | 'publish'
  | 'published'
  | 'approved'
  | 'changes'
  | 'completed'
  | 'cancelled';

export type ProjectHubReference = {
  id: number;
  name: string | null;
  city: string | null;
  country: string | null;
};

export type ProjectStagePicture = {
  id: number;
  url: string;
  alt_text: string | null;
  caption: string | null;
  position: number;
};

export type ProjectStage = {
  id: number;
  name: string;
  description: string | null;
  position: number;
  status: ProjectStageStatus;
  start_date: string | null;
  end_date: string | null;
  participant_count: number | null;
  pictures: ProjectStagePicture[];
  report_url: string | null;
  report_filename: string | null;
};

export type PartnerOut = {
  id: number;
  name: string;
  website_url: string | null;
  logo_url: string | null;
};

/** Mirrors `app/modules/insight_briefs/schemas.py`. */
export type InsightBriefOut = {
  id: number;
  hub_id: number;
  hub_name: string | null;
  title: string;
  file_name: string;
  file_size: number;
  created_at: string;
};

export type InsightBriefWrite = {
  hub_id: number;
  title: string;
  object_key: string;
  file_name: string;
};

export type PartnerWrite = {
  name: string;
  website_url?: string | null;
  logo_url: string;
};

export type ProjectPartner = {
  id: number;
  name: string;
  website_url: string | null;
  logo_url: string | null;
};

export type ProjectActivation = {
  id: number;
  name: string;
  description: string | null;
  status: ProjectActivationStatus;
  hub_id: number | null;
  date: string | null;
  location: string | null;
};

export type Project = {
  id: number;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  status: ProjectStatus;
  created_by_id: number;
  created_at: string;
  updated_at: string;
  objectives: string[];
  hubs: ProjectHubReference[];
  stages: ProjectStage[];
  activations: ProjectActivation[];
  partners: ProjectPartner[];
};

export type CreateProjectRequest = {
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  status: ProjectStatus;
  hub_ids: number[];
  stages: Array<{
    name: string;
    description?: string;
    status: ProjectStageStatus;
    start_date?: string;
    end_date?: string;
    participant_count?: number | null;
    pictures: Array<{
      url: string;
      alt_text?: string;
      caption?: string;
    }>;
    report_url?: string;
    report_filename?: string;
  }>;
  partner_ids: number[];
  objectives: string[];
};

export type PresignProjectImageRequest = {
  file_name: string;
  content_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';
  size_bytes: number;
  project_name: string;
  stage_name: string;
  stage_position: number;
};

export type PresignProjectReportRequest = {
  file_name: string;
  size_bytes: number;
  project_name: string;
  stage_name: string;
  stage_position: number;
};

export type PresignProjectImageResponse = {
  upload_method: 'POST';
  upload_url: string;
  upload_fields: Record<string, string>;
  object_key: string;
  file_url: string;
  expires_in: number;
};

export type ProjectImageUploadResponse = {
  object_key: string;
  file_url: string;
};

/* ─────────────  Blog: cityzen_backend app/modules/blog/schemas.py  ───────────── */

export type BlogCategoryKey = 'lived_experience' | 'citizen_science' | 'field_notes' | 'hubs' | 'climate';
export type BlogStatusOut = 'draft' | 'review' | 'changes' | 'published' | 'declined';

export type BlogAuthorOut = {
  id: number | null;
  /** First name and last initial, e.g. "Ifeoluwa A." */
  name: string;
  initials: string;
  role: string | null;
  bio: string | null;
  photo_url: string | null;
};

export type BlogHubOut = {id: number; name: string | null; city: string | null};

export type BlogRunOut = {
  id: number;
  title: string | null;
  date: string | null;
  distance_km: number | null;
  participant_count: number;
};

/** A post in a list: no body. */
export type BlogPostCardOut = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  cover_url: string | null;
  category: BlogCategoryKey;
  tags: string[];
  hub: BlogHubOut | null;
  author: BlogAuthorOut;
  published_at: string | null;
  word_count: number;
  read_minutes: number;
  read_count: number;
  featured: boolean;
};

export type BlogPostPublicOut = BlogPostCardOut & {body: string; run: BlogRunOut | null};

/** A post in the dashboard; `can_edit` / `can_review` are for the signed-in viewer. */
export type BlogPostOut = BlogPostPublicOut & {
  status: BlogStatusOut;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  consent_confirmed_at: string | null;
  reviewed_at: string | null;
  reviewer_name: string | null;
  review_note: string | null;
  can_edit: boolean;
  can_review: boolean;
};

/** POST /blog/posts and PATCH /blog/posts/{id}. The summary is built from `body`; the hub from the writer's profile. */
export type BlogPostWrite = {
  title?: string;
  body?: string;
  cover_url?: string | null;
  category?: BlogCategoryKey;
  tags?: string[];
  run_id?: number | null;
};
