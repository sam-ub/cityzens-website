'use client';

import {useEffect, useState, type ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {pm25Band, PM25_BANDS} from '@/lib/aqi';
import {reversePlaceName} from '@/lib/maps/reverse-geocode';
import type {CompareRunData} from '@/lib/runs/compare-data';
import type {Hotspot} from '@/lib/runs/hotspots';
import {kmText, type DataCheck} from '@/lib/runs/report-analysis';
import {cn} from '@/lib/utils';

export type Translate = ReturnType<typeof useTranslations<'Dashboard'>>;

const BAND_KEYS = ['good', 'moderate', 'sensitive', 'unhealthy', 'veryUnhealthy', 'hazardous'] as const;

export function bandName(t: Translate, value: number): string {
  const index = PM25_BANDS.indexOf(pm25Band(value));
  return t(`report.bands.${BAND_KEYS[Math.max(0, index)]}`);
}

export function bandNameAt(t: Translate, index: number): string {
  return t(`report.bands.${BAND_KEYS[Math.max(0, Math.min(BAND_KEYS.length - 1, index))]}`);
}

export function checkText(t: Translate, check: DataCheck): string {
  return t(`report.checks.${check.key}`, check.values);
}

export const fmt1 = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value) ? '—' : (Math.round(value * 10) / 10).toString();
export const fmt0 = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value) ? '—' : Math.round(value).toLocaleString();
export const ratioText = (ratio: number) => (ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1));

export function hotspotName(t: Translate, h: Hotspot, names: Array<string | null> | undefined) {
  return names?.[h.rank - 1] || t('report.hotspots.fallbackName', {rank: h.rank, from: kmText(h.startM)});
}

/** Street names for each run's worst hotspots, filled in as the lookups come back. */
export function useHotspotNames(
  runs: CompareRunData[],
  limit: number,
  measure: 'pm' | 'heat' = 'pm',
): Record<number, Array<string | null>> {
  const [names, setNames] = useState<Record<number, Array<string | null>>>({});
  const pick = (r: CompareRunData) => (measure === 'heat' ? r.heatHotspots : r.hotspots);
  const key = `${measure}|${runs.map((r) => `${r.runId}:${pick(r)?.hotspots.length ?? 0}`).join(',')}`;
  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      for (const data of runs) {
        for (const h of pick(data)?.hotspots.slice(0, limit) ?? []) {
          const name = await reversePlaceName(h.pin[0], h.pin[1], abort.signal);
          if (abort.signal.aborted) return;
          setNames((current) => {
            const next = [...(current[data.runId] ?? [])];
            next[h.rank - 1] = name;
            return {...current, [data.runId]: next};
          });
        }
      }
    })();
    return () => abort.abort();
    // `key` stands in for the runs array, which is rebuilt on every render.
  }, [key, limit]);
  return names;
}

export function Section({
  icon: Icon,
  number,
  eyebrow,
  title,
  highlight = false,
  muted = false,
  children,
}: {
  icon: LucideIcon;
  number: string;
  eyebrow: string;
  title: string;
  highlight?: boolean;
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'rounded-3xl p-6 md:p-8',
        muted
          ? 'border-2 border-dashed border-navy/15 bg-transparent'
          : 'border border-navy/10 bg-white shadow-[0_16px_40px_-32px_rgba(1,19,67,0.45)]',
        highlight && 'border-orange/40 ring-2 ring-orange/20',
      )}
    >
      <div className="mb-5 flex items-start gap-3">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white',
            muted ? 'bg-navy/20' : 'bg-navy',
          )}
        >
          <Icon size={18} aria-hidden />
        </span>
        <div>
          <p className={cn('text-[10px] font-semibold uppercase tracking-[0.14em]', muted ? 'text-navy/45' : 'text-orange')}>
            {eyebrow ? `${number} · ${eyebrow}` : number}
          </p>
          <h2 className={cn('mt-1 text-xl font-semibold tracking-tight', muted ? 'text-navy/55' : 'text-navy')}>{title}</h2>
        </div>
      </div>
      {children}
    </section>
  );
}

export function MiniStat({label, value}: {label: string; value: string}) {
  return (
    <div className="rounded-xl bg-navy/[0.035] px-3 py-2">
      <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-navy/50">{label}</p>
      <p className="mt-0.5 text-lg font-semibold leading-tight text-navy">{value}</p>
    </div>
  );
}

/** Good · Moderate · … shares as one bar. */
export function BandBar({mix, className}: {mix: number[]; className?: string}) {
  return (
    <div className={cn('flex h-2.5 overflow-hidden rounded-full bg-navy/5', className)}>
      {mix.map((share, i) =>
        share > 0 ? <span key={i} style={{width: `${share}%`, background: PM25_BANDS[i].color}} /> : null,
      )}
    </div>
  );
}

export function DataChecksBox({checks, title}: {checks: string[]; title: string}) {
  if (!checks.length) return null;
  return (
    <div className="rounded-2xl border border-[#F5E3B5] bg-[#FFFBF0] p-4 md:p-5">
      <p className="text-sm font-semibold text-navy">{title}</p>
      <ol className="mt-3 space-y-2">
        {checks.map((text, i) => (
          <li key={i} className="flex gap-2.5 text-[13px] leading-6 text-navy/80">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF1CC] text-[11px] font-semibold text-[#7A5200]">
              {i + 1}
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Tag({children, tone = 'neutral'}: {children: ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'red' | 'purple'}) {
  const tones = {
    neutral: 'bg-navy/[0.06] text-navy/75',
    green: 'bg-[#E7F5EC] text-[#1E7A45]',
    amber: 'bg-[#FFF4E5] text-[#8A5A00]',
    red: 'bg-[rgba(220,59,42,0.12)] text-[#C62D1E]',
    purple: 'bg-[rgba(148,72,180,0.14)] text-[#6F2A91]',
  };
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold', tones[tone])}>{children}</span>;
}

export function bandTone(value: number): 'green' | 'amber' | 'red' | 'purple' {
  if (value <= 12) return 'green';
  if (value <= 35.4) return 'amber';
  if (value <= 150.4) return 'red';
  return 'purple';
}
