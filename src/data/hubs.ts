import type { Hub } from './types';

/** URL segment for hub detail pages, e.g. lagos → lagos_hub */
export function hubSlug(id: string): string {
  return `${id.replace(/-/g, '_')}_hub`;
}

/** Reverse of hubSlug: lagos_hub → lagos */
export function hubIdFromSlug(slug: string): string | null {
  if (!slug.endsWith('_hub')) return null;
  return slug.slice(0, -4).replace(/_/g, '-');
}

/**
 * Fourteen live hubs across Africa, South America, and Asia.
 */
export const hubs: Hub[] = [
  {
    id: 'lagos',
    city: 'Lagos',
    name: 'Lagos Hub',
    country: 'Nigeria',
    lat: 6.5244,
    lng: 3.3792,
    status: 'live',
    major: true,
    mapNumber: 1,
    host: {name: 'Lagos Urban Development Initiative (LUDI)', short: 'LUDI'},
    image: '/hero/01-run.jpg',
    summary:
      'Our flagship West African hub — morning runs, air-quality walks, and youth-led advocacy along the Lekki–Victoria Island corridor.',
  },
  {
    id: 'accra',
    city: 'Accra',
    name: 'Accra Hub',
    country: 'Ghana',
    lat: 5.6037,
    lng: -0.187,
    status: 'live',
    major: true,
    mapNumber: 2,
    host: {name: 'Green Africa Youth Organisation (GAYO)', short: 'GAYO'},
    image: '/posts/climate-week.jpg',
    summary:
      'Coastal runs and citizen science from Osu to Jamestown, turning street data into climate action.',
  },
  {
    id: 'nairobi',
    city: 'Nairobi',
    name: 'Nairobi Hub',
    country: 'Kenya',
    lat: -1.2921,
    lng: 36.8219,
    status: 'live',
    major: true,
    mapNumber: 3,
    host: {name: 'Kounkey Design Initiative (KDI)', short: 'KDI'},
    image: '/scenes/stage-02-activating.jpg',
    summary:
      'East Africa’s hub for active mobility, sensor walks, and neighbourhood-level evidence.',
  },
  {
    id: 'bogota',
    city: 'Bogota',
    name: 'Bogota Hub',
    country: 'Colombia',
    lat: 4.711,
    lng: -74.0721,
    status: 'live',
    major: true,
    mapNumber: 11,
    host: {name: 'Movilizatorio, Metele Pedal', short: 'MOV'},
    image: '/hero/03-decisions.jpg',
    summary:
      'Andean cityzens pairing ciclovía energy with citizen science for cleaner city air.',
  },
  {
    id: 'johannesburg',
    city: 'Johannesburg',
    name: 'Johannesburg Hub',
    country: 'South Africa',
    lat: -26.2041,
    lng: 28.0473,
    status: 'live',
    major: true,
    mapNumber: 4,
    host: {name: 'The South African Institute of International Affairs (SAIIA)', short: 'SAIIA'},
    image: '/hero/02-insight.jpg',
    summary:
      'Highveld cityzens collecting air and heat data across Joburg’s densest corridors.',
  },
  {
    id: 'gaborone',
    city: 'Gaborone',
    name: 'Gaborone Hub',
    country: 'Botswana',
    lat: -24.6282,
    lng: 25.9231,
    status: 'live',
    major: false,
    mapNumber: 12,
    host: {name: 'Society of Road Safety Ambassadors (SORSA)', short: 'SORSA'},
    image: '/scenes/stage-03-diagnosing.jpg',
    summary:
      'Botswana’s hub building a youth evidence base for cooler, healthier streets.',
  },
  {
    id: 'freetown',
    city: 'Freetown',
    name: 'Freetown Hub',
    country: 'Sierra Leone',
    lat: 8.4657,
    lng: -13.2317,
    status: 'live',
    major: false,
    mapNumber: 10,
    host: {name: 'Youth Climate Council', short: 'YCC'},
    image: '/scenes/who-01-empower.jpg',
    summary:
      'Peninsula cityzens mapping heat, air, and walkability across Freetown’s hills and waterfront.',
  },
  {
    id: 'bangkok',
    city: 'Bangkok',
    name: 'Bangkok Hub',
    country: 'Thailand',
    lat: 13.7563,
    lng: 100.5018,
    status: 'live',
    major: true,
    mapNumber: 7,
    host: {name: 'Urban Design and Development Center', short: 'UDDC'},
    image: '/scenes/stage-06-campaign.jpg',
    summary:
      'Our Asian bridge — urban runs and citizen science through Bangkok’s densest neighbourhoods.',
  },
  {
    id: 'abuja',
    city: 'Abuja',
    name: 'Abuja Hub',
    country: 'Nigeria',
    lat: 9.0765,
    lng: 7.3986,
    status: 'live',
    major: false,
    mapNumber: 6,
    host: {name: 'Green Knowledge Foundation', short: 'GKF'},
    image: '/scenes/who-02-data.jpg',
    summary:
      'Capital-city cityzens mapping heat, traffic, and green space across Abuja’s districts.',
  },
  {
    id: 'antananarivo',
    city: 'Antananarivo',
    name: 'Antananarivo Hub',
    country: 'Madagascar',
    lat: -18.8792,
    lng: 47.5079,
    status: 'live',
    major: false,
    mapNumber: 5,
    host: {name: 'Malagasy Mianala', short: 'MM'},
    image: '/scenes/who-03-evidence.jpg',
    summary:
      'Highland cityzens measuring air and mobility across Antananarivo’s hillsides.',
  },
  {
    id: 'cape-town',
    city: 'Cape Town',
    name: 'Cape Town Hub',
    country: 'South Africa',
    lat: -33.9249,
    lng: 18.4241,
    status: 'live',
    major: false,
    mapNumber: 9,
    host: {name: 'Black Girls Rising', short: 'BGR'},
    image: '/hero/04-future.jpg',
    summary:
      'Mountain-to-sea cityzens documenting air quality, heat, and walkability across the Mother City.',
  },
  {
    id: 'kampala',
    city: 'Kampala',
    name: 'Kampala Hub',
    country: 'Uganda',
    lat: 0.3476,
    lng: 32.5825,
    status: 'live',
    major: false,
    mapNumber: 13,
    host: {name: 'Green Africa Youth Organisation (GAYO)', short: 'GAYO'},
    image: '/posts/first-run.jpg',
    summary:
      'Hill-city runs and neighbourhood data walks shaping healthier streets across Kampala.',
  },
  {
    id: 'addis-ababa',
    city: 'Addis Ababa',
    name: 'Addis Ababa Hub',
    country: 'Ethiopia',
    lat: 9.032,
    lng: 38.7469,
    status: 'live',
    major: false,
    mapNumber: 8,
    host: {name: 'The Urban Center', short: 'UC'},
    image: '/scenes/stage-01-scoping.jpg',
    summary:
      'Highland capital cityzens collecting evidence on air, heat, and active mobility.',
  },
  {
    id: 'dakar',
    city: 'Dakar',
    name: 'Dakar Hub',
    country: 'Senegal',
    lat: 14.7167,
    lng: -17.4677,
    status: 'live',
    major: false,
    mapNumber: 14,
    host: {name: 'adansonia.green', short: 'AG'},
    image: '/hero/01-run.jpg',
    summary:
      'Atlantic-coast cityzens mapping air quality, heat, and walkability across Dakar.',
  },
];

export const hubById = (id: string) => hubs.find((h) => h.id === id);

export const hubBySlug = (slug: string) => {
  const id = hubIdFromSlug(slug);
  return id ? hubById(id) : undefined;
};

export const liveHubs = hubs.filter((h) => h.status === 'live');

/** Hubs sorted A–Z by display name (for nav dropdowns, listings). */
export const hubsAlphabetical = [...hubs].sort((a, b) =>
  a.name.localeCompare(b.name),
);

export const hubStats = {
  live: liveHubs.length,
  countries: new Set(liveHubs.map((h) => h.country)).size,
  continents: 3,
  goal: 100,
};
