/**
 * Turns the backend's `GET /runs` list into the hub / year / run options the
 * data portal filter bar offers.
 *
 * Hubs are derived from `runs.city` — matching how the backend links a run to
 * a hub (`runs.city` -> `hubs.hub_city`) — plus every hub in the public hub
 * list, so hubs without a run yet are still offered (with no runs).
 * Runs with no city or no date still get an option rather than silently
 * disappearing from the catalogue. A run becomes archive data at 00:00 UTC
 * on its own date, so that day is included. Only later dates are left out.
 */
import type {RunOut} from '@/lib/api';
import {hubs as publicHubs} from '@/data/hubs';

export const UNASSIGNED_HUB = 'unassigned';
export const UNDATED_YEAR = 'undated';

export type PortalHubOption = {
  id: string;
  label: string;
};

export type PortalRunOption = {
  id: number;
  label: string;
  hubId: string;
  year: string;
  dateLabel: string;
  /** Run name without the date (falls back to "Run <id>"). */
  name: string;
  /** ISO `YYYY-MM-DD`, or null when the run has no date. */
  date: string | null;
  slug: string;
  city: string | null;
  hubName: string | null;
  startingTime: string | null;
  startingAddress: string | null;
  distanceKm: number | null;
  participants: number | null;
  projectId: number | null;
  /** Sensor packages assigned to the run (some may never upload). */
  assignedSensors: number;
};

export type PortalCatalogue = {
  hubs: PortalHubOption[];
  years: string[];
  runs: PortalRunOption[];
};

function titleCaseCity(city: string): string {
  return city
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(' ');
}

/** "Bogotá" and "bogota" are the same hub. */
function hubKey(city: string): string {
  return city.normalize('NFKD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

function formatDateLabel(date: string | null): string {
  if (!date) return 'No date';
  // Parsed as local midnight, not UTC — `new Date('2026-07-13')` is UTC and
  // renders as the 12th anywhere west of Greenwich.
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Same clock the backend uses for its `upcoming` filter (UTC calendar day).
 * A run dated this day is already past; only a later date is still upcoming. */
function todayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function toRunOption(run: RunOut): PortalRunOption {
  const city = run.city?.trim() ?? '';
  const dateLabel = formatDateLabel(run.date);
  const name = run.run_name?.trim();
  return {
    id: run.id,
    label: name ? `${name} · ${dateLabel}` : `Run ${run.id} · ${dateLabel}`,
    hubId: city ? hubKey(city) : UNASSIGNED_HUB,
    year: run.date?.slice(0, 4) || UNDATED_YEAR,
    dateLabel,
    name: name || `Run ${run.id}`,
    date: run.date ?? null,
    slug: run.public_slug,
    city: city || null,
    hubName: run.hub_name?.trim() || null,
    startingTime: run.starting_time ?? null,
    startingAddress: run.starting_address?.trim() || null,
    distanceKm: typeof run.run_distance === 'number' ? run.run_distance : null,
    participants: typeof run.participant_count === 'number' ? run.participant_count : null,
    projectId: run.project_id ?? null,
    assignedSensors: run.sensor_package_names?.length ?? 0,
  };
}

export function buildPortalCatalogue(runs: RunOut[]): PortalCatalogue {
  const today = todayUtcIso();
  const completed = runs.filter((run) => !(run.date && run.date > today));
  const hubLabels = new Map<string, string>();
  const years = new Set<string>();
  for (const hub of publicHubs) {
    if (hub.status === 'live') hubLabels.set(hubKey(hub.city), hub.city);
  }

  const options = completed.map((run) => {
    const option = toRunOption(run);
    if (!hubLabels.has(option.hubId)) {
      hubLabels.set(
        option.hubId,
        option.hubId === UNASSIGNED_HUB
          ? 'Unassigned'
          : titleCaseCity(run.city?.trim() ?? option.hubId),
      );
    }
    years.add(option.year);
    return option;
  });

  const hubs = [...hubLabels.entries()]
    .map(([id, label]) => ({id, label}))
    .sort((a, b) => {
      if (a.id === UNASSIGNED_HUB) return 1;
      if (b.id === UNASSIGNED_HUB) return -1;
      return a.label.localeCompare(b.label);
    });

  const sortedYears = [...years].sort((a, b) => {
    if (a === UNDATED_YEAR) return 1;
    if (b === UNDATED_YEAR) return -1;
    return b.localeCompare(a);
  });

  return {hubs, years: sortedYears, runs: options};
}

export function runsForFilters(
  catalogue: PortalCatalogue,
  hubId: string,
  year: string,
): PortalRunOption[] {
  return catalogue.runs.filter((run) => run.hubId === hubId && run.year === year);
}

/** The first year that actually has runs for a hub, so switching hub isn't a dead end. */
export function firstYearWithRuns(
  catalogue: PortalCatalogue,
  hubId: string,
): string {
  const match = catalogue.years.find(
    (year) => runsForFilters(catalogue, hubId, year).length > 0,
  );
  return match ?? catalogue.years[0] ?? '';
}
