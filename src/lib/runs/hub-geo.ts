/**
 * Country and map coordinates for a backend hub.
 *
 * `hubs.country` is a column the WordPress export never filled, so most rows
 * come back with it null and a country dropdown built only from the API would
 * be empty. The public hub list in `@/data/hubs` already carries country and
 * lat/lng for every live hub, so it is used as the fallback, matched on city
 * (and hub name, for rows whose city is blank).
 *
 * Hubs that represent "no hub in my city" (`hub_city` is the literal string
 * 'None' in the live data) have no place to centre a map on.
 */
import {hubs as publicHubs} from '@/data/hubs';
import type {HubOut} from '@/lib/api';

export const OTHER_COUNTRY = 'Other';

type HubGeo = {country: string; center: [number, number]};

function normalise(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

const GEO_BY_CITY = new Map<string, HubGeo>();
const GEO_BY_NAME = new Map<string, HubGeo>();

for (const hub of publicHubs) {
  const geo: HubGeo = {country: hub.country, center: [hub.lat, hub.lng]};
  GEO_BY_CITY.set(normalise(hub.city), geo);
  GEO_BY_NAME.set(normalise(hub.name), geo);
  // "Lagos Hub" -> "lagos", so a backend hub_name still matches on city.
  GEO_BY_CITY.set(normalise(hub.name.replace(/\s*hub$/i, '')), geo);
}

function hubCity(hub: HubOut): string {
  return hub.hub_city ?? hub.city ?? '';
}

function hubName(hub: HubOut): string {
  return hub.hub_name ?? hub.name ?? '';
}

/** True for hubs that stand in for "my city has no hub" — nothing to zoom to. */
export function isPlaceholderHub(hub: HubOut): boolean {
  const city = normalise(hubCity(hub));
  return city === '' || city === 'none' || city === 'null' || city === 'other';
}

function geoFor(hub: HubOut): HubGeo | null {
  if (isPlaceholderHub(hub)) return null;
  return (
    GEO_BY_CITY.get(normalise(hubCity(hub))) ??
    GEO_BY_NAME.get(normalise(hubName(hub))) ??
    GEO_BY_CITY.get(normalise(hubName(hub).replace(/\s*hub$/i, ''))) ??
    null
  );
}

/** The hub's country, falling back to the public hub list, then "Other". */
export function hubCountry(hub: HubOut): string {
  const stored = hub.country?.trim();
  if (stored) return stored;
  return geoFor(hub)?.country ?? OTHER_COUNTRY;
}

/** Map centre as Leaflet's [lat, lng], or null when the hub has no city. */
export function hubCenter(hub: HubOut): [number, number] | null {
  return geoFor(hub)?.center ?? null;
}
