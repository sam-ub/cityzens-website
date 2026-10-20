'use client';

import {useEffect, useState} from 'react';
import Image from 'next/image';
import {useLocale, useTranslations} from 'next-intl';
import {ArrowRight} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {anton} from '@/lib/fonts';
import {FALLBACK_IMAGE, canOptimize} from '@/components/runs/RunCard';
import type {PublicRun} from '@/lib/public-runs';

/* The strip under the hero: counts down to the next scheduled run. With no
   run scheduled it is left out entirely. */

function Thumb({src}: {src: string}) {
  const cls = 'object-cover';
  return (
    <span className="relative block h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-4 border-white md:h-28 md:w-28">
      {canOptimize(src) ? (
        <Image src={src} alt="" fill sizes="112px" className={cls} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className={cn('absolute inset-0 h-full w-full', cls)} />
      )}
    </span>
  );
}

function startOf(run: PublicRun): number | null {
  if (!run.date) return null;
  const at = Date.parse(`${run.date}T${run.time ?? '07:00'}:00`);
  return Number.isFinite(at) ? at : null;
}

function Countdown({target}: {target: number}) {
  const t = useTranslations('NextRun');
  // Rendered empty on the server and filled in after mount, so server and browser markup agree.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = now == null ? null : Math.max(0, Math.floor((target - now) / 1000));
  const parts: Array<[number | null, string]> = [
    [left == null ? null : Math.floor(left / 86400), t('days')],
    [left == null ? null : Math.floor(left / 3600) % 24, t('hours')],
    [left == null ? null : Math.floor(left / 60) % 60, t('minutes')],
    [left == null ? null : left % 60, t('seconds')],
  ];

  return (
    <div className="flex gap-2 md:gap-2.5" role="timer" aria-label={t('timerLabel')}>
      {parts.map(([value, label]) => (
        <div key={label} className="flex h-[76px] w-[68px] flex-col items-center justify-center rounded-2xl bg-white md:h-[104px] md:w-24">
          <span className={cn(anton.className, 'text-[34px] leading-none text-navy md:text-[52px]')} aria-hidden={value == null}>
            {value == null ? '--' : String(value).padStart(2, '0')}
          </span>
          <span className="text-[11px] font-extrabold text-ink-body md:text-xs">{label}</span>
        </div>
      ))}
    </div>
  );
}

export function NextRunStrip({upcoming}: {upcoming: PublicRun[]}) {
  const t = useTranslations('NextRun');
  const locale = useLocale();
  const fmt = (run: PublicRun) =>
    [
      run.date
        ? new Intl.DateTimeFormat(locale, {weekday: 'short', day: 'numeric', month: 'short'}).format(new Date(`${run.date}T12:00:00`))
        : null,
      run.time,
      run.location,
    ]
      .filter(Boolean)
      .join(' · ');

  const next = upcoming.find((run) => startOf(run) != null);
  const target = next ? startOf(next) : null;

  if (next && target != null) {
    const monthAhead = (target ?? 0) + 30 * 86400 * 1000;
    const more = upcoming.filter((run) => run.id !== next.id && (startOf(run) ?? Infinity) <= monthAhead).length;
    return (
      <section aria-label={t('nextRun')} className="bg-cyan px-4 py-7 text-[#04121C] md:px-8 md:py-9 lg:px-20">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
          <div className="flex min-w-0 items-center gap-4 md:gap-5">
            <Thumb src={next.image ?? FALLBACK_IMAGE} />
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="inline-flex items-center gap-2 self-start rounded-full bg-navy px-3 py-1.5 text-[13px] font-extrabold text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-orange" aria-hidden />
                {t('nextRun')}
              </span>
              <span className="truncate text-xl font-extrabold leading-tight tracking-[-0.01em] text-navy md:text-[28px]">{next.name}</span>
              <span className="text-sm font-bold md:text-[15px]">
                {fmt(next)}
                {next.participantCount > 0 ? ` · ${t('going', {count: next.participantCount})}` : ''}
              </span>
            </div>
          </div>
          <Countdown target={target} />
          <div className="flex flex-col items-start gap-2.5 lg:items-end">
            <Link
              href={`/run/${next.slug}`}
              className="inline-flex min-h-14 items-center gap-2 rounded-full bg-orange px-7 text-base font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600 md:text-[17px]"
            >
              {t('joinRun')}
              <ArrowRight size={17} aria-hidden />
            </Link>
            {more > 0 ? (
              <Link href="/runs" className="text-sm font-extrabold text-navy underline underline-offset-4 hover:no-underline">
                {t('moreRuns', {count: more})}
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  // No run scheduled: the strip is left out.
  return null;
}
