/** Single import surface for the API layer: `import {apiFetch, AUTH, ApiError} from '@/lib/api'`. */

export {apiFetch, apiFetchBlob} from './client';
export type {ApiFetchOptions} from './client';

export {ApiError, isApiError, toApiError} from './errors';
export type {ValidationIssue} from './errors';

export {
  HEALTH,
  AUTH,
  USERS,
  HUBS,
  RUNS,
  PROJECTS,
  COMMS,
  MEDIA,
  AI,
  PROXY_ALLOWED_PREFIXES,
} from './endpoints';

export {
  resolveApiBase,
  CLIENT_API_BASE,
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  SESSION_USER_COOKIE,
  DEFAULT_TIMEOUT_MS,
  BRIEF_TIMEOUT_MS,
  ACCESS_TOKEN_MAX_AGE_FALLBACK,
  REFRESH_TOKEN_MAX_AGE_FALLBACK,
} from './config';

export {decodeJwtExpirySeconds, maxAgeFromToken} from './jwt';

export type {
  UserOut,
  TokenPair,
  LoginResponse,
  RegisterRequest,
  LoginRequest,
  RefreshRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  DetailResponse,
  LeadershipStats,
  HubOverviewStats,
  NetworkOverviewStats,
  UserStats,
  RunOut,
  RunWrite,
  GeoJsonLineString,
  GeoJsonRoute,
  HubOut,
  ProjectOut,
  UserListOut,
  PeopleSummary,
  BookingOut,
  RunParticipantInput,
  RunInvitationOut,
  RunInvitationDetails,
  MediaUploadOut,
  DeviceOut,
  ReadingOut,
  SessionReadingsOut,
  RunReadingsOut,
  ObservationOut,
  RunObservationsOut,
  BriefFacts,
  BriefNarrative,
  BriefDraft,
  SensorFacts,
  SensorReadingPoint,
  ObservationHighlight,
  ProjectStatus,
  ProjectStageStatus,
  ProjectActivationStatus,
  ProjectHubReference,
  ProjectStagePicture,
  ProjectStage,
  ProjectPartner,
  ProjectActivation,
  Project,
  CreateProjectRequest,
  PresignProjectImageRequest,
  PresignProjectImageResponse,
  ProjectImageUploadResponse,
} from './types';
