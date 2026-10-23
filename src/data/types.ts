export type HubStatus = 'live' | 'coming';

export interface Hub {
  id: string;
  city: string;
  /** Display name — always "{city} Hub". */
  name: string;
  country: string;
  lat: number;
  lng: number;
  status: HubStatus;
  /** Larger hubs get a prominent map pin. */
  major: boolean;
  /** Hub card image on the hubs listing page. */
  image: string;
  /** Short description for the hubs listing. */
  summary: string;
  /** Number on the Our reach map and its legend (in the order hubs joined). */
  mapNumber?: number;
  /** The local organisation that hosts the hub. */
  host?: HubHost;
}

export interface HubHost {
  name: string;
  /** Initials shown until a logo is added. */
  short: string;
  /** Logo under /public, e.g. '/hosts/ludi.png'. */
  logo?: string;
  url?: string;
}

export interface HeroBeat {
  id: string;
  /** Orange lead verb that changes per beat. */
  lead: string;
  /** Stable middle lines (e.g. "the streets"). */
  headline: string[];
  /** Orange trailing phrase that changes per beat. */
  accent: string;
  body: string;
  image: string;
}

export interface CycleStage {
  id: string;
  index: number;
  name: string;
  summary: string;
  detail: string;
  /** Path to the stage scene — swap SVG for photography here. */
  image: string;
}

export interface WhoWeAreSlide {
  id: string;
  title: string;
  body: string;
  image: string;
}

export interface ImpactStat {
  id: string;
  value: string;
  label: string;
}

export interface Testimonial {
  id: string;
  quote: string;
  name: string;
  country: string;
  accent: 'orange' | 'cyan';
}

export interface EventItem {
  id: string;
  /** ISO date (YYYY-MM-DD) used for sorting and Join/View CTA. */
  date: string;
  title: string;
  summary: string;
  image: string;
  /** Hub ids coordinating this program. */
  hubIds: string[];
  /** Social hashtags without the leading #. */
  hashtags: string[];
  kind: 'run' | 'data-walk' | 'training' | 'program';
}

export type ProjectStatus = 'upcoming' | 'live' | 'completed';
export type ProjectStageStatus = 'done' | 'live' | 'upcoming';
export type ProjectStageKind =
  | 'start'
  | 'media-training'
  | 'scoping'
  | 'activation'
  | 'campaign'
  | 'decision-makers';

export interface ProjectStat {
  value: string;
  label: string;
}

export interface ProjectMedia {
  id: string;
  type: 'image' | 'video';
  src: string;
  alt: string;
  caption?: string;
}

export interface ProjectPartner {
  name: string;
  role: string;
  logo?: string;
}

export interface Activation {
  id: string;
  projectSlug: string;
  name: string;
  date: string;
  location: string;
  hubId: string;
  image: string;
  summary: string;
  participants?: number;
  sensors?: string[];
  distanceKm?: number;
  pmAverage?: number;
  portalRunId?: string;
  /** Public slug of the backend run, for the link to its run experience page. */
  runSlug?: string;
  registrationOpen?: boolean;
  /** Not run yet: the card links to the run page to sign up instead of to its evidence. */
  upcoming?: boolean;
}

export interface ProjectStage {
  id: string;
  order: number;
  kind: ProjectStageKind;
  title: string;
  dateLabel: string;
  status: ProjectStageStatus;
  summary: string;
  body: string;
  media: ProjectMedia[];
  activationId?: string;
  /** ISO dates of the stage, used to place the project's runs inside the stage they happened in. */
  startDate?: string;
  endDate?: string;
  /** Optional downloads for this stage, e.g. {label: 'Training report', href: '/reports/c4ciii-training.pdf', detail: 'PDF · 1.8 MB'}. Without a label the button reads "Download report". */
  reports?: Array<{label?: string; href: string; detail?: string; filename?: string}>;
  finding?: {
    value: string;
    label: string;
    note?: string;
  };
  quote?: {
    text: string;
    name: string;
    role: string;
  };
}

export interface ProjectObjective {
  title: string;
  text?: string;
}

export interface Project {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  body: string[];
  status: ProjectStatus;
  startDate: string;
  endDate?: string;
  location: string;
  hubIds: string[];
  hashtags: string[];
  heroImage: string;
  introImage: string;
  sponsors: ProjectPartner[];
  stats: ProjectStat[];
  /** Optional. Shown as numbered cards under the project overview. */
  objectives?: ProjectObjective[];
  stages: ProjectStage[];
  gallery: ProjectMedia[];
  downloads: Array<{
    label: string;
    href?: string;
    detail: string;
  }>;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  image: string;
}

export interface Post {
  id: string;
  category: string;
  title: string;
  excerpt: string;
  href: string;
  image: string;
}

export type EarnedLevel = 'runner' | 'run-tracker' | 'run-leader';

export type StaffRole =
  | 'hub-coordinator'
  | 'supervisor'
  | 'comms'
  | 'admin';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  earnedLevel: EarnedLevel;
  staffRoles: StaffRole[];
  hubId: string | null;
}
