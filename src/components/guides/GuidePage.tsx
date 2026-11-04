'use client';

import type {ReactNode} from 'react';
import {AlertTriangle, ArrowRight, ExternalLink, Lightbulb, PlayCircle} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {getGuide, guideHref, type Guide} from '@/data/guides';
import {cn} from '@/lib/utils';
import {GuideIllustrationView} from './GuideIllustrations';
import {GuideShot} from './GuideShot';

type Where = 'dashboard' | 'public';

/** `<b>` and `<i>` inside guide text. */
const RICH = {
  b: (chunks: ReactNode) => <b className="font-semibold text-navy">{chunks}</b>,
  i: (chunks: ReactNode) => <i>{chunks}</i>,
};

export function AudienceChip({guide, dark = false}: {guide: Guide; dark?: boolean}) {
  const t = useTranslations('Guides.common');
  const leaders = guide.audience === 'leaders';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-semibold',
        dark
          ? 'bg-white/10 text-cyan'
          : leaders
            ? 'bg-orange-50 text-[#9C4E0C]'
            : 'bg-cyan-50 text-cyan-700',
      )}
    >
      {leaders ? t('forLeaders') : t('forEveryone')}
    </span>
  );
}

export function GuidePage({guide, where, showLeaderNote = false}: {guide: Guide; where: Where; showLeaderNote?: boolean}) {
  const t = useTranslations('Guides');
  const g = (key: string) => `guides.${guide.slug}.${key}`;
  const next = guide.next ? getGuide(guide.next) : undefined;
  const publicPage = where === 'public';

  return (
    <article className={cn('mx-auto w-full', publicPage ? 'max-w-6xl px-5 pb-14 md:px-8' : 'max-w-6xl')}>
      {!publicPage ? (
        <nav aria-label={t('common.breadcrumb')} className="text-[13px] text-navy/55">
          <Link href="/dashboard/resources" className="hover:text-orange">
            {t('common.resources')}
          </Link>{' '}
          › {t('common.guides')} › <b className="text-navy">{t(g('short'))}</b>
        </nav>
      ) : null}

      <header
        className={cn(
          'relative overflow-hidden rounded-[28px] px-6 py-8 md:px-9 md:py-10',
          'bg-navy text-white',
          publicPage ? 'shadow-[0_24px_50px_-30px_rgba(1,19,67,0.9)]' : 'mt-4',
        )}
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <AudienceChip guide={guide} dark />
            <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight md:text-[40px]">{t(g('title'))}</h1>
            <p className="mt-3 text-base leading-7 text-white/85">{t(g('summary'))}</p>
            <p className="mt-3 text-[13px] text-white/60">
              {t('common.meta', {steps: guide.steps.length, minutes: guide.minutes})}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2.5 lg:items-end">
            {guide.tour ? (
              <Link
                href={guide.tour.href}
                className="inline-flex items-center gap-2 rounded-full bg-orange px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600"
              >
                <PlayCircle size={17} aria-hidden /> {t('common.takeTourInstead')}
              </Link>
            ) : null}
            <Link
              href={guide.appHref}
              className="inline-flex items-center gap-2 rounded-full border border-white/30 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-white"
            >
              {t(g('openApp'))} <ExternalLink size={15} aria-hidden />
            </Link>
            {guide.tour ? <span className="text-[11.5px] text-white/55">{t('common.tourNote')}</span> : null}
          </div>
        </div>
      </header>

      {showLeaderNote ? (
        <p className="mt-5 rounded-2xl border border-orange/30 bg-orange-50 px-5 py-3.5 text-sm leading-6 text-navy/80">
          {t.rich('common.leaderNote', {
            ...RICH,
            training: (chunks) => (
              <Link href="/dashboard/training" className="font-semibold text-orange underline-offset-2 hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label={t('common.inThisGuide')} className="hidden lg:block">
          <div className="sticky top-6 flex flex-col gap-0.5">
            <span className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-navy/50">{t('common.inThisGuide')}</span>
            {guide.steps.map((step, index) => (
              <a
                key={step.id}
                href={`#${step.id}`}
                className="flex gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] leading-snug text-navy/75 transition hover:bg-orange-50 hover:text-orange"
              >
                <span className="w-4 shrink-0 text-navy/35">{index + 1}</span>
                {t(g(`steps.${step.id}.title`))}
              </a>
            ))}
            <a href="#problems" className="flex gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-navy/75 transition hover:bg-orange-50 hover:text-orange">
              <span className="w-4 shrink-0" />
              {t('common.problems')}
            </a>
          </div>
        </nav>

        <div className="flex min-w-0 max-w-[820px] flex-col gap-12">
          <div className="grid gap-4 rounded-2xl border border-navy/10 bg-white p-5 sm:grid-cols-3">
            {(['need', 'signin', 'words'] as const).map((key) => (
              <div key={key}>
                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-navy/50">{t(`common.before.${key}`)}</span>
                <p className="mt-1.5 text-[13.5px] leading-6 text-navy/80">{t.rich(g(`before.${key}`), RICH)}</p>
              </div>
            ))}
          </div>

          {guide.steps.map((step, index) => (
            <section key={step.id} id={step.id} className="scroll-mt-24">
              <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-4 sm:grid-cols-[44px_minmax(0,1fr)] sm:gap-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-navy text-base font-bold text-white sm:h-11 sm:w-11">
                  {index + 1}
                </span>
                <div className="flex min-w-0 flex-col gap-4">
                  <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-navy">{t(g(`steps.${step.id}.title`))}</h2>
                  <p className="text-[15px] leading-7 text-navy/75">{t.rich(g(`steps.${step.id}.text`), RICH)}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-4 sm:pl-[64px]">
                {step.image ? (
                  <GuideShot
                    src={step.image}
                    alt={t(g(`steps.${step.id}.title`))}
                    crop={step.crop}
                    boxes={step.boxes}
                    pins={step.pins}
                  />
                ) : step.illustration ? (
                  <GuideIllustrationView kind={step.illustration} />
                ) : null}
                {step.keys ? (
                  <ol className="flex flex-col gap-2.5">
                    {Array.from({length: step.keys}, (_, k) => (
                      <li key={k} className="grid grid-cols-[26px_minmax(0,1fr)] gap-3 text-[14px] leading-6 text-navy/80">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-50 text-xs font-bold text-orange-800">
                          {k + 1}
                        </span>
                        <span>{t.rich(g(`steps.${step.id}.k${k + 1}`), RICH)}</span>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {step.tip ? (
                  <p className="flex gap-3 rounded-2xl bg-cyan-50 px-4 py-3.5 text-[13.5px] leading-6 text-cyan-800">
                    <Lightbulb size={17} className="mt-0.5 shrink-0" aria-hidden />
                    <span>{t.rich(g(`steps.${step.id}.tip`), RICH)}</span>
                  </p>
                ) : null}
                {step.warn ? (
                  <p className="flex gap-3 rounded-2xl border border-[#F5E3B5] bg-[#FFFBF0] px-4 py-3.5 text-[13.5px] leading-6 text-[#6B4A00]">
                    <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden />
                    <span>{t.rich(g(`steps.${step.id}.warn`), RICH)}</span>
                  </p>
                ) : null}
              </div>
            </section>
          ))}

          <section id="problems" className="scroll-mt-24 rounded-2xl border border-navy/10 bg-white px-5 py-5 sm:px-7">
            <h2 className="text-xl font-semibold tracking-tight text-navy">{t('common.problems')}</h2>
            <dl className="mt-2">
              {Array.from({length: guide.problems}, (_, p) => (
                <div key={p} className="border-t border-navy/8 py-3.5 first:border-t-0">
                  <dt className="text-sm font-semibold text-navy">{t(g(`problems.p${p + 1}.q`))}</dt>
                  <dd className="mt-1 text-[13.5px] leading-6 text-navy/70">{t.rich(g(`problems.p${p + 1}.a`), RICH)}</dd>
                </div>
              ))}
            </dl>
          </section>

          {next && (!publicPage || next.isPublic) ? (
            <Link
              href={guideHref(next.slug, where)}
              className="group flex items-center justify-between gap-4 self-end rounded-2xl border border-navy/10 bg-white px-5 py-4 transition hover:border-orange/40"
            >
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-navy/50">{t('common.nextGuide')}</span>
                <b className="text-[15px] text-navy">{t(`guides.${next.slug}.title`)}</b>
              </span>
              <ArrowRight size={18} className="text-orange transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
