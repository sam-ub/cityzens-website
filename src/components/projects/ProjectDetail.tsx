'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, Download } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';
import type { Activation, Hub, Project, ProjectMedia, ProjectStage } from '@/data/types';

const SKYLINE = "bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x";
const GALLERY_PREVIEW = 5;

function fmt(iso: string, locale: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, opts).format(new Date(`${iso}T12:00:00`));
}

function Media({ media, className, sizes }: { media: ProjectMedia; className?: string; sizes: string }) {
  if (media.type === 'video') {
    return (
      <div className={cn('relative overflow-hidden rounded-2xl bg-navy', className)}>
        <video controls preload="metadata" className="h-full w-full object-cover" aria-label={media.alt}>
          <source src={media.src} />
        </video>
      </div>
    );
  }
  return (
    <figure className={cn('group relative m-0 overflow-hidden rounded-2xl bg-cyan-50', className)}>
      <Image src={media.src} alt={media.alt} fill sizes={sizes} className="object-cover transition-transform duration-700 group-hover:scale-105" />
      {media.caption ? (
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10 text-xs font-medium text-white">
          {media.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

const SECTION_LINKS = ['overview', 'journey', 'evidence', 'gallery', 'partners'] as const;

export function ProjectDetail({
  project: p,
  activations,
  hubs,
}: {
  project: Project;
  activations: Activation[];
  hubs: Hub[];
}) {
  const t = useTranslations('ProjectDetail');
  const locale = useLocale();

  const coordinating = p.hubIds
    .map((id) => hubs.find((h) => h.id === id))
    .filter((h): h is Hub => Boolean(h));
  const projectActivations = activations.filter((a) => a.projectSlug === p.slug);
  const portalRunId = projectActivations.find((a) => a.portalRunId)?.portalRunId;
  const reached = p.stages.filter((s) => s.status !== 'upcoming').length;

  const defaultStage = useMemo(() => {
    const live = p.stages.findIndex((s) => s.status === 'live');
    if (live !== -1) return live;
    const lastDone = p.stages.map((s) => s.status).lastIndexOf('done');
    return lastDone !== -1 ? lastDone : 0;
  }, [p.stages]);
  const [active, setActive] = useState(defaultStage);
  const [showAll, setShowAll] = useState(false);

  const stage: ProjectStage | undefined = p.stages[active];
  const stageActivation = stage?.activationId
    ? projectActivations.find((a) => a.id === stage.activationId)
    : undefined;
  const go = (i: number) => setActive((i + p.stages.length) % p.stages.length);
  const railPct = p.stages.length > 1 ? (Math.max(reached - 1, 0) / (p.stages.length - 1)) * 100 : 0;

  const dates = `${fmt(p.startDate, locale, { day: 'numeric', month: 'short' })}${
    p.endDate ? ` – ${fmt(p.endDate, locale, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''
  }`;
  const gallery = showAll ? p.gallery : p.gallery.slice(0, GALLERY_PREVIEW);
  const statusPill =
    p.status === 'live'
      ? 'bg-emerald-400 text-[#04121C]'
      : p.status === 'upcoming'
        ? 'bg-orange text-[#1A0A02]'
        : 'bg-cyan text-[#04121C]';

  return (
    <main className="overflow-x-clip">
      {/* ───── Hero ───── */}
      <section className="relative isolate overflow-hidden bg-neutral-950 text-white">
        <Image src={p.heroImage} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-black/45 lg:bg-gradient-to-r lg:from-black/85 lg:via-black/50 lg:to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-black/70 to-transparent" />
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-36 bg-gradient-to-b from-black/55 to-transparent" />

        <div className="mx-auto max-w-7xl px-4 pb-36 pt-28 md:px-8 md:pb-44 lg:px-12 lg:pt-32">
          <nav aria-label={t('breadcrumb')} className="font-mono text-xs text-white/80 md:text-[13px]">
            <Link href="/projects" className="hover:text-cyan">{t('allProjects')}</Link>
            <span className="mx-2 text-cyan">/</span>
            <span aria-current="page">{p.title}</span>
          </nav>

          <div className="mt-10 grid gap-10 lg:mt-24 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className={cn('inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-xs font-bold uppercase', statusPill)}>
                  {p.status === 'live' ? <span className="h-2 w-2 animate-pulse rounded-full bg-[#04121C]" aria-hidden /> : null}
                  {t(`projectStatus.${p.status}`)}
                </span>
                <span className="font-mono text-xs font-bold uppercase tracking-eyebrow text-orange md:text-[13px]">{p.location}</span>
              </div>
              <h1 className={cn(anton.className, 'mt-4 text-7xl uppercase leading-[0.88] md:text-[120px] lg:text-[150px]')}>{p.title}</h1>
              <p className={cn(anton.className, 'mt-2 text-2xl uppercase leading-none text-cyan md:text-4xl')}>{p.subtitle}</p>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-white/90 md:text-lg">{p.summary}</p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <a
                  href="#journey"
                  className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-orange px-7 text-base font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600"
                >
                  {t('seeEvidence')}
                  <ArrowDown size={17} aria-hidden />
                </a>
                {p.status !== 'completed' ? (
                  <Link
                    href="/register"
                    className="inline-flex min-h-14 items-center justify-center rounded-full border-2 border-white/75 bg-white/10 px-7 text-base font-bold backdrop-blur-sm transition-colors hover:bg-white/20"
                  >
                    {t('joinNextRun')}
                  </Link>
                ) : null}
              </div>
            </div>

            {p.stats.length ? (
              <div className="rounded-2xl bg-cyan/95 p-6 text-[#04121C]">
                <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-navy">{t('glance')}</p>
                <dl className="mt-4 grid grid-cols-2 gap-5">
                  {p.stats.slice(0, 4).map((s) => (
                    <div key={s.label} className="flex flex-col-reverse">
                      <dt className="text-[13px] font-semibold">{s.label}</dt>
                      <dd className={cn(anton.className, 'text-[40px] leading-none text-navy')}>{s.value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-5 flex justify-between border-t-2 border-navy pt-4 font-mono text-xs font-bold uppercase">
                  <span>{dates}</span>
                  <span>{t('stagesProgress', { current: reached, total: p.stages.length })}</span>
                </p>
              </div>
            ) : null}
          </div>
        </div>
        <div aria-hidden className={cn('absolute inset-x-0 bottom-0 h-[90px] md:h-[110px]', SKYLINE)} />
      </section>

      {/* ───── Sticky in-page nav ───── */}
      <nav
        aria-label={t('onThisPage')}
        className="sticky top-[76px] z-30 border-b border-[#E3EEF3] bg-white/95 shadow-[0_6px_20px_rgba(1,19,67,0.06)] backdrop-blur"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 md:px-8 lg:px-12">
          <span className={cn(anton.className, 'mr-3 hidden text-2xl uppercase text-navy lg:inline')}>{p.title}</span>
          <div className="no-scrollbar flex gap-1 overflow-x-auto">
            {SECTION_LINKS.map((id) => (
              <a
                key={id}
                href={`#${id}`}
                className="flex min-h-10 shrink-0 items-center rounded-full px-4 text-[15px] font-bold text-navy transition-colors hover:bg-cyan hover:text-[#04121C]"
              >
                {t(`nav.${id}`)}
              </a>
            ))}
          </div>
          <span className="flex-1" />
          <div className="hidden items-center gap-2.5 font-mono text-xs font-bold text-navy md:flex" aria-label={t('stagesProgress', { current: reached, total: p.stages.length })}>
            <div className="flex gap-[3px]" aria-hidden>
              {p.stages.map((s) => (
                <span
                  key={s.id}
                  className={cn('h-1.5 w-5 rounded-full', s.status === 'done' ? 'bg-cyan' : s.status === 'live' ? 'bg-orange' : 'bg-[#D6E3EC]')}
                />
              ))}
            </div>
            {reached} / {p.stages.length}
          </div>
          {p.status !== 'completed' ? (
            <Link
              href="/register"
              className="ml-2 hidden min-h-10 items-center rounded-full bg-orange px-4 text-sm font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600 sm:inline-flex"
            >
              {t('joinNextRun')}
            </Link>
          ) : null}
        </div>
      </nav>

      {/* ───── Overview ───── */}
      <section id="overview" className="scroll-mt-40 bg-white px-4 py-20 md:px-8 md:py-28 lg:px-12">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('theProject')}</p>
            <h2 className={cn(anton.className, 'mt-2 text-5xl uppercase leading-[0.92] text-navy md:text-[72px]')}>
              {t('whyOne')}
              <br />
              <span className="text-cyan">{t('whyTwo')}</span>
            </h2>
            <div className="mt-6 space-y-4">
              {p.body.map((para, i) => (
                <p key={para} className={cn('leading-relaxed', i === 0 ? 'text-lg font-semibold text-navy md:text-xl' : 'text-base text-ink-body md:text-[17px]')}>
                  {para}
                </p>
              ))}
            </div>
            {p.hashtags.length ? (
              <div className="mt-6 flex flex-wrap gap-2">
                {p.hashtags.map((h) => (
                  <span key={h} className="rounded-full bg-cyan-50 px-3.5 py-2 font-mono text-[13px] font-bold text-cyan-700">
                    #{h}
                  </span>
                ))}
              </div>
            ) : null}
            {coordinating.length ? (
              <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {coordinating.map((h) => (
                  <li key={h.id} className="flex flex-col gap-1 rounded-2xl bg-cyan-50 p-3.5">
                    <span className="font-mono text-[11px] text-ink-body">{t('hub')}</span>
                    <b className="text-[15px] text-navy">{h.city}</b>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="relative min-h-[360px] md:min-h-[520px]">
            <div className="absolute right-0 top-0 h-[78%] w-full overflow-hidden rounded-3xl md:w-[92%]">
              <Image src={p.introImage} alt="" fill sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
            </div>
            {p.gallery[1] && p.gallery[1].type === 'image' ? (
              <div className="absolute bottom-0 left-0 hidden h-60 w-60 -rotate-3 rounded-2xl bg-white p-2 shadow-[0_18px_40px_rgba(1,19,67,0.18)] md:block">
                <div className="relative h-full w-full overflow-hidden rounded-xl">
                  <Image src={p.gallery[1].src} alt={p.gallery[1].alt} fill sizes="240px" className="object-cover" />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* ───── Journey ───── */}
      <section id="journey" className="scroll-mt-40 bg-cyan-50 px-4 py-20 md:px-8 md:py-28 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('theJourney')}</p>
              <h2 className={cn(anton.className, 'mt-2 text-5xl uppercase leading-[0.92] text-navy md:text-[72px]')}>
                {t('journeyOne')}
                <br />
                <span className="text-cyan">{t('journeyTwo')}</span>
              </h2>
            </div>
            <p className="max-w-md text-base leading-relaxed text-ink-body md:text-[17px]">{t('journeyPick')}</p>
          </div>

          {/* Stepper */}
          <div className="relative mt-10">
            <div aria-hidden className="absolute left-7 right-7 top-7 hidden h-1 bg-cyan-100 md:block" />
            <div aria-hidden className="absolute left-7 top-7 hidden h-1 bg-cyan md:block" style={{ width: `calc((100% - 56px) * ${railPct / 100})` }} />
            <div
              role="tablist"
              aria-label={t('projectJourney')}
              className="no-scrollbar relative flex gap-3 overflow-x-auto md:grid md:overflow-visible"
              style={{ gridTemplateColumns: `repeat(${p.stages.length}, minmax(0, 1fr))` }}
            >
              {p.stages.map((s, i) => {
                const on = i === active;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    id={`stage-tab-${s.id}`}
                    aria-selected={on}
                    aria-controls="stage-panel"
                    onClick={() => setActive(i)}
                    className={cn(
                      'flex min-w-[150px] shrink-0 flex-col items-start gap-2 border-b-4 pb-4 text-left transition-transform hover:-translate-y-0.5',
                      on ? 'border-navy' : 'border-transparent',
                    )}
                  >
                    <span
                      className={cn(
                        anton.className,
                        'flex h-14 w-14 items-center justify-center rounded-full border-4 text-xl',
                        s.status === 'live'
                          ? 'border-orange bg-orange text-[#04121C]'
                          : s.status === 'done'
                            ? 'border-cyan bg-cyan text-[#04121C]'
                            : 'border-cyan-100 bg-white text-ink-body',
                      )}
                    >
                      {s.status === 'done' ? <Check size={22} strokeWidth={3} aria-hidden /> : String(s.order).padStart(2, '0')}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[11px] font-bold uppercase',
                        s.status === 'live' ? 'text-orange-800' : s.status === 'done' ? 'text-cyan-700' : 'text-ink-body',
                      )}
                    >
                      {t(`stageStatus.${s.status}`)}
                    </span>
                    <span className="text-base font-extrabold leading-tight text-navy md:text-[17px]">{s.title}</span>
                    <span className="font-mono text-[11px] text-ink-body">{s.dateLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage panel */}
          {stage ? (
            <article
              key={stage.id}
              id="stage-panel"
              role="tabpanel"
              aria-labelledby={`stage-tab-${stage.id}`}
              className="cz-pd-panel mt-8 grid gap-10 rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(1,19,67,0.08)] md:p-11 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14"
            >
              <style>{`
                @keyframes cz-pd-in { from { opacity: .3; transform: translateY(12px); } to { opacity: 1; transform: none; } }
                .cz-pd-panel { animation: cz-pd-in .45s cubic-bezier(.16,1,.3,1); }
                @media (prefers-reduced-motion: reduce) { .cz-pd-panel { animation: none; } }
              `}</style>
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-full bg-cyan px-3 py-1.5 font-mono text-xs font-bold text-[#04121C]">
                    {t('stageNumber', { number: String(stage.order).padStart(2, '0') })}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-3 py-1.5 font-mono text-xs font-bold uppercase',
                      stage.status === 'live' ? 'bg-orange text-[#1A0A02]' : stage.status === 'done' ? 'bg-cyan-50 text-cyan-700' : 'bg-[#F4F7FB] text-ink-body',
                    )}
                  >
                    {t(`stageStatus.${stage.status}`)}
                  </span>
                  <span className="font-mono text-xs font-bold uppercase text-orange-800">{stage.dateLabel}</span>
                </div>
                <h3 className={cn(anton.className, 'text-5xl uppercase leading-[0.95] text-navy md:text-[64px]')}>{stage.title}</h3>
                <p className="text-lg font-bold leading-snug text-navy md:text-[21px]">{stage.summary}</p>
                <p className="text-base leading-relaxed text-ink-body md:text-[17px]">{stage.body}</p>
                {stage.finding ? (
                  <div className="self-start rounded-2xl bg-orange px-6 py-5 text-[#1A0A02]">
                    <p className={cn(anton.className, 'text-5xl leading-none')}>{stage.finding.value}</p>
                    <p className="mt-1 text-[15px] font-bold">{stage.finding.label}</p>
                    {stage.finding.note ? <p className="mt-1 text-xs opacity-80">{stage.finding.note}</p> : null}
                  </div>
                ) : null}
                {stage.quote ? (
                  <blockquote className="mt-1 rounded-r-2xl border-l-[6px] border-cyan bg-cyan-50 px-6 py-5">
                    <p className="text-lg font-semibold leading-relaxed text-navy md:text-xl">“{stage.quote.text}”</p>
                    <footer className="mt-2.5 text-sm text-ink-body">
                      <b className="text-navy">{stage.quote.name}</b> · {stage.quote.role}
                    </footer>
                  </blockquote>
                ) : null}
                {p.stages.length > 1 ? (
                  <div className="mt-auto flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => go(active - 1)}
                      aria-label={t('prevStage')}
                      className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-navy text-navy transition-colors hover:bg-navy hover:text-white"
                    >
                      <ArrowLeft size={18} aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => go(active + 1)}
                      aria-label={t('nextStage')}
                      className="flex h-12 w-12 items-center justify-center rounded-full bg-navy text-white transition-colors hover:bg-navy-700"
                    >
                      <ArrowRight size={18} aria-hidden />
                    </button>
                  </div>
                ) : null}
              </div>

              {stage.media.length ? (
                <div className="flex flex-col gap-3">
                  <Media media={stage.media[0]} className="h-64 md:h-[330px]" sizes="(min-width: 1024px) 560px, 100vw" />
                  {stage.media.length > 1 ? (
                    <div className="grid grid-cols-2 gap-3">
                      {stage.media.slice(1, 3).map((m) => (
                        <Media key={m.id} media={m} className="h-32 md:h-[170px]" sizes="(min-width: 1024px) 280px, 50vw" />
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {stageActivation ? (
                <div id={stageActivation.id} className="overflow-hidden rounded-3xl bg-cyan px-6 pt-7 text-[#04121C] md:px-8 lg:col-span-2">
                  <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-col gap-1.5">
                      <span className="self-start rounded-full bg-orange px-3 py-1.5 font-mono text-xs font-bold uppercase text-[#1A0A02]">
                        {t('activationEvidence')}
                      </span>
                      <span className={cn(anton.className, 'text-3xl uppercase leading-none text-navy md:text-[40px]')}>{stageActivation.name}</span>
                      <span className="font-mono text-xs font-bold uppercase md:text-[13px]">
                        {fmt(stageActivation.date, locale, { day: 'numeric', month: 'short', year: 'numeric' })} · {stageActivation.location}
                      </span>
                    </div>
                    {stageActivation.portalRunId ? (
                      <Link
                        href={`/data?run=${stageActivation.portalRunId}`}
                        className="inline-flex min-h-12 items-center gap-2 self-start rounded-full bg-navy px-6 font-extrabold text-white transition-colors hover:bg-navy-700 md:self-auto"
                      >
                        {t('openData')}
                        <ArrowUpRight size={17} aria-hidden />
                      </Link>
                    ) : null}
                  </div>
                  <dl className="mt-5 grid grid-cols-2 gap-5 border-t-2 border-navy py-5 md:grid-cols-4">
                    {[
                      stageActivation.participants != null && { v: String(stageActivation.participants), l: t('participants') },
                      stageActivation.distanceKm != null && { v: `${stageActivation.distanceKm} km`, l: t('route') },
                      stageActivation.pmAverage != null && { v: `${stageActivation.pmAverage} µg/m³`, l: t('averagePm') },
                      stageActivation.sensors?.length && { v: stageActivation.sensors.join(' · '), l: t('toolsUsed'), small: true },
                    ]
                      .filter((m): m is { v: string; l: string; small?: boolean } => Boolean(m))
                      .map((m) => (
                        <div key={m.l} className="flex flex-col-reverse">
                          <dt className="text-sm font-semibold">{m.l}</dt>
                          <dd className={cn(anton.className, 'leading-tight text-navy', m.small ? 'text-2xl' : 'text-[40px] leading-none')}>{m.v}</dd>
                        </div>
                      ))}
                  </dl>
                  <div aria-hidden className={cn('-mx-6 h-[80px] md:-mx-8 md:h-[90px]', SKYLINE)} />
                </div>
              ) : null}
            </article>
          ) : null}
        </div>
      </section>

      {/* ───── Gallery ───── */}
      {p.gallery.length ? (
        <section id="gallery" className="scroll-mt-40 bg-white px-4 py-20 md:px-8 md:py-28 lg:px-12">
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('gallery')}</p>
                <h2 className={cn(anton.className, 'mt-2 text-5xl uppercase leading-[0.92] text-navy md:text-[72px]')}>
                  {t('streetsOne')}
                  <br />
                  <span className="text-cyan">{t('streetsTwo')}</span>
                </h2>
              </div>
              {p.gallery.length > GALLERY_PREVIEW ? (
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  aria-expanded={showAll}
                  className="inline-flex min-h-11 items-center gap-2 self-start font-extrabold text-cyan-600 transition-colors hover:text-navy md:self-auto"
                >
                  {showAll ? t('showFewer') : t('viewAll', { count: p.gallery.length })}
                  <ArrowRight size={16} aria-hidden />
                </button>
              ) : null}
            </div>
            <div className="mt-9 grid auto-rows-[160px] grid-cols-2 gap-3.5 md:auto-rows-[230px] md:grid-cols-4">
              {gallery.map((m, i) => (
                <Media
                  key={m.id}
                  media={m}
                  sizes="(min-width: 768px) 25vw, 50vw"
                  className={cn('h-full', i % 5 === 0 && 'col-span-2 row-span-2')}
                />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ───── Partners + resources ───── */}
      {p.sponsors.length || p.downloads.length ? (
        <section id="partners" className="scroll-mt-40 bg-cyan-50 px-4 py-20 md:px-8 md:py-24 lg:px-12">
          <div className="mx-auto grid max-w-7xl gap-14 lg:grid-cols-2">
            {p.sponsors.length ? (
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('backedBy')}</p>
                <h2 className={cn(anton.className, 'mt-2 text-4xl uppercase leading-[0.95] text-navy md:text-5xl')}>{t('partners')}</h2>
                <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {p.sponsors.map((s) => (
                    <li key={s.name} className="flex items-center gap-4 rounded-2xl bg-white p-4">
                      {s.logo ? (
                        <span className="relative h-10 w-24 shrink-0">
                          <Image src={s.logo} alt="" fill unoptimized className="object-contain object-left" />
                        </span>
                      ) : null}
                      <span className="flex flex-col gap-1">
                        <b className="text-base text-navy">{s.name}</b>
                        <span className="font-mono text-[11px] font-bold uppercase text-orange-800">{s.role}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {p.downloads.length ? (
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('resources')}</p>
                <h2 className={cn(anton.className, 'mt-2 text-4xl uppercase leading-[0.95] text-navy md:text-5xl')}>{t('downloadsShort')}</h2>
                <ul className="mt-6 flex flex-col gap-2.5">
                  {p.downloads.map((d) => {
                    const inner = (
                      <>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700">
                          <Download size={19} aria-hidden />
                        </span>
                        <span className="flex flex-1 flex-col">
                          <b className="text-base text-navy">{d.label}</b>
                          <span className="text-[13px] text-ink-body">{d.detail}</span>
                        </span>
                        {d.href ? (
                          <ArrowUpRight size={18} className="text-cyan-700" aria-hidden />
                        ) : (
                          <span className="rounded-full bg-[#F4F7FB] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-ink-body">
                            {t('comingSoon')}
                          </span>
                        )}
                      </>
                    );
                    return (
                      <li key={d.label}>
                        {d.href ? (
                          <a href={d.href} className="flex items-center gap-3.5 rounded-2xl bg-white px-4 py-3.5 transition-shadow hover:shadow-md">
                            {inner}
                          </a>
                        ) : (
                          <div className="flex items-center gap-3.5 rounded-2xl bg-white px-4 py-3.5">{inner}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* ───── Data ───── */}
      <section id="evidence" className="scroll-mt-40 bg-cyan pt-20 text-[#04121C]">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 md:flex-row md:items-end md:justify-between md:px-8 lg:px-12">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-navy md:text-sm">{t('dataEyebrow')}</p>
            <h2 className={cn(anton.className, 'mt-2 text-5xl uppercase leading-[0.95] text-navy md:text-[64px]')}>
              {t('dataOne')}
              <br />
              <span className="text-white">{t('dataTwo')}</span>
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed md:text-[17px]">{t('dataBody')}</p>
          </div>
          <Link
            href={portalRunId ? `/data?run=${portalRunId}` : '/data'}
            className="inline-flex min-h-14 items-center gap-2 self-start rounded-full bg-navy px-7 text-base font-extrabold text-white transition-colors hover:bg-navy-700 md:self-auto"
          >
            {t('openPortal')}
            <ArrowUpRight size={18} aria-hidden />
          </Link>
        </div>
        <div aria-hidden className={cn('mt-10 h-[110px] md:h-[130px]', SKYLINE)} />
      </section>

      {/* ───── CTA ───── */}
      <section className="relative overflow-hidden px-6 py-24 text-center md:py-28">
        <Image src={p.heroImage} alt="" fill sizes="100vw" className="object-cover" />
        <div aria-hidden className="absolute inset-0 bg-orange/[0.88]" />
        <div className="relative mx-auto max-w-3xl">
          <h2 className={cn(anton.className, 'text-5xl uppercase leading-[0.92] text-[#140A04] md:text-[76px]')}>
            {t('moveOne')}
            <br />
            <span className="text-white">{t('moveTwo')}</span>
          </h2>
          <p className="mt-5 text-lg font-semibold text-[#140A04]">{t('moveBody')}</p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row sm:gap-4">
            <Link
              href="/register"
              className="inline-flex min-h-14 items-center justify-center rounded-full bg-[#140A04] px-9 text-base font-extrabold text-white transition-colors hover:bg-navy"
            >
              {t('becomeCityzen')}
            </Link>
            <Link
              href="/projects"
              className="inline-flex min-h-14 items-center justify-center rounded-full bg-white px-9 text-base font-extrabold text-[#140A04] transition-colors hover:bg-orange-50"
            >
              {t('backToProjects')}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
