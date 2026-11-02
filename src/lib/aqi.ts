/**
 * PM2.5 categories shared by the data portal's overview (run list, map dots,
 * date strip). These are the same US EPA breakpoints the run dashboard in
 * `components/data-portal/initPortal.ts` uses, so a run's colour is the same
 * before and after it is opened.
 */
export type Pm25Band = {
  /** Upper bound of the band, in µg/m³. */
  max: number;
  label: string;
  /** Swatch / dot colour. */
  color: string;
  /** Text colour that stays readable on a white or tinted background. */
  text: string;
  /** Soft background for a pill showing a value in this band. */
  tint: string;
};

export const PM25_BANDS: Pm25Band[] = [
  {max: 12.0, label: 'Good', color: '#2EA35B', text: '#1E7A45', tint: 'rgba(46,163,91,0.14)'},
  {max: 35.4, label: 'Moderate', color: '#E3C42A', text: '#8A6206', tint: 'rgba(227,196,42,0.22)'},
  {max: 55.4, label: 'Unhealthy for Sensitive Groups', color: '#E68A2A', text: '#9C4E0C', tint: 'rgba(230,138,42,0.2)'},
  {max: 150.4, label: 'Unhealthy', color: '#DC3B2A', text: '#C62D1E', tint: 'rgba(220,59,42,0.16)'},
  {max: 250.4, label: 'Very Unhealthy', color: '#9448B4', text: '#6F2A91', tint: 'rgba(148,72,180,0.16)'},
  {max: Number.POSITIVE_INFINITY, label: 'Hazardous', color: '#7E1F2D', text: '#8C1C2B', tint: 'rgba(126,31,45,0.16)'},
];

export function pm25Band(value: number): Pm25Band {
  return PM25_BANDS.find((band) => value <= band.max) ?? PM25_BANDS[PM25_BANDS.length - 1];
}

/** Legend rows: the lower bound of each band and its colour. */
export function pm25Legend(): Array<{from: number; to: number | null; color: string; label: string}> {
  return PM25_BANDS.map((band, index) => ({
    from: index === 0 ? 0 : PM25_BANDS[index - 1].max,
    to: Number.isFinite(band.max) ? band.max : null,
    color: band.color,
    label: band.label,
  }));
}
