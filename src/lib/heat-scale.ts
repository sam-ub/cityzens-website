/**
 * Fixed colour ramps for temperature and humidity. The compare view colours
 * several runs at once, so the scale is shared across them (not stretched to
 * each run's own min–max) and the same colour means the same value everywhere.
 */
export type RgbStop = [number, number, number];

export const TEMPERATURE_STOPS: RgbStop[] = [
  [255, 240, 170],
  [253, 190, 100],
  [243, 114, 46],
  [198, 45, 30],
  [110, 20, 40],
];

export const HUMIDITY_STOPS: RgbStop[] = [
  [230, 240, 250],
  [150, 200, 235],
  [60, 140, 210],
  [20, 70, 150],
];

/** Default ranges, widened when the data goes beyond them. */
export const DEFAULT_TEMPERATURE_RANGE: [number, number] = [24, 36];
export const HUMIDITY_RANGE: [number, number] = [30, 100];

export function rampColor(value: number, [min, max]: [number, number], stops: RgbStop[]): string {
  const t = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
  const scaled = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const [a, b] = [stops[i], stops[i + 1]];
  const mix = a.map((channel, k) => Math.round(channel + (b[k] - channel) * f));
  return `rgb(${mix.join(',')})`;
}

export function rampGradient(stops: RgbStop[]): string {
  return `linear-gradient(90deg, ${stops.map((s) => `rgb(${s.join(',')})`).join(', ')})`;
}
