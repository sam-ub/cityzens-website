/**
 * Homepage impact counters from `GET /hubs/impact`.
 * Readings are shown as `14k+`; registered Cityzens and runs as `1,200+`;
 * hubs and countries as exact counts. Youths mobilised is UrbanBetter's
 * programme-wide figure, set here (it counts people reached at activations
 * who never registered on the platform).
 */
import {apiFetch, HUBS} from '@/lib/api';

export type PublicImpact = {
  air_quality_readings: number;
  registered_users: number;
  runs: number;
  hubs: number;
  countries: number;
};

export type ImpactFigure = {
  id: 'readings' | 'mobilised' | 'registered' | 'runs' | 'hubs' | 'countries';
  value: string;
};

/** Youths mobilised across the programme. Update when UrbanBetter reports a new figure. */
export const YOUTHS_MOBILISED = 12_000;

const EMPTY: PublicImpact = {
  air_quality_readings: 0,
  registered_users: 0,
  runs: 0,
  hubs: 0,
  countries: 0,
};

/** `14823` → `14k+`, `1802178` → `1.8m+`. Under 1,000 stays as `842+`. */
export function formatReadings(count: number): string {
  if (count >= 1_000_000) {
    const millions = Math.floor(count / 100_000) / 10;
    const label = Number.isInteger(millions) ? String(millions) : millions.toFixed(1);
    return `${label}m+`;
  }
  if (count >= 1000) return `${Math.floor(count / 1000)}k+`;
  return `${count}+`;
}

export function formatPlus(count: number, locale: string): string {
  return `${new Intl.NumberFormat(locale).format(count)}+`;
}

export function toImpactFigures(impact: PublicImpact, locale: string): ImpactFigure[] {
  return [
    {id: 'readings', value: formatReadings(impact.air_quality_readings)},
    {id: 'mobilised', value: formatPlus(YOUTHS_MOBILISED, locale)},
    {id: 'registered', value: formatPlus(impact.registered_users, locale)},
    {id: 'runs', value: formatPlus(impact.runs, locale)},
    {id: 'hubs', value: String(impact.hubs)},
    {id: 'countries', value: String(impact.countries)},
  ];
}

export async function getPublicImpact(): Promise<PublicImpact> {
  try {
    return await apiFetch<PublicImpact>(HUBS.impact, {next: {revalidate: 60}});
  } catch (error) {
    console.error('[public-impact] failed to load impact totals', error);
    return EMPTY;
  }
}
