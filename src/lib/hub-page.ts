/**
 * Hub pages: what a hub's coordinators write about their hub (edited in the
 * dashboard under "Hub page"), plus the live numbers, runs, people and blog
 * posts the API adds. Shapes mirror `app/modules/hubs/schemas.py`.
 */
import {apiFetch, HUBS, isApiError} from '@/lib/api';

export type HubStat = {value: string; label: string};
export type HubTheme = {title: string; body: string | null};
export type HubActivity = {title: string; body: string};
export type HubHighlight = {title: string; body: string; image_url: string | null; link_url: string | null};
export type HubPartner = {name: string; kind: 'partner' | 'donor'; logo_url: string | null; url: string | null};
export type HubSocial = {label: string; url: string};
export type HubPerson = {name: string; role: string; bio: string; photo_url: string | null};

export type HubPageContent = {
  tagline: string;
  intro: string;
  hero_images: string[];
  video_url: string | null;
  stats: HubStat[];
  mission: string;
  what_we_do: string;
  scope: string[];
  themes: HubTheme[];
  sdgs: number[];
  activities: HubActivity[];
  highlights: HubHighlight[];
  people_intro: string;
  coordinators_fallback: HubPerson[];
  partners: HubPartner[];
  address_lines: string[];
  location_image: string | null;
  map_url: string | null;
  socials: HubSocial[];
  radio_note: string;
  cta_image: string | null;
};

export const EMPTY_HUB_PAGE_CONTENT: HubPageContent = {
  tagline: '',
  intro: '',
  hero_images: [],
  video_url: null,
  stats: [],
  mission: '',
  what_we_do: '',
  scope: [],
  themes: [],
  sdgs: [],
  activities: [],
  highlights: [],
  people_intro: '',
  coordinators_fallback: [],
  partners: [],
  address_lines: [],
  location_image: null,
  map_url: null,
  socials: [],
  radio_note: '',
  cta_image: null,
};

export type HubPageHub = {
  id: number;
  name: string | null;
  city: string | null;
  country: string | null;
  address: string | null;
  hosting_organisation: string | null;
  hosting_organisation_url: string | null;
};

export type HubPageRun = {
  id: number;
  name: string | null;
  date: string | null;
  starting_time: string | null;
  starting_location: string | null;
  distance_km: number | null;
  public_slug: string;
  participants: number;
};

export type HubPagePerson = {
  id: number | null;
  name: string;
  initials: string;
  role: string;
  bio: string | null;
  photo_url: string | null;
};

export type HubPageStory = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  cover_url: string | null;
  category: string;
  published_at: string | null;
};

export type HubPageData = {
  slug: string;
  hub: HubPageHub;
  content: HubPageContent;
  updated_at: string | null;
  counts: {cityzens: number; runs_held: number; air_readings: number};
  upcoming_runs: HubPageRun[];
  recent_runs: HubPageRun[];
  coordinators: HubPagePerson[];
  run_leaders: HubPagePerson[];
  stories: HubPageStory[];
};

export type HubPageEdit = {
  hub: HubPageHub;
  slug: string;
  is_published: boolean;
  exists: boolean;
  content: HubPageContent;
  updated_at: string | null;
  can_change_slug: boolean;
};

/** The published page for a hub, or null when it has none (or the API is down). */
export async function getHubPage(slug: string): Promise<HubPageData | null> {
  try {
    return await apiFetch<HubPageData>(HUBS.publicPage(slug), {next: {revalidate: 120}});
  } catch (error) {
    if (!isApiError(error) || error.status !== 404) {
      console.error('[hub-page] could not load hub page', slug, error);
    }
    return null;
  }
}

/** YouTube and Vimeo links as embeddable player URLs; anything else is linked instead. */
export function videoEmbedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${parsed.pathname.slice(1)}`;
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const id = parsed.searchParams.get('v') ?? parsed.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === 'vimeo.com') {
      const id = parsed.pathname.match(/^\/(\d+)/)?.[1];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}
