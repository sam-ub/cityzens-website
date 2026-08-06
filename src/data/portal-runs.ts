/**
 * Mock run catalogue for the data portal filter UI.
 * Every option currently resolves to the Pretoria activation dataset;
 * swap `activationKey` / data paths when the backend is ready.
 */

export type PortalActivationKey = 'pretoria-2026-07-13';

export type PortalHubOption = {
  id: string;
  label: string;
};

export type PortalRunOption = {
  id: string;
  label: string;
  hubId: string;
  year: string;
  dateLabel: string;
  /** Which packaged dataset to load — all mock rows point at Pretoria for now. */
  activationKey: PortalActivationKey;
};

export const PORTAL_HUBS: PortalHubOption[] = [
  {id: 'pretoria', label: 'Pretoria'},
  {id: 'lagos', label: 'Lagos'},
  {id: 'accra', label: 'Accra'},
  {id: 'nairobi', label: 'Nairobi'},
  {id: 'johannesburg', label: 'Johannesburg'},
  {id: 'cape-town', label: 'Cape Town'},
];

export const PORTAL_YEARS = ['2026', '2025', '2024'] as const;

export const PORTAL_RUNS: PortalRunOption[] = [
  {
    id: 'pretoria-acaf-20260713',
    label: 'Africa Clean Air Forum run',
    hubId: 'pretoria',
    year: '2026',
    dateLabel: '13 Jul 2026',
    activationKey: 'pretoria-2026-07-13',
  },
  {
    id: 'lagos-lekki-demo',
    label: 'Lekki morning sensor walk',
    hubId: 'lagos',
    year: '2026',
    dateLabel: 'Demo run',
    activationKey: 'pretoria-2026-07-13',
  },
  {
    id: 'accra-osu-demo',
    label: 'Osu–Jamestown air walk',
    hubId: 'accra',
    year: '2026',
    dateLabel: 'Demo run',
    activationKey: 'pretoria-2026-07-13',
  },
  {
    id: 'nairobi-cbd-demo',
    label: 'CBD active-mobility loop',
    hubId: 'nairobi',
    year: '2025',
    dateLabel: 'Demo run',
    activationKey: 'pretoria-2026-07-13',
  },
  {
    id: 'jhb-inner-demo',
    label: 'Inner-city livability circuit',
    hubId: 'johannesburg',
    year: '2025',
    dateLabel: 'Demo run',
    activationKey: 'pretoria-2026-07-13',
  },
  {
    id: 'cpt-sea-point-demo',
    label: 'Sea Point coastal walk',
    hubId: 'cape-town',
    year: '2024',
    dateLabel: 'Demo run',
    activationKey: 'pretoria-2026-07-13',
  },
];

export const DEFAULT_PORTAL_HUB = 'pretoria';
export const DEFAULT_PORTAL_YEAR = '2026';

export function runsForFilters(hubId: string, year: string): PortalRunOption[] {
  return PORTAL_RUNS.filter((run) => run.hubId === hubId && run.year === year);
}

export function getPortalRun(id: string): PortalRunOption | undefined {
  return PORTAL_RUNS.find((run) => run.id === id);
}
