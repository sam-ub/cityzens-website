'use client';

import type {ReactNode} from 'react';
import {ArrowRight, Check, Download, Footprints, Lock, PlayCircle} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import {RESOURCES} from '@/data/dashboard';
import {GUIDES, guideHref, type Guide, type GuideSlug} from '@/data/guides';
import {can, hasLevel} from '@/lib/permissions';
import {cn} from '@/lib/utils';
import {Card, PageHeader} from '@/components/dashboard/DashboardUI';
import {AudienceChip} from './GuidePage';
import {GuideShot} from './GuideShot';

/* ---------------------------------------------------------------- roadmap */

export type StopState = 'done' | 'current' | 'next' | 'open' | 'locked';

type Stop = {key: string; links: Array<{href: string; label: string}>};

const STAFF_ROLES = ['hub-coordinator', 'supervisor', 'admin', 'comms'] as const;

/**
 * Where someone is on the journey: levels come from their account, "create a
 * run" is done once they have created one. Exploring the portal and making a
 * report aren't things you finish, so they stay open. Staff see the whole
 * map open, without "You are here".
 */
export function journeyStates(user: SessionUser, runsCreated: number | null): StopState[] {
  const staff = user.staffRoles.some((role) => (STAFF_ROLES as readonly string[]).includes(role));
  if (staff) return ['done', 'open', 'open', 'open', 'open', 'open'];
  if (!hasLevel(user, 'run-tracker')) return ['done', 'current', 'next', 'locked', 'locked', 'locked'];
  if (!hasLevel(user, 'run-leader')) return ['done', 'done', 'current', 'locked', 'locked', 'locked'];
  if (!runsCreated) return ['done', 'done', 'done', 'current', 'open', 'open'];
  return ['done', 'done', 'done', 'done', 'current', 'open'];
}

function StopDot({state, n}: {state: StopState; n: number}) {
  if (state === 'done') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange text-white">
        <Check size={17} strokeWidth={3} aria-hidden />
      </span>
    );
  }
  if (state === 'locked') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef2f7] text-navy/40">
        <Lock size={15} aria-hidden />
      </span>
    );
  }
  return (
    <span
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold',
        state === 'current' && 'bg-navy text-white shadow-[0_0_0_5px_rgba(243,114,46,0.35)]',
        state === 'next' && 'border-2 border-dashed border-orange bg-white text-orange',
        state === 'open' && 'border-2 border-orange bg-white text-orange',
      )}
    >
      {n}
    </span>
  );
}

function StopCard({stop, state, index}: {stop: Stop; state: StopState; index: number}) {
  const t = useTranslations('Guides.roadmap');
  const current = state === 'current';
  return (
    <div
      className={cn(
        'relative flex h-full flex-col gap-1.5 rounded-2xl border p-4 pt-5',
        current && 'border-navy bg-navy text-white shadow-[0_18px_36px_-22px_rgba(1,19,67,0.9)]',
        state === 'done' && 'border-navy/8 bg-white',
        state === 'open' && 'border-orange/35 bg-white',
        state === 'next' && 'border-dashed border-orange/60 bg-[#FFFCFA]',
        state === 'locked' && 'border-navy/6 bg-[#f7f9fc] text-navy/50',
      )}
    >
      {current || state === 'next' ? (
        <span
          className={cn(
            'absolute -top-2.5 left-4 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold',
            current ? 'bg-orange text-white' : 'bg-orange-50 text-orange-800',
          )}
        >
          {current ? t('youAreHere') : t('next')}
        </span>
      ) : null}
      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] opacity-60">{t('step', {n: index + 1})}</span>
      <b className="text-[15px] leading-snug">{t(`stops.${stop.key}.title`)}</b>
      <span className={cn('flex-1 text-xs leading-5', current ? 'text-white/70' : 'text-navy/60')}>{t(`stops.${stop.key}.how`)}</span>
      {stop.key === 'portal' ? (
        <span
          className={cn(
            'border-t pt-1.5 text-[11px] leading-[1.45]',
            current ? 'border-white/15 text-white/60' : 'border-navy/8 text-navy/50',
          )}
        >
          {t('portalNote')}
        </span>
      ) : null}
      {state === 'done' ? (
        <span className="text-[11.5px] font-semibold text-[#1E7A45]">{t('done')}</span>
      ) : state === 'locked' ? (
        <span className="text-[11px] text-navy/45">{t('locked')}</span>
      ) : (
        <span className="flex flex-col gap-0.5">
          {stop.links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn('text-xs font-bold hover:underline', current ? 'text-[#FF9B6B]' : 'text-orange-800')}
            >
              {link.label} →
            </Link>
          ))}
        </span>
      )}
    </div>
  );
}

