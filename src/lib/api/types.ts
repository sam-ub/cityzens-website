/**
 * Response/request shapes for the backend's implemented surface.
 *
 * These mirror the FastAPI Pydantic models verbatim — snake_case, no
 * camelCase mapping layer. There are no callers yet to justify one; add a
 * mapping layer only once real conversion work needs it.
 *
 * `UserOut` is NOT the same shape as `SessionUser` in `@/data/types` — that
 * type carries `earnedLevel`, `staffRoles[]`, and `hubId`, none of which
 * `UserOut` exposes (the backend has a single `role` string plus separate
 * `runner`/`run_tracker`/`run_leader` booleans that aren't in this response
 * at all, and no hub membership field). Reconciling the two is work for the
 * pass that actually wires up auth, not this scaffolding.
 */

export type UserOut = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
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
  pictures: ProjectStagePicture[];
};

export type ProjectPartner = {
  id: number;
  name: string;
  role: string | null;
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
    pictures: Array<{
      url: string;
      alt_text?: string;
      caption?: string;
    }>;
  }>;
  activations: Array<{
    name: string;
    hub_id?: number;
    description?: string;
    date?: string;
    location?: string;
  }>;
  partners: Array<{
    name: string;
    role?: string;
    website_url?: string;
    logo_url?: string;
  }>;
};

export type PresignProjectImageRequest = {
  file_name: string;
  content_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';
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
