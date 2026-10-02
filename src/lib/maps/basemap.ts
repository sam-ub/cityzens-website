/**
 * The basemap every map in the app draws on.
 *
 * CARTO's public CDN stopped serving keyless tiles: `basemaps.cartocdn.com`
 * still answers 200, but the PNG it returns is a placeholder stamped "API Key
 * required". OpenStreetMap's own raster tiles need no account or key, so every
 * map reads its basemap from here — one edit swaps the whole app.
 */
import type {Map as LeafletMap, TileLayer, TileLayerOptions} from 'leaflet';

export const BASEMAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const BASEMAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
/** OSM's standard tiles stop at 19; asking for 20 renders grey. */
export const BASEMAP_MAX_ZOOM = 19;

/** Leaflet is always imported dynamically here, so only the parts used are typed. */
type LeafletTileLayerFactory = {
  tileLayer: (url: string, options?: TileLayerOptions) => TileLayer;
};

export function addBasemap(
  L: LeafletTileLayerFactory,
  map: LeafletMap,
  options: TileLayerOptions = {},
): TileLayer {
  return L.tileLayer(BASEMAP_TILE_URL, {
    attribution: BASEMAP_ATTRIBUTION,
    maxZoom: BASEMAP_MAX_ZOOM,
    ...options,
  }).addTo(map);
}
