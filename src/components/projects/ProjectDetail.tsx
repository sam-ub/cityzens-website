'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Download, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton, sectionTitle, sectionTitleSm } from '@/lib/fonts';
import type { Activation, Hub, Project, ProjectMedia, ProjectStage } from '@/data/types';

const SKYLINE = "bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x";
const GALLERY_ROW_MIN = 6;

function fmt(iso: string, locale: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, opts).format(new Date(`${iso}T12:00:00`));
}

const CLAMP_LINES = {
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  6: 'line-clamp-6',
} as const;

/**
 * Shows a few lines, then Read more, only when the copy actually overflows.
 * Short text stays as it is, with no control.
 */
function ExpandableText({
  paragraphs,
  lines = 4,
  className,
  paragraphClass,
  buttonClass,
}: {
  paragraphs: string[];
  lines?: keyof typeof CLAMP_LINES;
  className?: string;
  paragraphClass?: (index: number) => string;
  buttonClass?: string;
}) {
  const t = useTranslations('ProjectDetail');
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const copy = paragraphs.filter(Boolean);

  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [copy.join('\n'), open, lines]);

  if (!copy.length) return null;

  return (
    <div className={className}>
      <div ref={ref} className={cn(!open && CLAMP_LINES[lines], copy.length > 1 && 'space-y-4')}>
        {copy.map((para, index) => (
          <p key={`${index}-${para.slice(0, 32)}`} className={paragraphClass?.(index)}>
            {para}
          </p>
        ))}
      </div>
      {overflows || open ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className={cn(
            'mt-3 text-sm font-extrabold underline-offset-4 hover:underline',
            buttonClass ?? 'text-cyan-700',
          )}
        >
          {open ? t('showLess') : t('readMore')}
        </button>
      ) : null}
    </div>
  );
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

const SECTION_LINKS = ['overview', 'objectives', 'journey', 'evidence', 'gallery', 'partners'] as const;
const CHAPTER_PHOTOS = 5;

/* One photo in a chapter. Opens the full-screen viewer; the last tile says how many more there are. */
function PhotoTile({
  media: m,
  onOpen,
  label,
  className,
  sizes,
  more,
  moreWord,
  children,
}: {
  media: ProjectMedia;
  onOpen: () => void;
  label: string;
  className?: string;
  sizes: string;
  more?: number;
  moreWord?: string;
  children?: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onOpen} aria-label={label} className={cn('group relative block overflow-hidden bg-navy text-left', className)}>
      {m.type === 'image' ? (
        <Image src={m.src} alt={m.alt} fill sizes={sizes} className="object-cover transition-transform duration-700 group-hover:scale-105" />
      ) : (
        <video muted playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" aria-label={m.alt}>
          <source src={m.src} />
        </video>
      )}
      {children}
      {more ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-navy/70 text-white transition-colors group-hover:bg-navy/80">
          <span className={cn(anton.className, 'text-4xl leading-none md:text-5xl')}>+{more}</span>
          <span className="text-sm font-bold">{moreWord}</span>
        </span>
      ) : null}
    </button>
  );
}

/* Full-screen viewer for one stage's photos and video. Arrow keys move, Escape closes. */
function Lightbox({
  title,
  media,
  index,
  onIndex,
  onClose,
  labels,
}: {
  title: string;
  media: ProjectMedia[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  labels: { close: string; prev: string; next: string };
}) {
  const count = media.length;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onIndex((index - 1 + count) % count);
      if (e.key === 'ArrowRight') onIndex((index + 1) % count);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [index, count, onIndex, onClose]);

  const m = media[index];
  if (!m) return null;
  const arrow =
    'absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white text-navy shadow-lg transition-transform hover:scale-105';

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white">
      <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-8">
        <p className="min-w-0 truncate text-base font-extrabold md:text-lg">
          {title}
          <span className="ml-3 font-mono text-xs font-bold text-white/70">
            {index + 1} / {count}
          </span>
        </p>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label={labels.close}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/30"
        >
          <X size={20} aria-hidden />
        </button>
      </div>

      <div className="relative min-h-0 flex-1" onClick={onClose}>
        <div className="absolute inset-x-4 inset-y-2 md:inset-x-20" onClick={(e) => e.stopPropagation()}>
          {m.type === 'video' ? (
            <video key={m.id} controls autoPlay className="h-full w-full object-contain" aria-label={m.alt}>
              <source src={m.src} />
            </video>
          ) : (
            <Image key={m.id} src={m.src} alt={m.alt} fill sizes="100vw" className="object-contain" />
          )}
        </div>
        {count > 1 ? (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIndex((index - 1 + count) % count);
              }}
              aria-label={labels.prev}
              className={cn(arrow, 'left-3 md:left-6')}
            >
              <ArrowLeft size={20} aria-hidden />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIndex((index + 1) % count);
              }}
              aria-label={labels.next}
              className={cn(arrow, 'right-3 md:right-6')}
            >
              <ArrowRight size={20} aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      <p className="min-h-12 px-4 py-3 text-center text-sm text-white/85 md:px-8 md:text-base">{m.caption ?? m.alt}</p>
    </div>
  );
}