export function JourneyRoadmap({user, runsCreated}: {user: SessionUser; runsCreated: number | null}) {
  const t = useTranslations('Guides.roadmap');
  const states = journeyStates(user, runsCreated);
  const staff = !states.includes('current');
  const stops: Stop[] = [
    {key: 'register', links: []},
    {key: 'tracker', links: [{href: '/dashboard/training/run-tracker', label: t('stops.tracker.link')}]},
    {key: 'leader', links: [{href: '/dashboard/training/run-leader', label: t('stops.leader.link')}]},
    {
      key: 'create',
      links: [
        {href: guideHref('create-a-run'), label: t('readGuide')},
        {href: '/dashboard/runs?tab=create', label: t('stops.create.link')},
      ],
    },
    {
      key: 'portal',
      links: [
        {href: guideHref('data-portal'), label: t('readGuide')},
        {href: '/data?tour=1', label: t('takeTour')},
      ],
    },
    {
      key: 'report',
      links: [
        {href: guideHref('generate-a-report'), label: t('readGuide')},
        {href: '/dashboard/report', label: t('stops.report.link')},
      ],
    },
  ];
  const currentIndex = states.indexOf('current');
  // The solid part of the line runs up to the current stop (or the last one done).
  const reached = currentIndex >= 0 ? currentIndex : staff ? 0 : states.lastIndexOf('done');
  const headline = staff
    ? t('headline.staff')
    : t(`headline.${stops[currentIndex]?.key ?? 'report'}`, {name: user.name.split(' ')[0] || user.name});

  return (
    <section className="rounded-3xl border border-navy/10 bg-white p-5 shadow-[0_14px_34px_-28px_rgba(1,19,67,0.6)] md:p-6">
      <div className="flex flex-col justify-between gap-2 md:flex-row md:items-end">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('eyebrow')}</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-navy">{headline}</h2>
        </div>
        <p className="text-xs text-navy/55">{t('hint')}</p>
      </div>

      {/* Desktop: one row with a line through the dots. Phone: the line runs down. */}
      <ol className="relative mt-6 grid gap-3 md:grid-cols-6 md:gap-3.5">
        <span
          aria-hidden
          className="absolute left-[8.33%] right-[8.33%] top-[16px] hidden h-[3px] bg-[repeating-linear-gradient(90deg,rgba(1,19,67,0.18)_0_8px,transparent_8px_14px)] md:block"
        />
        <span
          aria-hidden
          className="absolute left-[8.33%] top-[16px] hidden h-[3px] bg-orange md:block"
          style={{width: `calc((100% - 16.66%) * ${reached / 5})`}}
        />
        <span aria-hidden className="absolute bottom-6 left-[17px] top-6 w-[3px] bg-navy/15 md:hidden" />
        {stops.map((stop, index) => (
          <li
            key={stop.key}
            aria-current={states[index] === 'current' ? 'step' : undefined}
            className="relative grid grid-cols-[36px_minmax(0,1fr)] items-start gap-3 md:flex md:flex-col md:items-center md:gap-3"
          >
            <span className="relative z-10">
              <StopDot state={states[index]} n={index + 1} />
            </span>
            <div className="w-full md:flex-1">
              <StopCard stop={stop} state={states[index]} index={index} />
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-cyan/25 bg-cyan-50 px-4 py-3.5 sm:flex-row sm:items-center">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan text-white">
          <Footprints size={18} aria-hidden />
        </span>
        <div className="flex-1">
          <b className="text-sm text-cyan-800">{t('join.title')}</b>
          <p className="mt-0.5 text-[12.5px] text-cyan-700">{t('join.text')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={guideHref('join-a-run')}
            className="inline-flex h-9 items-center rounded-full border border-navy/15 bg-white px-4 text-[12.5px] font-semibold text-navy hover:border-orange/40"
          >
            {t('join.guide')}
          </Link>
          <Link
            href="/runs"
            className="inline-flex h-9 items-center rounded-full bg-navy px-4 text-[12.5px] font-semibold text-white hover:bg-navy-800"
          >
            {t('join.find')} →
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- guide cards */

/** The guide most relevant to this person goes first. */
function firstGuide(user: SessionUser): GuideSlug {
  if (user.staffRoles.some((role) => (STAFF_ROLES as readonly string[]).includes(role))) return 'data-portal';
  if (hasLevel(user, 'run-leader')) return 'create-a-run';
  return 'join-a-run';
}

const CARD_ORDER: GuideSlug[] = ['create-a-run', 'data-portal', 'generate-a-report', 'join-a-run'];

function GuideCard({guide, first}: {guide: Guide; first: boolean}) {
  const t = useTranslations('Guides');
  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_14px_34px_-28px_rgba(1,19,67,0.6)]',
        first ? 'border-orange ring-2 ring-orange/30' : 'border-navy/10',
      )}
    >
      <div className="relative">
        <GuideShot src={guide.thumb.image} alt="" crop={guide.thumb.crop} framed={false} className="aspect-[2/1]" />
        {first ? (
          <span className="absolute left-3 top-3 rounded-full bg-orange px-2.5 py-1 text-[11px] font-semibold text-white">
            {t('resources.startHere')}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        <span className="self-start">
          <AudienceChip guide={guide} />
        </span>
        <h3 className="text-lg font-semibold leading-snug text-navy">{t(`guides.${guide.slug}.title`)}</h3>
        <p className="flex-1 text-[13.5px] leading-6 text-navy/65">{t(`guides.${guide.slug}.summary`)}</p>
        <p className="text-xs text-navy/50">
          {t('common.meta', {steps: guide.steps.length, minutes: guide.minutes})}
          {guide.tour ? ` · ${t('common.tourAvailable')}` : ''}
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          <Link
            href={guideHref(guide.slug)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-orange px-4 text-[13px] font-semibold text-white transition hover:bg-orange-600"
          >
            {t('common.readGuide')} <ArrowRight size={14} aria-hidden />
          </Link>
          {guide.tour ? (
            <Link
              href={guide.tour.href}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-navy/15 px-4 text-[13px] font-semibold text-navy transition hover:border-orange/40"
            >
              <PlayCircle size={15} aria-hidden /> {t('common.takeTour')}
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}

/* ---------------------------------------------------------------- page */

function SectionTitle({title, note}: {title: string; note?: ReactNode}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3">
      <h2 className="text-lg font-semibold tracking-tight text-navy">{title}</h2>
      {note ? <span className="text-[13px] text-navy/55">{note}</span> : null}
    </div>
  );
}

export function ResourcesView({user, runsCreated}: {user: SessionUser; runsCreated: number | null}) {
  const t = useTranslations('Guides');
  const td = useTranslations('Dashboard');
  const first = firstGuide(user);
  const guides = [first, ...CARD_ORDER.filter((slug) => slug !== first)]
    .map((slug) => GUIDES.find((guide) => guide.slug === slug))
    .filter((guide): guide is Guide => guide != null);
  // Templates and checklists are for the people who lead runs.
  const showTemplates = can(user, 'view-templates');

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader title={td('pages.resourcesTitle')} body={t('resources.body')} />
      <JourneyRoadmap user={user} runsCreated={runsCreated} />
      <section className="space-y-4">
        <SectionTitle title={t('resources.guidesTitle')} note={t('resources.guidesNote')} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {guides.map((guide) => (
            <GuideCard key={guide.slug} guide={guide} first={guide.slug === first} />
          ))}
        </div>
      </section>
      {showTemplates ? (
        <section className="space-y-4">
          <SectionTitle title={t('resources.templatesTitle')} />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {RESOURCES.map((resource) => (
              <Card key={resource.id}>
                <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-cyan">{resource.category}</p>
                <h3 className="mt-3 text-sm font-semibold text-navy">{resource.title}</h3>
                <p className="mt-2 text-xs text-navy/50">{resource.format}</p>
                <button className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-orange">
                  <Download size={14} /> {td('resources.open')}
                </button>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
