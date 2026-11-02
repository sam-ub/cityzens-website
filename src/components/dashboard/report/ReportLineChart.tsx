/**
 * A small static SVG line chart for the report: PM2.5 band shading, an axis
 * that stops at `yCap` (▲ marks values above it), optional shaded windows
 * (hotspots) and reference lines (WHO guideline, typical level).
 */
import {useId} from 'react';

export type ChartSeries = {
  color: string;
  /** [x, value]; a null value breaks the line. */
  points: Array<[number, number | null]>;
  width?: number;
  label?: string;
};

export type ChartWindow = {from: number; to: number; rank: number};
export type ChartRefLine = {y: number; color: string; dash: string};

const PAD = {l: 30, r: 10, t: 14, b: 24};
const BANDS = [
  {to: 12, fill: 'rgba(46,163,91,0.10)'},
  {to: 35.4, fill: 'rgba(227,196,42,0.14)'},
  {to: 55.4, fill: 'rgba(230,138,42,0.12)'},
  {to: Infinity, fill: 'rgba(220,59,42,0.06)'},
];

export function ReportLineChart({
  series,
  xMax,
  xTicks,
  yCap = 100,
  windows = [],
  lines = [],
  height = 150,
  width = 320,
  label,
}: {
  series: ChartSeries[];
  xMax: number;
  xTicks: Array<{x: number; label: string}>;
  yCap?: number;
  windows?: ChartWindow[];
  lines?: ChartRefLine[];
  height?: number;
  /** viewBox width: the chart scales to its box, so a wide box wants a wide viewBox. */
  width?: number;
  label: string;
}) {
  const W = width;
  const clip = useId().replace(/:/g, '');
  const plotW = W - PAD.l - PAD.r;
  const plotH = height - PAD.t - PAD.b;
  const X = (x: number) => PAD.l + (Math.max(0, Math.min(xMax, x)) / (xMax || 1)) * plotW;
  const Y = (v: number) => PAD.t + plotH - (Math.min(v, yCap) / yCap) * plotH;

  let lo = 0;
  const bands = BANDS.map((band) => {
    const from = lo;
    const to = Math.min(band.to, yCap);
    lo = to;
    return to > from ? {y: Y(to), h: Y(from) - Y(to), fill: band.fill} : null;
  }).filter(Boolean) as Array<{y: number; h: number; fill: string}>;

  const paths = series.map((s) => {
    let d = '';
    let pen = false;
    for (const [x, v] of s.points) {
      if (v == null || !Number.isFinite(v)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(v).toFixed(1)} `;
      pen = true;
    }
    return d.trim();
  });

  // One ▲ per cluster of values above the cap, labelled with the cluster's highest value.
  const spikes: Array<{x: number; v: number; color: string}> = [];
  for (const s of series) {
    let cluster: {x: number; v: number} | null = null;
    for (const [x, v] of s.points) {
      if (v == null || v <= yCap) continue;
      const px = X(x);
      if (cluster && px - X(cluster.x) < 26) {
        if (v > cluster.v) cluster = {x, v};
        continue;
      }
      if (cluster) spikes.push({...cluster, color: s.color});
      cluster = {x, v};
    }
    if (cluster) spikes.push({...cluster, color: s.color});
  }

  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label={label}>
      <defs>
        <clipPath id={clip}>
          <rect x={PAD.l} y={PAD.t} width={plotW} height={plotH} />
        </clipPath>
      </defs>
      {bands.map((b, i) => (
        <rect key={i} x={PAD.l} y={b.y} width={plotW} height={b.h} fill={b.fill} />
      ))}
      {windows.map((w) => (
        <rect
          key={`w${w.rank}`}
          x={X(w.from)}
          y={PAD.t}
          width={Math.max(3, X(w.to) - X(w.from))}
          height={plotH}
          fill={w.rank === 1 ? 'rgba(243,114,46,0.2)' : 'rgba(1,19,67,0.08)'}
        />
      ))}
      {lines.map((l, i) => (
        <line key={i} x1={PAD.l} x2={PAD.l + plotW} y1={Y(l.y)} y2={Y(l.y)} stroke={l.color} strokeWidth={1} strokeDasharray={l.dash} />
      ))}
      <g fontFamily="Inter, sans-serif" fontSize={9.5} fill="rgba(1,19,67,0.55)">
        <text x={PAD.l - 5} y={Y(0) + 3} textAnchor="end">0</text>
        <text x={PAD.l - 5} y={Y(yCap / 2) + 3} textAnchor="end">{Math.round(yCap / 2)}</text>
        <text x={PAD.l - 5} y={Y(yCap) + 3} textAnchor="end">{yCap}+</text>
        {xTicks.map((tick, i) => (
          <text
            key={i}
            x={X(tick.x)}
            y={height - 8}
            textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 && X(tick.x) > W - 30 ? 'end' : 'middle'}
          >
            {tick.label}
          </text>
        ))}
      </g>
      <g clipPath={`url(#${clip})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
        {paths.map((d, i) => (d ? <path key={i} d={d} stroke={series[i].color} strokeWidth={series[i].width ?? 1.8} /> : null))}
      </g>
      {spikes.map((s, i) => (
        <g key={`s${i}`} fontFamily="Inter, sans-serif" fontSize={9.5} fontWeight={700} fill="#7E1F2D">
          <path d={`M${X(s.x)} ${PAD.t - 10} l-4 6 h8 z`} />
          <text x={X(s.x) + 6} y={PAD.t - 4}>{Math.round(s.v)}</text>
        </g>
      ))}
      {windows.map((w) => {
        const cx = X(w.from) + Math.max(3, X(w.to) - X(w.from)) / 2;
        return (
          <g key={`b${w.rank}`} fontFamily="Inter, sans-serif" fontSize={9} fontWeight={700} textAnchor="middle">
            <circle cx={cx} cy={PAD.t + plotH - 7} r={6.5} fill={w.rank === 1 ? '#F3722E' : '#011343'} />
            <text x={cx} y={PAD.t + plotH - 4} fill="#fff">{w.rank}</text>
          </g>
        );
      })}
    </svg>
  );
}