/* One run linked to the project: what it was, its numbers, and where to see more.
   A run that hasn't happened yet links to its page so people can join it. */
function EvidenceCard({ activation }: { activation: Activation }) {
  const t = useTranslations('ProjectDetail');
  const locale = useLocale();
  const when = activation.date
    ? fmt(activation.date, locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
  const stats = [
    activation.participants != null && { v: String(activation.participants), l: t('participants') },
    activation.distanceKm != null && { v: `${activation.distanceKm} km`, l: t('route') },
    activation.pmAverage != null && { v: `${activation.pmAverage} µg/m³`, l: t('averagePm') },
  ].filter((m): m is { v: string; l: string } => Boolean(m));

  return (
    <div id={activation.id} className="scroll-mt-40 overflow-hidden rounded-3xl bg-cyan text-[#04121C]">
      <div className="flex flex-col gap-5 px-6 pb-4 pt-5 lg:flex-row lg:items-center lg:justify-between lg:gap-7">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[13px] font-extrabold text-navy">{activation.upcoming ? t('upNext') : t('activationEvidence')}</span>
          <span className="text-xl font-extrabold tracking-[-0.01em] text-navy md:text-[22px]">{activation.name}</span>
          <span className="text-[13px] font-semibold">{[when, activation.location].filter(Boolean).join(' · ')}</span>
        </div>
        {stats.length ? (
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            {stats.map((m) => (
              <div key={m.l} className="flex flex-col-reverse">
                <dt className="text-[13px] font-semibold">{m.l}</dt>
                <dd className={cn(anton.className, 'text-[34px] leading-none text-navy')}>{m.v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="flex shrink-0 flex-wrap gap-2.5">
          {activation.runSlug ? (
            <Link
              href={activation.upcoming ? `/run/${activation.runSlug}` : `/run_experience/${activation.runSlug}`}
              className="inline-flex min-h-12 items-center rounded-full bg-white px-5 font-extrabold text-navy transition-colors hover:bg-cyan-50"
            >
              {activation.upcoming ? t('joinRun') : t('seeRunPhotos')}
            </Link>
          ) : null}
          {activation.portalRunId ? (
            <Link
              href={`/data?run=${activation.portalRunId}`}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-navy px-5 font-extrabold text-white transition-colors hover:bg-navy-700"
            >
              {t('openData')}
              <ArrowUpRight size={17} aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>
      <div aria-hidden className={cn('h-14 md:h-16', SKYLINE)} />
    </div>
  );
}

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
  // Runs linked to the project carry on the journey as stages of their own, in date order
  // with the project's stages. A run pinned to a stage (activationId) stays inside that stage.
  const pinned = new Set(p.stages.map((st) => st.activationId).filter(Boolean));
  const runStages: ProjectStage[] = projectActivations
    .filter((a) => !pinned.has(a.id))
    .map((a) => ({
      id: a.id,
      order: 0,
      kind: 'activation',
      title: a.name,
      // Same day-month-year order as the project's own stage dates.
      dateLabel: a.date ? fmt(a.date, locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '',
      status: a.upcoming ? 'upcoming' : 'done',
      summary: a.summary,
      body: a.summary,
      media: [],
      activationId: a.id,
      startDate: a.date || undefined,
      endDate: a.date || undefined,
    }));
  // Stages without dates keep their place by borrowing the date of the stage before them.
  let lastDate = '';
  const dated = [...p.stages]
    .sort((a, b) => a.order - b.order)
    .map((st) => {
      lastDate = st.startDate || st.endDate || lastDate;
      return { st, key: lastDate };
    });
  const journey = [...dated, ...runStages.map((st) => ({ st, key: st.startDate ?? '' }))]
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => a.key.localeCompare(b.key) || a.index - b.index)
    .map(({ st }) => st);
  const reached = p.stages.filter((s) => s.status !== 'upcoming').length;

  const [viewer, setViewer] = useState<{ title: string; media: ProjectMedia[]; index: number } | null>(null);
  const told = journey.filter((s) => s.status !== 'upcoming');
  const upcoming = journey.filter((s) => s.status === 'upcoming');
  // Numbered in the order shown: what has happened first, then what comes next.
  const stageNumber = new Map([...told, ...upcoming].map((s, i) => [s.id, i + 1]));
  const numberOf = (s: ProjectStage) => String(stageNumber.get(s.id) ?? s.order).padStart(2, '0');
  const objectives = p.objectives ?? [];
  const sectionLinks = SECTION_LINKS.filter((id) => id !== 'objectives' || objectives.length > 0);

  const dates = `${fmt(p.startDate, locale, { day: 'numeric', month: 'short' })}${
    p.endDate ? ` – ${fmt(p.endDate, locale, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''
  }`;
  // The gallery drifts past in two rows once there are enough photos to fill them; fewer sit as a still grid.
  const galleryImages = p.gallery.filter((m) => m.type === 'image');
  const galleryMoves = galleryImages.length >= GALLERY_ROW_MIN;
  const fillRow = (row: ProjectMedia[]) => {
    const out = [...row];
    while (row.length && out.length < GALLERY_ROW_MIN) out.push(...row);
    return out;
  };
  const galleryHalf = Math.ceil(galleryImages.length / 2);
  const galleryRows = [fillRow(galleryImages.slice(0, galleryHalf)), fillRow(galleryImages.slice(galleryHalf))];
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

        <div className="mx-auto max-w-[1440px] px-4 pb-36 pt-28 md:px-8 md:pb-44 lg:px-20 lg:pt-32">
          <nav aria-label={t('breadcrumb')} className="font-mono text-xs text-white/80 md:text-[13px]">
            <Link href="/projects" className="hover:text-cyan">{t('allProjects')}</Link>
            <span className="mx-2 text-cyan">/</span>
            <span aria-current="page">{p.title}</span>
          </nav>

          <div className="mt-10 grid gap-10 lg:mt-24 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className={cn('inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-xs font-bold', statusPill)}>
                  {p.status === 'live' ? <span className="h-2 w-2 animate-pulse rounded-full bg-[#04121C]" aria-hidden /> : null}
                  {t(`projectStatus.${p.status}`)}
                </span>
                <span className="font-mono text-xs font-bold uppercase tracking-eyebrow text-orange md:text-[13px]">{p.location}</span>
              </div>
              <h1 className={cn(anton.className, 'mt-4 text-6xl uppercase leading-[0.9] md:text-[88px] lg:text-[104px]')}>{p.title}</h1>
              <p className="mt-3 text-xl font-bold leading-snug text-cyan md:text-2xl">{p.subtitle}</p>
              <ExpandableText
                paragraphs={[p.summary]}
                lines={3}
                className="mt-5 max-w-xl"
                paragraphClass={() => 'text-base leading-relaxed text-white/90 md:text-lg'}
                buttonClass="text-white"
              />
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
                <p className="mt-5 flex justify-between border-t-2 border-navy pt-4 font-mono text-xs font-bold">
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
        <div className="mx-auto flex max-w-[1440px] items-center gap-2 px-4 py-3 md:px-8 lg:px-20">
          <span className="mr-3 hidden text-lg font-extrabold text-navy lg:inline">{p.title}</span>
          <div className="no-scrollbar flex gap-1 overflow-x-auto">
            {sectionLinks.map((id) => (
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
      <section id="overview" className="scroll-mt-40 bg-white px-4 py-20 md:px-8 md:py-28 lg:px-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('theProject')}</p>
            <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
              {t('whyOne')}
              <br />
              <span className="text-cyan">{t('whyTwo')}</span>
            </h2>
            <ExpandableText
              paragraphs={p.body}
              lines={6}
              className="mt-6"
              paragraphClass={(index) =>
                cn('leading-relaxed', index === 0 ? 'text-lg font-semibold text-navy md:text-xl' : 'text-base text-ink-body md:text-[17px]')
              }
            />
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

        {/* Objectives are optional: the block is left out when a project has none. */}
        {objectives.length ? (
          <div id="objectives" className="mx-auto mt-16 max-w-7xl scroll-mt-40 md:mt-20">
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('objectivesEyebrow')}</p>
            <h3 className={cn(sectionTitleSm, 'mt-2 text-navy')}>{t('objectivesTitle')}</h3>
            <ul className={cn('mt-6 grid gap-4 sm:grid-cols-2', objectives.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
              {objectives.map((o, i) => (
                <li
                  key={o.title}
                  className={cn(
                    'flex min-h-[210px] flex-col gap-3 rounded-[20px] p-6',
                    i === 0 ? 'bg-cyan text-[#04121C]' : 'bg-cyan-50 text-navy',
                  )}
                >
                  <span className={cn(anton.className, 'text-[44px] leading-none', i === 0 ? 'text-white' : 'text-cyan')}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="text-xl font-extrabold leading-tight">{o.title}</span>
                  {o.text ? (
                    <span className={cn('text-[15px] leading-relaxed', i === 0 ? 'text-[#04121C]' : 'text-ink-body')}>{o.text}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* ───── Journey, told in photos: each stage is a photo chapter and the words are its caption ───── */}
      <section id="journey" className="scroll-mt-40 bg-cyan-50 px-4 py-20 md:px-8 md:py-28 lg:px-20">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('journeyEyebrow')}</p>
              <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
                {t('journeyOne')}
                <br />
                <span className="text-cyan">{t('journeyTwo')}</span>
              </h2>
            </div>
            <div className="flex max-w-md flex-col gap-3 md:items-end">
              <p className="text-base leading-relaxed text-ink-body md:text-right md:text-[17px]">{t('journeyPhotos')}</p>
              <div className="flex items-center gap-2.5 text-sm font-bold text-navy">
                <div className="flex gap-1" aria-hidden>
                  {p.stages.map((s) => (
                    <span
                      key={s.id}
                      className={cn('h-2 w-8 rounded-full', s.status === 'done' ? 'bg-cyan' : s.status === 'live' ? 'bg-orange' : 'bg-cyan-100')}
                    />
                  ))}
                </div>
                {t('stagesReached', { current: reached, total: p.stages.length })}
              </div>
            </div>
          </div>

          <ol aria-label={t('projectJourney')} className="mt-14 flex flex-col gap-16 md:mt-[72px] md:gap-[72px]">
            {told.map((s, i) => {
              const live = s.status === 'live';
              const flip = i % 2 === 1;
              const activation = s.activationId ? projectActivations.find((a) => a.id === s.activationId) : undefined;
              const shown = s.media.slice(0, CHAPTER_PHOTOS);
              const extra = s.media.length - shown.length;
              const [lead, ...rest] = shown;
              const open = (index: number) => setViewer({ title: s.title, media: s.media, index });
              const viewLabel = (index: number) => t('viewPhoto', { index: index + 1, total: s.media.length });
              const quote = s.quote ? (
                <>
                  <p className="text-[17px] font-bold leading-snug text-navy">“{s.quote.text}”</p>
                  <footer className="mt-2 text-[13px] text-ink-body">
                    <b className="text-navy">{s.quote.name}</b> · {s.quote.role}
                  </footer>
                </>
              ) : null;

              return (
                <li key={s.id} id={`stage-${s.id}`} className="flex scroll-mt-40 flex-col gap-5">
                  {/* The words: short, and above the photos like a caption card. */}
                  <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-end lg:gap-12">
                    <div className="flex items-center gap-4 md:gap-5">
                      <span className={cn(anton.className, 'text-6xl leading-[0.9] md:text-[96px]', live ? 'text-orange' : 'text-cyan')}>
                        {numberOf(s)}
                      </span>
                      <div className="flex min-w-0 flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'rounded-full px-3 py-1.5 text-[13px] font-extrabold',
                              live ? 'bg-orange text-[#1A0A02]' : 'bg-white text-cyan-700',
                            )}
                          >
                            {t(`stageStatus.${s.status}`)}
                          </span>
                          <span className="text-sm font-bold text-ink-body">
                            {s.media.length ? t('stagePhotos', { date: s.dateLabel, count: s.media.length }) : s.dateLabel}
                          </span>
                        </div>
                        <h3 className="text-[28px] font-extrabold leading-[1.1] tracking-[-0.02em] text-navy md:text-4xl">{s.title}</h3>
                        {s.reports?.length ? (
                          <div className="mt-1 flex flex-wrap gap-2.5">
                            {s.reports.map((r, n) => (
                              <a
                                key={r.href}
                                href={r.href}
                                target="_blank"
                                rel="noopener"
                                title={r.filename}
                                download
                                className={cn(
                                  'inline-flex min-h-11 items-center gap-2.5 rounded-full pl-3 pr-4 text-sm font-extrabold transition-colors',
                                  n === 0 ? 'bg-navy text-white hover:bg-navy-700' : 'border-2 border-navy text-navy hover:bg-navy hover:text-white',
                                )}
                              >
                                <Download size={17} aria-hidden />
                                {r.label ?? t('downloadReport')}
                                {r.detail ? <span className="font-semibold opacity-70">{r.detail}</span> : null}
                              </a>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <ExpandableText
                      paragraphs={s.body && s.body !== s.summary ? [s.summary, s.body] : [s.summary || s.body]}
                      lines={3}
                      paragraphClass={(index) =>
                        index === 0 && s.body !== s.summary
                          ? 'text-base font-bold leading-snug text-navy md:text-[17px]'
                          : 'text-base leading-relaxed text-ink-body md:text-[17px]'
                      }
                    />
                  </div>

                  {/* On small screens the quote sits here; on large ones it rides on the lead photo. */}
                  {quote ? <blockquote className="m-0 rounded-2xl bg-white p-5 lg:hidden">{quote}</blockquote> : null}

                  {/* The photos: one large and up to four small. Sides swap from one stage to the next. */}
                  {lead ? (
                    <div
                      className={cn(
                        'grid gap-3 md:gap-3.5',
                        rest.length ? (flip ? 'lg:h-[540px] lg:grid-cols-[520px_minmax(0,1fr)]' : 'lg:h-[540px] lg:grid-cols-[minmax(0,1fr)_520px]') : '',
                      )}
                    >
                      <PhotoTile
                        media={lead}
                        onOpen={() => open(0)}
                        label={viewLabel(0)}
                        sizes="(min-width: 1024px) 760px, 100vw"
                        className={cn(
                          'h-64 rounded-3xl sm:h-80',
                          rest.length ? 'lg:h-auto' : 'lg:h-[540px]',
                          flip && rest.length ? 'lg:order-2' : '',
                          live && 'border-4 border-orange',
                        )}
                      >
                        {lead.caption ? (
                          <span className={cn('absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-6 pb-5 pt-16 text-lg font-extrabold text-white md:text-xl', quote && 'lg:hidden')}>
                            {lead.caption}
                          </span>
                        ) : null}
                        {s.finding ? (
                          <span className="absolute right-4 top-4 flex rotate-3 items-center gap-3 rounded-2xl bg-orange px-4 py-3 text-[#1A0A02] shadow-[0_14px_30px_rgba(0,0,0,0.3)] md:right-5 md:top-5 md:px-5 md:py-3.5">
                            <span className={cn(anton.className, 'text-4xl leading-none md:text-[52px]')}>{s.finding.value}</span>
                            <span className="max-w-[120px] text-sm font-extrabold leading-tight md:text-[15px]">{s.finding.label}</span>
                          </span>
                        ) : null}
                        {quote ? (
                          <span className="absolute bottom-5 left-5 hidden w-[430px] max-w-[calc(100%-2.5rem)] rounded-2xl bg-white px-5 py-4 shadow-[0_14px_30px_rgba(0,0,0,0.3)] lg:block">
                            {quote}
                          </span>
                        ) : null}
                      </PhotoTile>

                      {rest.length ? (
                        <div
                          className={cn(
                            'grid gap-3 md:gap-3.5',
                            rest.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
                            rest.length <= 2 ? 'lg:grid-cols-1 lg:grid-rows-2' : 'lg:grid-rows-2',
                          )}
                        >
                          {rest.map((m, n) => (
                            <PhotoTile
                              key={m.id}
                              media={m}
                              onOpen={() => open(n + 1)}
                              label={n === rest.length - 1 && extra > 0 ? t('morePhotos', { count: extra }) : viewLabel(n + 1)}
                              sizes="(min-width: 1024px) 260px, 50vw"
                              more={n === rest.length - 1 && extra > 0 ? extra : undefined}
                              moreWord={t('morePhotosWord', { count: extra })}
                              className={cn('h-36 rounded-2xl sm:h-48 lg:h-auto', rest.length === 3 && n === 0 && 'col-span-2')}
                            >
                              {m.caption ? (
                                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3.5 pb-3 pt-9 text-[13px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                                  {m.caption}
                                </span>
                              ) : null}
                            </PhotoTile>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Run stats sit under the photos as a slim strip, over the city skyline. */}
                  {activation ? <EvidenceCard activation={activation} /> : null}
                </li>
              );
            })}
          </ol>

          {/* Coming next: no photos yet, so these stay small. */}
          {upcoming.length ? (
            <div className="mt-16 md:mt-[72px]">
              <h3 className="text-[22px] font-extrabold text-navy">{t('comingNext')}</h3>
              <ul className="mt-4 grid gap-4 md:grid-cols-2">
                {upcoming.map((s) => (
                  <li key={s.id} id={`stage-${s.id}`} className="flex scroll-mt-40 items-center gap-5 rounded-3xl border-[3px] border-dashed border-[#A9D9F2] px-6 py-5">
                    <span className={cn(anton.className, 'text-5xl leading-none text-[#A9D9F2] md:text-[56px]')}>{numberOf(s)}</span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-[13px] font-bold text-ink-body">{s.dateLabel}</span>
                      <span className="text-xl font-extrabold leading-tight text-navy md:text-[22px]">{s.title}</span>
                      <ExpandableText paragraphs={[s.summary || s.body]} lines={3} paragraphClass={() => 'text-[15px] leading-relaxed text-ink-body'} />
                      {(() => {
                        const run = s.activationId ? projectActivations.find((a) => a.id === s.activationId) : undefined;
                        return run?.runSlug ? (
                          <Link
                            href={`/run/${run.runSlug}`}
                            className="mt-2 inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-orange px-5 text-sm font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600"
                          >
                            {t('joinRun')}
                            <ArrowRight size={16} aria-hidden />
                          </Link>
                        ) : null;
                      })()}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      {viewer ? (
        <Lightbox
          title={viewer.title}
          media={viewer.media}
          index={viewer.index}
          onIndex={(index) => setViewer({ ...viewer, index })}
          onClose={() => setViewer(null)}
          labels={{ close: t('closeViewer'), prev: t('prevPhoto'), next: t('nextPhoto') }}
        />
      ) : null}

      {/* ───── Gallery: every photo from the project, drifting past edge to edge ───── */}
      {p.gallery.length ? (
        <section id="gallery" className="scroll-mt-40 overflow-hidden bg-white py-20 md:py-28">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 md:flex-row md:items-end md:justify-between md:px-8 lg:px-20">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('gallery')}</p>
              <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
                {t('streetsOne')}
                <br />
                <span className="text-cyan">{t('streetsTwo')}</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setViewer({ title: p.title, media: p.gallery, index: 0 })}
              className="inline-flex min-h-[52px] items-center gap-2 self-start rounded-full bg-navy px-6 font-extrabold text-white transition-colors hover:bg-navy-700 md:self-auto"
            >
              {t('viewAll', { count: p.gallery.length })}
              <ArrowRight size={16} aria-hidden />
            </button>
          </div>

          {galleryMoves ? (
            <div className="cz-pg-track mt-9 flex flex-col gap-3.5">
              <style>{`
                @keyframes cz-pg-left { from { transform: translateX(0); } to { transform: translateX(-50%); } }
                @keyframes cz-pg-right { from { transform: translateX(-50%); } to { transform: translateX(0); } }
                .cz-pg-row { animation: cz-pg-left 70s linear infinite; }
                .cz-pg-row.cz-pg-rev { animation-name: cz-pg-right; animation-duration: 84s; }
                .cz-pg-track:hover .cz-pg-row, .cz-pg-track:focus-within .cz-pg-row { animation-play-state: paused; }
              `}</style>
              {galleryRows.map((row, r) => (
                <div key={r} className={cn('cz-pg-row flex w-max', r === 1 && 'cz-pg-rev')}>
                  {/* Rendered twice so the -50% slide loops without a jump; the copy is hidden from assistive tech. */}
                  {[0, 1].map((copy) =>
                    row.map((m, n) => (
                      <button
                        key={`${copy}-${n}`}
                        type="button"
                        tabIndex={copy === 1 ? -1 : undefined}
                        aria-hidden={copy === 1 || undefined}
                        aria-label={m.alt}
                        onClick={() => setViewer({ title: p.title, media: p.gallery, index: Math.max(p.gallery.indexOf(m), 0) })}
                        className="group relative mr-3.5 h-48 shrink-0 overflow-hidden rounded-2xl bg-cyan-50 md:h-[270px]"
                        style={{ width: [400, 320, 440, 360, 300][(n + r * 2) % 5] * 0.9 }}
                      >
                        <Image src={m.src} alt="" fill sizes="400px" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                      </button>
                    )),
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="mx-auto mt-9 grid max-w-[1440px] auto-rows-[160px] grid-cols-2 gap-3.5 px-4 md:auto-rows-[230px] md:grid-cols-4 md:px-8 lg:px-20">
              {p.gallery.map((m, i) => (
                <Media key={m.id} media={m} sizes="(min-width: 768px) 25vw, 50vw" className={cn('h-full', i % 5 === 0 && 'col-span-2 row-span-2')} />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* ───── Partners + resources ───── */}
      {p.sponsors.length || p.downloads.length ? (
        <section id="partners" className="scroll-mt-40 bg-cyan-50 px-4 py-20 md:px-8 md:py-24 lg:px-20">
          <div className="mx-auto flex max-w-7xl flex-col gap-16">
            {p.sponsors.length ? (
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('backedBy')}</p>
                <h2 className={cn(sectionTitleSm, 'mt-2 text-navy')}>{t('partners')}</h2>
                <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {p.sponsors.map((s) => (
                    <li key={s.name} className="flex items-center gap-4 rounded-2xl bg-white p-4">
                      {s.logo ? (
                        <span className="relative h-10 w-24 shrink-0">
                          <Image src={s.logo} alt="" fill unoptimized className="object-contain object-left" />
                        </span>
                      ) : null}
                      <span className="flex flex-col gap-1">
                        <b className="text-base text-navy">{s.name}</b>
                        <span className="text-xs font-semibold text-orange-800">{s.role}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {p.downloads.length ? (
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('resources')}</p>
                <h2 className={cn(sectionTitleSm, 'mt-2 text-navy')}>{t('downloadsShort')}</h2>
                <ul className="mt-6 grid grid-cols-1 gap-2.5 md:grid-cols-2">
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
                          <span className="rounded-full bg-[#F4F7FB] px-2.5 py-1 font-mono text-[11px] font-bold text-ink-body">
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
        <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 md:flex-row md:items-end md:justify-between md:px-8 lg:px-20">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-navy md:text-sm">{t('dataEyebrow')}</p>
            <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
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
          <h2 className={cn(anton.className, 'text-5xl uppercase leading-[0.92] text-[#140A04] md:text-6xl')}>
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
