/**
 * Heat stress: the US National Weather Service Heat Index ("feels like"),
 * worked out from a heat logger's air temperature and relative humidity.
 *
 * Only runs with uploaded heat-logger data have it. The index assumes shade;
 * in direct sun it can feel several degrees hotter.
 */

export type HeatBand = {
  /** The band runs up to (not including) this Heat Index, °C. */
  below: number;
  label: string;
  /** Swatch / route colour. */
  color: string;
  /** Text colour that stays readable on white or the tint. */
  text: string;
  /** Soft background for a pill. */
  tint: string;
};

/** NWS levels (80, 90, 103 and 125 °F), rounded to whole °C. */
export const HEAT_BANDS: HeatBand[] = [
  {below: 27, label: 'No concern', color: '#8FB9A0', text: '#3F5E4B', tint: 'rgba(143,185,160,0.2)'},
  {below: 32, label: 'Caution', color: '#E3C42A', text: '#7A5A00', tint: 'rgba(227,196,42,0.22)'},
  {below: 39, label: 'Extreme caution', color: '#E68A2A', text: '#9C4E0C', tint: 'rgba(230,138,42,0.2)'},
  {below: 52, label: 'Danger', color: '#DC3B2A', text: '#A52A1C', tint: 'rgba(220,59,42,0.16)'},
  {below: Number.POSITIVE_INFINITY, label: 'Extreme danger', color: '#8B1E3F', text: '#6E1430', tint: 'rgba(139,30,63,0.16)'},
];

/** Heat Index at or above this is "Extreme caution or worse". */
export const HEAT_EXTREME_CAUTION = 32;

export function heatBand(heatIndex: number): HeatBand {
  return HEAT_BANDS.find((band) => heatIndex < band.below) ?? HEAT_BANDS[HEAT_BANDS.length - 1];
}

export function heatBandIndex(heatIndex: number): number {
  const index = HEAT_BANDS.findIndex((band) => heatIndex < band.below);
  return index < 0 ? HEAT_BANDS.length - 1 : index;
}

/**
 * Heat Index in °C from air temperature (°C) and relative humidity (%).
 * The NWS method: Steadman's simple formula when it is mild, otherwise the
 * Rothfusz regression with its low- and high-humidity adjustments.
 */
export function heatIndexC(temperatureC: number, humidity: number): number {
  if (!Number.isFinite(temperatureC) || !Number.isFinite(humidity)) return Number.NaN;
  const T = (temperatureC * 9) / 5 + 32;
  const RH = Math.min(100, Math.max(0, humidity));
  let hi = 0.5 * (T + 61 + (T - 68) * 1.2 + RH * 0.094);
  if ((hi + T) / 2 >= 80) {
    hi =
      -42.379 +
      2.04901523 * T +
      10.14333127 * RH -
      0.22475541 * T * RH -
      0.00683783 * T * T -
      0.05481717 * RH * RH +
      0.00122874 * T * T * RH +
      0.00085282 * T * RH * RH -
      0.00000199 * T * T * RH * RH;
    if (RH < 13 && T >= 80 && T <= 112) hi -= ((13 - RH) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    else if (RH > 85 && T >= 80 && T <= 87) hi += ((RH - 85) / 10) * ((87 - T) / 5);
  }
  return ((hi - 32) * 5) / 9;
}

/** One sentence shown wherever the Heat Index appears. */
export const HEAT_INDEX_NOTE =
  'The heat index is how hot it feels in the shade. In direct sun it can feel several degrees hotter. Best for comparing places on the same walk.';

/** Minutes spent in each band, from time-ordered points ({t: ms, hi: °C}). Gaps over 5 minutes are not counted. */
export function minutesPerHeatBand(points: Array<{t: number; hi: number}>): number[] {
  const minutes = HEAT_BANDS.map(() => 0);
  const sorted = [...points].filter((p) => Number.isFinite(p.t) && Number.isFinite(p.hi)).sort((a, b) => a.t - b.t);
  for (let i = 1; i < sorted.length; i++) {
    const gap = (sorted[i].t - sorted[i - 1].t) / 60_000;
    if (gap <= 0 || gap > 5) continue;
    minutes[heatBandIndex(sorted[i - 1].hi)] += gap;
  }
  return minutes;
}
