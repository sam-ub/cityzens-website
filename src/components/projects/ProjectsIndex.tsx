'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';
import { useReducedMotion } from '@/lib/motion';
import type { CycleStage, Hub, Project, ProjectStatus } from '@/data/types';

const SLIDE_MS = 8000;
const SKYLINE = "bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x";

type Filter = 'all' | ProjectStatus;

const STATUS_PILL: Record<ProjectStatus, string> = {
  live: 'bg-emerald-400 text-[#04121C]',
  upcoming: 'bg-orange-50 text-orange-800',
  completed: 'bg-cyan text-[#04121C]',
};

function dateRange(p: Project, locale: string) {
  const f = (iso: string, withYear: boolean) =>
    new Intl.DateTimeFormat(locale, withYear ? { month: 'short', year: 'numeric' } : { month: 'short' }).format(
      new Date(`${iso}T12:00:00`),
    );
  if (!p.endDate) return f(p.startDate, true);
  const sameYear = p.startDate.slice(0, 4) === p.endDate.slice(0, 4);
  return `${f(p.startDate, !sameYear)}–${f(p.endDate, true)}`;
}

function reached(p: Project) {
  return p.stages.filter((s) => s.status !== 'upcoming').length;
}

/* ─────────────────────────  Page body  ───────────────────────── */

