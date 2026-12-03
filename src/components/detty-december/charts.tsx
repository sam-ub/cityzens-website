'use client';

import {pm25Band} from '@/lib/aqi';
import {DECEMBER, type Month} from '@/lib/detty-december';

export type Series = {
  label: string;
  color: string;
  dashed?: boolean;
  values: Array<number | null>;
};

function niceDomain(values: number[], minSpan: number): [number, number] {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const pad = (hi - lo) * 0.12;
  return [lo - pad, hi + pad];
}

function ticks([lo, hi]: [number, number], count = 4): number[] {
  const raw = (hi - lo) / count;
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50].find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(2)));
  return out;
}

/** Years along the bottom, one line per series; the chosen year is marked and clickable. */
export function YearChart({
  years,
  series,
  highlight,
  unit,
  minSpan = 1,
  onPickYear,
  ariaLabel,
}: {
  years: number[];
  series: Series[];
  highlight: number;
  unit: string;
  minSpan?: number;
  onPickYear?: (index: number) => void;
  ariaLabel: string;
}) {
  const W = 360;
  const H = 168;
  const left = 34;
  const right = 10;
  const top = 12;
  const bottom = 24;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (!all.length) return null;
  const domain = niceDomain(all, minSpan);
  const x = (i: number) => left + (years.length === 1 ? 0.5 : i / (years.length - 1)) * (W - left - right);
  const y = (v: number) => top + (1 - (v - domain[0]) / (domain[1] - domain[0])) * (H - top - bottom);

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={ariaLabel}>
        {ticks(domain).map((v) => (
          <g key={v}>
            <line x1={left} x2={W - right} y1={y(v)} y2={y(v)} stroke="#011343" strokeOpacity={0.08} />
            <text x={left - 6} y={y(v) + 3.5} textAnchor="end" fontSize={10} fill="#011343" fillOpacity={0.55}>
              {v % 1 ? v.toFixed(1) : v}
            </text>
          </g>
        ))}
        <text x={4} y={top - 2} fontSize={9.5} fill="#011343" fillOpacity={0.55}>
          {unit}
        </text>
        <rect x={x(highlight) - 13} y={top - 4} width={26} height={H - top - bottom + 8} rx={6} fill="#25A9E0" fillOpacity={0.12} />
        {years.map((year, i) => (
          <text
            key={year}
            x={x(i)}
            y={H - 7}
            textAnchor="middle"
            fontSize={10}
            fontWeight={i === highlight ? 700 : 400}
            fill="#011343"
            fillOpacity={i === highlight ? 0.95 : 0.6}
          >
            {year}
          </text>
        ))}
        {series.map((s) => {
          const points = s.values.map((v, i) => (v == null ? null : ([x(i), y(v)] as const)));
          const path = points.reduce((d, p, i) => {
            if (!p) return d;
            const move = i === 0 || !points[i - 1];
            return `${d}${move ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`;
          }, '');
          return (
            <g key={s.label}>
              <path d={path} fill="none" stroke={s.color} strokeWidth={2.25} strokeDasharray={s.dashed ? '5 4' : undefined} strokeLinejoin="round" />
              {points.map((p, i) =>
                p ? (
                  <circle key={i} cx={p[0]} cy={p[1]} r={i === highlight ? 4.5 : 3} fill={s.dashed ? '#fff' : s.color} stroke={s.color} strokeWidth={1.75}>
                    <title>{`${s.label}, ${years[i]}: ${s.values[i]!.toFixed(1)} ${unit}`}</title>
                  </circle>
                ) : null,
              )}
            </g>
          );
        })}
        {onPickYear
          ? years.map((year, i) => (
              <rect
                key={year}
                x={x(i) - 15}
                y={0}
                width={30}
                height={H}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => onPickYear(i)}
              >
                <title>{String(year)}</title>
              </rect>
            ))
          : null}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-navy/70">
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <svg width="18" height="6" aria-hidden>
              <line x1="0" x2="18" y1="3" y2="3" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? '4 3' : undefined} />
            </svg>
            {s.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

const MONTH_FMT = new Map<string, Intl.DateTimeFormat>();
export function monthLabel(month: string, locale: string, long = false): string {
  const key = `${locale}:${long}`;
  if (!MONTH_FMT.has(key)) {
    MONTH_FMT.set(key, new Intl.DateTimeFormat(locale, long ? {month: 'long', year: 'numeric'} : {month: 'short'}));
  }
  const [y, m] = month.split('-').map(Number);
  return MONTH_FMT.get(key)!.format(new Date(Date.UTC(y, m - 1, 15)));
}

/** Monthly PM2.5 bars coloured by band, December 2025 outlined, the WHO daily guideline dashed. */
export function MonthlyBars({
  months,
  who,
  locale,
  ariaLabel,
  whoLabel,
}: {
  months: Month[];
  who: number;
  locale: string;
  ariaLabel: string;
  whoLabel: string;
}) {
  const rows = months.filter((m) => m.pm25 != null);
  if (!rows.length) return null;
  const W = 360;
  const H = 150;
  const left = 30;
  const right = 6;
  const top = 12;
  const bottom = 22;
  const max = Math.max(who * 1.25, ...rows.map((m) => m.pm25!)) * 1.08;
  const slot = (W - left - right) / rows.length;
  const y = (v: number) => top + (1 - v / max) * (H - top - bottom);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={ariaLabel}>
      {ticks([0, max], 3).map((v) => (
        <g key={v}>
          <line x1={left} x2={W - right} y1={y(v)} y2={y(v)} stroke="#011343" strokeOpacity={0.08} />
          <text x={left - 5} y={y(v) + 3.5} textAnchor="end" fontSize={10} fill="#011343" fillOpacity={0.55}>
            {v}
          </text>
        </g>
      ))}
      {rows.map((m, i) => {
        const december = m.month === DECEMBER;
        const value = m.pm25!;
        const bx = left + i * slot + slot * 0.15;
        const bw = slot * 0.7;
        return (
          <g key={m.month}>
            <rect
              x={bx}
              y={y(value)}
              width={bw}
              height={Math.max(1, y(0) - y(value))}
              rx={2}
              fill={pm25Band(value).color}
              stroke={december ? '#011343' : 'none'}
              strokeWidth={december ? 2 : 0}
            >
              <title>{`${monthLabel(m.month, locale, true)}: ${value.toFixed(1)} µg/m³`}</title>
            </rect>
            <text
              x={bx + bw / 2}
              y={H - 7}
              textAnchor="middle"
              fontSize={9.5}
              fontWeight={december ? 700 : 400}
              fill={december ? '#F3722E' : '#011343'}
              fillOpacity={december ? 1 : 0.6}
            >
              {monthLabel(m.month, locale).slice(0, 3)}
            </text>
          </g>
        );
      })}
      <line x1={left} x2={W - right} y1={y(who)} y2={y(who)} stroke="#011343" strokeWidth={1.25} strokeDasharray="5 4" />
      <text x={W - right} y={y(who) - 4} textAnchor="end" fontSize={9.5} fill="#011343" fillOpacity={0.75}>
        {whoLabel}
      </text>
    </svg>
  );
}
