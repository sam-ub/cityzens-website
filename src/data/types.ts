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

export type EarnedLevel = 'cityzen' | 'run-tracker' | 'run-leader';

export type StaffRole =
  | 'hub-coordinator'
  | 'supervisor'
  | 'comms'
  | 'admin';

export interface SessionUser {
  id: string;
  name: string;
  initials: string;
  earnedLevel: EarnedLevel;
  staffRoles: StaffRole[];
  hubId: string | null;
}
