import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import type {PublicRun} from '@/lib/public-runs';

/* One backend run as a card. Used by the homepage "Runs & activations" grid
   and the /runs listing. Upcoming runs send people to the join flow; past runs
   open the run's evidence in the data portal. */

const FALLBACK_IMAGE = '/hero/01-run.jpg';

export function runHref(run: PublicRun): string {
  return run.upcoming ? `/run/${run.slug}` : `/data?run=${run.id}`;
}

export function RunCard({run}: {run: PublicRun}) {
  const t = useTranslations('Projects');
  const locale = useLocale();

  const dateLabel = run.date
    ? new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'short'}).format(
        new Date(`${run.date}T12:00:00`),
      )
    : t('dateTbc');
  const meta = [dateLabel, run.time, run.location].filter(Boolean).join(' · ');
  const href = runHref(run);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl bg-[#F4F7FB] transition-shadow duration-300 hover:shadow-lg">
      <Link href={href} className="relative block h-[190px] overflow-hidden bg-navy/5">
        {/* Run flyers are arbitrary URLs uploaded by organisers, so a plain <img> avoids next/image's remotePatterns allow-list. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={run.image ?? FALLBACK_IMAGE}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <span
          className={cn(
            'absolute left-3 top-3 rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase',
            run.upcoming ? 'bg-orange text-[#1A0A02]' : 'bg-white/90 text-navy',
          )}
        >
          {run.upcoming ? t('runUpcoming') : t('runCompleted')}
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <p className="font-mono text-xs font-bold text-cyan-600">{meta}</p>
        <h3 className="text-xl font-extrabold leading-tight text-navy">{run.name}</h3>
        {run.summary ? (
          <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-ink-body">{run.summary}</p>
        ) : (
          <span className="flex-1" />
        )}
        <Link
          href={href}
          className={cn(
            'mt-2 inline-flex min-h-11 items-center self-start rounded-full px-5 text-sm font-extrabold transition-colors',
            run.upcoming
              ? 'bg-orange text-[#1A0A02] hover:bg-orange-600'
              : 'bg-navy text-white hover:bg-navy-700',
          )}
        >
          {run.upcoming ? t('joinActivation') : t('viewEvidence')}
        </Link>
      </div>
    </article>
  );
}
