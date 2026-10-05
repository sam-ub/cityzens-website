import Image from 'next/image';
import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import type {PublicRun} from '@/lib/public-runs';

/* One backend run as a card. Used by the homepage "Runs & activations" grid
   and the /runs listing. Upcoming runs send people to the join flow; past runs
   open the run's experience page (photos, route, link to its data). */

export const FALLBACK_IMAGE = '/hero/01-run.jpg';
const OPTIMIZED_IMAGE_HOSTS = new Set([
  'd1ysxofx1b4k09.cloudfront.net',
  'cityzens-website.s3.eu-north-1.amazonaws.com',
]);

export function canOptimize(src: string): boolean {
  if (src.startsWith('/')) return true;
  try {
    return OPTIMIZED_IMAGE_HOSTS.has(new URL(src).hostname);
  } catch {
    return false;
  }
}

export function runHref(run: PublicRun): string {
  return run.upcoming ? `/run/${run.slug}` : `/run_experience/${run.slug}`;
}

function RunCardImage({src}: {src: string}) {
  const className = 'object-cover transition-transform duration-700 group-hover:scale-105';
  if (!canOptimize(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" loading="lazy" className={`h-full w-full ${className}`} />
    );
  }
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw"
      className={className}
    />
  );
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
        <RunCardImage src={run.image ?? FALLBACK_IMAGE} />
        <span
          className={cn(
            'absolute left-3 top-3 z-10 rounded-full px-3 py-1 font-mono text-[11px] font-bold',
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
          {run.upcoming ? t('joinActivation') : t('viewExperience')}
        </Link>
      </div>
    </article>
  );
}
