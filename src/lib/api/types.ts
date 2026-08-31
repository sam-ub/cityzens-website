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
