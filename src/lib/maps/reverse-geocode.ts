/**
 * Short place names ("Sheikh Mahmoud Road, Silanga") for points on a run,
 * from OpenStreetMap's Nominatim service.
 *
 * Nominatim's usage policy allows at most one request per second and asks
 * that results are cached, so requests go through one queue spaced 1.1 s
 * apart and answers are kept for the page session. For heavier use this
 * should move to the backend (or a hosted geocoder) and be stored with the
 * run.
 */

type NominatimAddress = Partial<
  Record<
    'road' | 'pedestrian' | 'footway' | 'path' | 'neighbourhood' | 'quarter' | 'suburb' | 'city_district' | 'village' | 'town' | 'city',
    string
  >
>;

const ENDPOINT = 'https://nominatim.openstreetmap.org/reverse';
const SPACING_MS = 1100;
const memory = new Map<string, Promise<string | null>>();
let queue: Promise<unknown> = Promise.resolve();

const keyOf = (lat: number, lon: number) => `${lat.toFixed(4)},${lon.toFixed(4)}`;

function readStored(key: string): string | null | undefined {
  try {
    const value = window.sessionStorage.getItem(`geo2:${key}`);
    return value == null ? undefined : value || null;
  } catch {
    return undefined;
  }
}

function store(key: string, value: string | null) {
  try {
    window.sessionStorage.setItem(`geo2:${key}`, value ?? '');
  } catch {
    // Storage can be full or blocked; the in-memory cache still holds it.
  }
}

/** Keep letters, digits and ordinary punctuation; OSM names sometimes carry symbols. */
const tidy = (value: string | undefined) => {
  const clean = value?.replace(/[^\p{L}\p{N}\s'’.,()/-]/gu, '').replace(/\s+/g, ' ').trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : undefined;
};

export function shortPlaceName(address: NominatimAddress | undefined): string | null {
  if (!address) return null;
  const road = tidy(address.road ?? address.pedestrian ?? address.footway ?? address.path);
  const area = tidy(
    address.neighbourhood ?? address.quarter ?? address.suburb ?? address.city_district ?? address.village ?? address.town
  );
  if (road && area && !road.includes(area)) return `${road}, ${area}`;
  return road ?? area ?? tidy(address.city) ?? null;
}

export function reversePlaceName(lat: number, lon: number, signal?: AbortSignal): Promise<string | null> {
  const key = keyOf(lat, lon);
  const cached = memory.get(key);
  if (cached) return cached;
  const stored = typeof window === 'undefined' ? undefined : readStored(key);
  if (stored !== undefined) {
    const done = Promise.resolve(stored);
    memory.set(key, done);
    return done;
  }

  const request = queue.then(async () => {
    if (signal?.aborted) return null;
    const url = `${ENDPOINT}?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&format=jsonv2&zoom=17&addressdetails=1&accept-language=en`;
    try {
      const response = await fetch(url, {signal, headers: {Accept: 'application/json'}});
      if (!response.ok) return null;
      const body = (await response.json()) as {address?: NominatimAddress};
      const name = shortPlaceName(body.address);
      store(key, name);
      return name;
    } catch {
      return null;
    } finally {
      await new Promise((resolve) => setTimeout(resolve, SPACING_MS));
    }
  });
  queue = request.catch(() => null);
  // A failed or aborted lookup shouldn't be cached for the whole session.
  memory.set(key, request);
  void request.then((name) => {
    if (name == null) memory.delete(key);
  });
  return request;
}