export function ProjectsIndex({
  projects,
  hubs,
  stages,
}: {
  projects: Project[];
  hubs: Hub[];
  stages: CycleStage[];
}) {
  const t = useTranslations('ProjectsPage');
  const tp = useTranslations('Projects');
  const [filter, setFilter] = useState<Filter>('all');
  const [hubId, setHubId] = useState<string>('all');

  const hubIds = useMemo(() => Array.from(new Set(projects.flatMap((p) => p.hubIds))), [projects]);
  const projectHubs = hubIds
    .map((id) => hubs.find((h) => h.id === id))
    .filter((h): h is Hub => Boolean(h))
    .sort((a, b) => a.city.localeCompare(b.city));
  const countries = new Set(projectHubs.map((h) => h.country)).size;

  const byHub = hubId === 'all' ? projects : projects.filter((p) => p.hubIds.includes(hubId));
  const live = byHub.filter((p) => p.status === 'live');
  const count = (s: ProjectStatus) => byHub.filter((p) => p.status === s).length;

  // "All": live projects lead in the slider; the grid shows everything else.
  // A status filter lists every match in the grid.
  const showSlider = filter === 'all' && live.length > 0;
  const grid =
    filter === 'all' ? byHub.filter((p) => p.status !== 'live') : byHub.filter((p) => p.status === filter);

  const chips: { id: Filter; label: string; count: number; dot: string }[] = [
    { id: 'all', label: t('filterAll'), count: byHub.length, dot: 'bg-cyan' },
    { id: 'live', label: tp('status.live'), count: count('live'), dot: 'bg-emerald-400' },
    { id: 'upcoming', label: tp('status.upcoming'), count: count('upcoming'), dot: 'bg-orange' },
    { id: 'completed', label: tp('status.completed'), count: count('completed'), dot: 'bg-navy' },
  ];

  const heroImage = (projects.find((p) => p.status === 'live') ?? projects[0])?.heroImage;

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-neutral-950 text-white">
        {heroImage ? (
          <Image src={heroImage} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
        ) : null}
        <div aria-hidden className="absolute inset-0 -z-10 bg-black/40 lg:bg-gradient-to-r lg:from-black/85 lg:via-black/55 lg:to-transparent" />
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-36 bg-gradient-to-b from-black/55 to-transparent" />

        <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-36 pt-32 md:px-8 md:pb-44 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center lg:px-12 lg:pt-40">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-orange md:text-sm">{t('eyebrow')}</p>
            <h1 className={cn(anton.className, 'mt-3 text-5xl uppercase leading-[0.92] md:text-7xl lg:text-[72px] xl:text-[80px]')}>
              {t('titleOne')}
              <br />
              <span className="text-cyan">{t('titleTwo')}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/90 md:text-lg">{t('body')}</p>
          </div>
          <div className="rounded-2xl border border-white/35 bg-cyan/95 p-5 text-[#04121C] backdrop-blur-md">
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-navy">{t('glance')}</p>
            <dl className="mt-3 grid grid-cols-2 gap-4">
              {[
                { v: projects.length, l: t('glanceProjects') },
                { v: projects.filter((p) => p.status === 'live').length, l: t('glanceLive'), white: true },
                { v: projectHubs.length, l: t('glanceHubs') },
                { v: countries, l: t('glanceCountries') },
              ].map((s) => (
                <div key={s.l} className="flex flex-col-reverse">
                  <dt className="text-[13px] font-semibold">{s.l}</dt>
                  <dd className={cn(anton.className, 'text-[44px] leading-none', s.white ? 'text-white' : 'text-navy')}>{s.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div aria-hidden className={cn('absolute inset-x-0 bottom-0 h-[90px] md:h-[110px]', SKYLINE)} />
      </section>

      {/* Filter bar */}
      <div className="sticky top-[72px] z-30 border-b border-[#E3EEF3] bg-white/95 shadow-[0_6px_20px_rgba(1,19,67,0.06)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2.5 px-4 py-4 md:px-8 lg:px-12">
          <span className="mr-1 hidden font-mono text-xs font-bold uppercase tracking-eyebrow text-ink-body sm:inline">
            {t('show')}
          </span>
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {chips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilter(c.id)}
                aria-pressed={filter === c.id}
                className={cn(
                  'flex min-h-11 shrink-0 items-center gap-2 rounded-full border-2 px-4 text-[15px] font-bold transition-colors',
                  filter === c.id
                    ? 'border-cyan bg-cyan text-[#04121C]'
                    : 'border-cyan-100 bg-white text-navy hover:border-cyan',
                )}
              >
                <span className={cn('h-2 w-2 rounded-full', c.dot)} aria-hidden />
                {c.label}
                <span className="opacity-60">{c.count}</span>
              </button>
            ))}
          </div>
          <span className="flex-1" />
          <label htmlFor="projects-hub" className="font-mono text-xs font-bold uppercase tracking-eyebrow text-ink-body">
            {t('hub')}
          </label>
          <select
            id="projects-hub"
            value={hubId}
            onChange={(e) => setHubId(e.target.value)}
            className="min-h-11 rounded-full border-2 border-cyan-100 bg-white px-4 text-[15px] font-semibold text-navy"
          >
            <option value="all">{t('allHubs')}</option>
            {projectHubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.city}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showSlider ? <LiveSlider projects={live} /> : null}

      {/* Grid */}
      <section className="bg-cyan-50 px-4 pb-24 pt-14 md:px-8 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-end justify-between gap-4">
            <h2 className={cn(anton.className, 'text-4xl uppercase leading-[0.95] text-navy md:text-[56px]')}>
              {t(`gridTitle.${filter}`)}
            </h2>
            <p className="font-mono text-sm text-ink-body">{t('count', { count: grid.length })}</p>
          </div>
          {grid.length === 0 ? (
            <p className="mt-8 rounded-2xl bg-white p-8 text-center text-ink-body">{t('empty')}</p>
          ) : (
            <div className="mt-7 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
              {grid.map((p) => (
                <ProjectTile key={p.id} project={p} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How every project moves */}
      <section className="bg-cyan pt-20 text-[#04121C]">
        <div className="mx-auto max-w-7xl px-4 md:px-8 lg:px-12">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-navy md:text-sm">{t('cycleEyebrow')}</p>
              <h2 className={cn(anton.className, 'mt-2 text-5xl uppercase leading-[0.95] text-navy md:text-6xl')}>
                {t('cycleTitleOne')}
                <br />
                <span className="text-white">{t('cycleTitleTwo')}</span>
              </h2>
            </div>
            <Link
              href="/#about"
              className="inline-flex min-h-12 items-center gap-2 self-start rounded-full bg-navy px-6 font-extrabold text-white transition-colors hover:bg-navy-700 md:self-auto"
            >
              {t('cycleCta')}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
          <ol className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {stages.map((s) => (
              <li key={s.id} className="flex flex-col gap-1.5 rounded-2xl bg-white/25 p-3.5">
                <span className={cn(anton.className, 'text-[28px] leading-none text-navy')}>
                  {String(s.index).padStart(2, '0')}
                </span>
                <span className="text-[15px] font-extrabold text-navy">{s.name}</span>
                <span className="text-xs leading-snug">{s.summary}</span>
              </li>
            ))}
          </ol>
        </div>
        <div aria-hidden className={cn('mt-12 h-[110px] md:h-[130px]', SKYLINE)} />
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden px-6 py-24 text-center md:py-28">
        <Image src="/lived/group-walking.jpg" alt="" fill sizes="100vw" className="object-cover" />
        <div aria-hidden className="absolute inset-0 bg-orange/[0.88]" />
        <div className="relative mx-auto max-w-3xl">
          <h2 className={cn(anton.className, 'text-5xl uppercase leading-[0.92] text-[#140A04] md:text-[76px]')}>
            {t('ctaTitleOne')}
            <br />
            <span className="text-white">{t('ctaTitleTwo')}</span>
          </h2>
          <p className="mt-5 text-lg font-semibold text-[#140A04]">{t('ctaBody')}</p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row sm:gap-4">
            <Link
              href="/register?intent=host"
              className="inline-flex min-h-14 items-center justify-center rounded-full bg-[#140A04] px-9 text-base font-extrabold text-white transition-colors hover:bg-navy"
            >
              {t('ctaHost')}
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-14 items-center justify-center rounded-full bg-white px-9 text-base font-extrabold text-[#140A04] transition-colors hover:bg-orange-50"
            >
              {t('ctaJoin')}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

/* ─────────────────────────  Live slider  ───────────────────────── */

function LiveSlider({ projects }: { projects: Project[] }) {
  const t = useTranslations('ProjectsPage');
  const tp = useTranslations('Projects');
  const locale = useLocale();
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const n = projects.length;
  const multi = n > 1;
  const running = multi && auto && !hover && !focusWithin && !reduced;

  useEffect(() => {
    if (active >= n) setActive(0);
  }, [n, active]);

  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => setActive((i) => (i + 1) % n), SLIDE_MS);
    return () => clearTimeout(id);
  }, [running, active, n]);

  const go = (i: number) => {
    setAuto(false);
    setActive((i + n) % n);
  };

  const p = projects[Math.min(active, n - 1)];
  const done = reached(p);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('liveLabel')}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocusWithin(false);
      }}
      className="bg-cyan-50 px-4 pt-12 md:px-8 lg:px-12"
    >
      <style>{`
        @keyframes cz-pp-prog { from { width: 0; } to { width: 100%; } }
        @keyframes cz-pp-in { from { opacity: .3; transform: translateX(24px); } to { opacity: 1; transform: none; } }
        .cz-pp-prog { animation: cz-pp-prog ${SLIDE_MS}ms linear forwards; }
        .cz-pp-slide { animation: cz-pp-in .5s cubic-bezier(.16,1,.3,1); }
        @media (prefers-reduced-motion: reduce) { .cz-pp-prog, .cz-pp-slide { animation: none; } }
      `}</style>
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-3">
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">
              {t('happeningNow', { count: n })}
            </p>
            {multi ? (
              <div role="tablist" aria-label={t('liveLabel')} className="no-scrollbar flex gap-2 overflow-x-auto">
                {projects.map((proj, i) => (
                  <button
                    key={proj.id}
                    type="button"
                    role="tab"
                    id={`live-tab-${proj.id}`}
                    aria-selected={i === active}
                    aria-controls="live-panel"
                    onClick={() => go(i)}
                    className={cn(
                      'relative flex min-h-16 min-w-[200px] shrink-0 flex-col justify-center overflow-hidden rounded-2xl border-2 px-4 text-left transition-colors',
                      i === active ? 'border-cyan bg-white' : 'border-cyan-100 bg-transparent opacity-70 hover:opacity-100',
                    )}
                  >
                    <span className="text-base font-extrabold text-navy">{proj.title}</span>
                    <span className="font-mono text-[11px] text-ink-body">{proj.location}</span>
                    {i === active && auto && !reduced ? (
                      <span
                        key={`${proj.id}-${active}`}
                        aria-hidden
                        className="cz-pp-prog absolute bottom-0 left-0 h-1 bg-orange"
                        style={{ animationPlayState: running ? 'running' : 'paused' }}
                      />
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {multi ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => go(active - 1)}
                aria-label={t('prevLive')}
                className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-navy bg-white text-navy transition-colors hover:bg-navy hover:text-white"
              >
                <ArrowLeft size={18} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(active + 1)}
                aria-label={t('nextLive')}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-navy text-white transition-colors hover:bg-navy-700"
              >
                <ArrowRight size={18} aria-hidden />
              </button>
            </div>
          ) : null}
        </div>

        <article
          key={p.id}
          id="live-panel"
          role={multi ? 'tabpanel' : undefined}
          aria-labelledby={multi ? `live-tab-${p.id}` : undefined}
          className="cz-pp-slide grid overflow-hidden rounded-3xl bg-cyan text-[#04121C] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
        >
          <div className="relative min-h-[280px] lg:min-h-[560px]">
            <Image src={p.heroImage} alt="" fill sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
            <span className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-emerald-400 px-3.5 py-1.5 font-mono text-xs font-bold uppercase">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#04121C]" aria-hidden />
              {tp('status.live')}
            </span>
            {multi ? (
              <span className="absolute right-5 top-5 rounded-full bg-navy/75 px-3 py-1.5 font-mono text-xs font-bold text-white">
                {active + 1} / {n}
              </span>
            ) : null}
          </div>
          <div className="flex flex-col gap-5 p-6 md:p-10">
            <p className="font-mono text-xs font-bold uppercase tracking-wide text-navy">
              {p.location} · {dateRange(p, locale)}
            </p>
            <div>
              <h2 className={cn(anton.className, 'text-5xl uppercase leading-[0.95] text-navy md:text-[64px]')}>{p.title}</h2>
              <p className="mt-1.5 text-lg font-bold text-white">{p.subtitle}</p>
            </div>
            <p className="max-w-xl text-base leading-relaxed md:text-[17px]">{p.summary}</p>
            {p.stats.length ? (
              <dl className="grid grid-cols-2 gap-4 border-y-2 border-navy py-4 sm:grid-cols-4">
                {p.stats.slice(0, 4).map((s) => (
                  <div key={s.label} className="flex flex-col-reverse gap-0.5">
                    <dt className="text-[13px]">{s.label}</dt>
                    <dd className={cn(anton.className, 'text-3xl leading-none text-navy md:text-[34px]')}>{s.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-eyebrow text-navy">
                {tp('journey')} · {tp('stageCount', { current: done, total: p.stages.length })}
              </p>
              <ol
                className="mt-2.5 grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${p.stages.length}, minmax(0, 1fr))` }}
              >
                {p.stages.map((s) => (
                  <li key={s.id} className="flex flex-col gap-1.5">
                    <span
                      aria-hidden
                      className={cn(
                        'h-1.5 rounded-full',
                        s.status === 'done' ? 'bg-navy' : s.status === 'live' ? 'bg-orange' : 'bg-white/50',
                      )}
                    />
                    <span
                      className={cn(
                        'hidden text-xs leading-tight sm:block',
                        s.status === 'live' ? 'font-extrabold' : 'font-semibold',
                        s.status === 'upcoming' && 'opacity-60',
                      )}
                    >
                      {s.title}
                    </span>
                    <span className="hidden font-mono text-[10px] opacity-75 sm:block">{s.dateLabel}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-3">
              <Link
                href={`/projects/${p.slug}`}
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-orange px-6 font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600"
              >
                {t('follow')}
                <ArrowRight size={16} aria-hidden />
              </Link>
              {p.hashtags.length ? (
                <span className="font-mono text-[13px] font-bold text-navy">
                  {p.hashtags.map((h) => `#${h}`).join(' · ')}
                </span>
              ) : null}
            </div>
            {/* Skyline along the bottom of the cyan panel */}
            <div aria-hidden className={cn('-mx-6 -mb-6 mt-2 h-[80px] md:-mx-10 md:-mb-10 md:h-[100px]', SKYLINE)} />
          </div>
        </article>

        {multi ? (
          <div className="flex justify-center gap-2 pt-4" aria-hidden>
            {projects.map((proj, i) => (
              <span
                key={proj.id}
                className={cn('h-1.5 rounded-full transition-all duration-300', i === active ? 'w-7 bg-orange' : 'w-2.5 bg-cyan-100')}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ─────────────────────────  Grid tile  ───────────────────────── */

function ProjectTile({ project: p }: { project: Project }) {
  const tp = useTranslations('Projects');
  const locale = useLocale();
  const done = reached(p);
  const current = p.stages.find((s) => s.status === 'live');

  return (
    <article className="group flex flex-col overflow-hidden rounded-[20px] bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(1,19,67,0.14)]">
      <Link href={`/projects/${p.slug}`} className="relative block h-[230px] overflow-hidden">
        <Image
          src={p.heroImage}
          alt=""
          fill
          sizes="(min-width: 1024px) 420px, (min-width: 768px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <span className={cn('absolute left-4 top-4 rounded-full px-3 py-1.5 font-mono text-[11px] font-bold uppercase', STATUS_PILL[p.status])}>
          {tp(`status.${p.status}`)}
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-2.5 p-6">
        <p className="font-mono text-xs font-bold text-cyan-600">
          {p.location} · {dateRange(p, locale)}
        </p>
        <h3 className={cn(anton.className, 'text-4xl uppercase leading-none text-navy')}>
          <Link href={`/projects/${p.slug}`} className="hover:text-cyan-600">
            {p.title}
          </Link>
        </h3>
        <p className="text-[15px] font-bold text-orange-800">{p.subtitle}</p>
        <p className="flex-1 text-[15px] leading-relaxed text-ink-body">{p.summary}</p>
        {p.stats.length ? (
          <dl className="flex gap-6 border-t border-[#E3EEF3] py-3">
            {p.stats.slice(0, 2).map((s) => (
              <div key={s.label} className="flex flex-col-reverse">
                <dt className="text-xs text-ink-body">{s.label}</dt>
                <dd className={cn(anton.className, 'text-[26px] leading-tight text-navy')}>{s.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <div className="flex gap-1" aria-hidden>
            {p.stages.map((s) => (
              <span
                key={s.id}
                className={cn(
                  'h-1.5 flex-1 rounded-full',
                  s.status === 'done' ? 'bg-cyan' : s.status === 'live' ? 'bg-orange' : 'bg-[#D6E3EC]',
                )}
              />
            ))}
          </div>
          <p className="font-mono text-[11px] text-ink-body">
            {current ? `${current.title} · ` : ''}
            {tp('stageCount', { current: done, total: p.stages.length })}
          </p>
        </div>
        <Link
          href={`/projects/${p.slug}`}
          className="mt-1.5 inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-cyan px-5 text-[15px] font-extrabold text-[#04121C] transition-colors hover:bg-cyan-400"
        >
          {tp('viewProject')}
          <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
    </article>
  );
}
