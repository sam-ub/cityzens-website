/**
 * Public (unauthenticated) run feed for the marketing site — the homepage
 * "Runs & activations" section and the /runs listing.
 *
 * Reads the backend's `GET /runs?upcoming=false` (all published runs, past
 * and future), then splits and orders them the way a visitor expects:
 * upcoming runs first (soonest at the top), then past runs (most recent
 * first). Server-only: it goes through `apiFetch`, which needs `API_URL`.
 */
import {apiFetch, RUNS} from '@/lib/api';
import type {RunOut} from '@/lib/api';

export type PublicRun = {
  id: number;
  slug: string;
  name: string;
  /** ISO date `YYYY-MM-DD`, or null when the organiser has not set one. */
  date: string | null;
  /** `HH:MM`, or null. */
  time: string | null;
  location: string;
  image: string | null;
  summary: string;
  distanceKm: number | null;
  participantCount: number;
  /** The project this run belongs to, when the organiser picked one. */
  projectId?: number | null;
  /** Still taking registrations (the backend's `registration_open`): open until an
      hour after the start in the run's local time, so a run later today is still upcoming. */
  upcoming: boolean;
};

export type PublicRunFeed = {
  upcoming: PublicRun[];
  past: PublicRun[];
  /** Upcoming first, then past — what the homepage grid renders. */
  all: PublicRun[];
};

const EMPTY_FEED: PublicRunFeed = {upcoming: [], past: [], all: []};

/** Today's UTC date: only for the fallback when the backend sends no `registration_open`. */
export function todayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word))
    .join(' ');
}

function locationOf(run: RunOut): string {
  const parts = [run.city?.trim(), run.country?.trim()].filter(Boolean) as string[];
  if (parts.length) return parts.map(titleCase).join(', ');
  return run.hub_name?.trim() || run.starting_address?.trim() || '';
}

export function toPublicRun(run: RunOut, today: string): PublicRun {
  return {
    id: run.id,
    slug: run.public_slug,
    name: run.run_name?.trim() || `Run #${run.id}`,
    date: run.date,
    time: run.starting_time ? run.starting_time.slice(0, 5) : null,
    location: locationOf(run),
    image: run.run_image?.trim() || null,
    summary: run.run_description?.trim() || '',
    distanceKm: run.run_distance ?? null,
    participantCount: run.participant_count ?? 0,
    projectId: run.project_id ?? null,
    // The backend decides, from the run's start time and time zone. The date
    // check is only a fallback for an older backend without the field.
    upcoming: run.registration_open ?? Boolean(run.date && run.date >= today),
  };
}

function compareAsc(a: PublicRun, b: PublicRun): number {
  return (
    (a.date ?? '').localeCompare(b.date ?? '') ||
    (a.time ?? '').localeCompare(b.time ?? '') ||
    a.id - b.id
  );
}

/** Upcoming soonest-first, then past newest-first. Undated runs sink to the bottom of "past". */
export function orderPublicRuns(runs: PublicRun[]): PublicRunFeed {
  const upcoming = runs.filter((run) => run.upcoming).sort(compareAsc);
  const past = runs
    .filter((run) => !run.upcoming)
    .sort((a, b) => {
      if (!a.date && !b.date) return b.id - a.id;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return compareAsc(b, a);
    });
  return {upcoming, past, all: [...upcoming, ...past]};
}

/**
 * Fetches every published run. Failures (backend down, `API_URL` missing)
 * resolve to an empty feed so the marketing pages still render.
 */
export async function getPublicRuns(): Promise<PublicRunFeed> {
  let runs: RunOut[];
  try {
    runs = await apiFetch<RunOut[]>(`${RUNS.list}?upcoming=false`, {
      next: {revalidate: 60},
    });
  } catch (error) {
    console.error('[public-runs] failed to load runs', error);
    return EMPTY_FEED;
  }
  const today = todayUtcIso();
  return orderPublicRuns(runs.map((run) => toPublicRun(run, today)));
}
