'use client';

import Image from 'next/image';
import {motion} from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  Download,
  MapPin,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {Button, Eyebrow, Section} from '@/components/ui';
import {reveal, revealStagger} from '@/lib/motion';
import {cn} from '@/lib/utils';
import type {
  Activation,
  Hub,
  Project,
  ProjectMedia,
  ProjectStage,
} from '@/data/types';

function formatProjectDate(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${iso}T12:00:00`));
}

function MediaTile({
  media,
  className,
  tilt,
}: {
  media: ProjectMedia;
  className?: string;
  tilt?: 'left' | 'right';
}) {
  if (media.type === 'video') {
    return (
      <div className={cn('relative overflow-hidden rounded-3xl bg-cyan-800', className)}>
        <video controls preload="metadata" className="h-full w-full object-cover" aria-label={media.alt}>
          <source src={media.src} />
        </video>
      </div>
    );
  }

  return (
    <figure
      className={cn(
        'group relative overflow-hidden rounded-3xl bg-orange-100 ring-1 ring-navy/5 transition-transform duration-500 hover:!rotate-0 hover:scale-[1.02]',
        tilt === 'left' && '-rotate-1',
        tilt === 'right' && 'rotate-1',
        className,
      )}
    >
      <Image
        src={media.src}
        alt={media.alt}
        fill
        sizes="(max-width: 768px) 50vw, 33vw"
        className="object-cover transition-transform duration-700 group-hover:scale-110"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-cyan-800/45 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      {media.caption ? (
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-cyan-800/90 to-transparent px-4 pb-4 pt-14 text-xs font-medium text-white">
          {media.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Stage photos as an energetic collage: one lead frame plus a supporting grid. */
function StageCollage({stage}: {stage: ProjectStage}) {
  const [lead, ...rest] = stage.media;
  if (!lead) return null;

  return (
    <div className="grid gap-3">
      <MediaTile media={lead} className="min-h-64 md:min-h-80" tilt="left" />
      {rest.length > 0 ? (
        <div className={cn('grid gap-3', rest.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {rest.map((media, index) => (
            <MediaTile
              key={media.id}
              media={media}
              className="min-h-32 md:min-h-40"
              tilt={index % 2 === 0 ? 'right' : 'left'}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ActivationEvidence({activation}: {activation: Activation}) {
  const t = useTranslations('ProjectDetail');

  const metrics = [
    activation.participants != null && {
      icon: Users,
      value: String(activation.participants),
      label: t('participants'),
    },
    activation.distanceKm != null && {
      icon: MapPin,
      value: `${activation.distanceKm} km`,
      label: t('route'),
    },
    activation.pmAverage != null && {
      icon: BarChart3,
      value: `${activation.pmAverage} µg/m³`,
      label: t('averagePm'),
    },
    activation.sensors?.length && {
      icon: Radio,
      value: activation.sensors.join(' · '),
      label: t('toolsUsed'),
    },
  ].filter(Boolean) as Array<{
    icon: typeof Users;
    value: string;
    label: string;
  }>;

  return (
    <motion.div
      {...reveal}
      id={activation.id}
      className="mt-10 overflow-hidden rounded-[2rem] bg-cyan text-white shadow-xl"
    >
      <div className="grid md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="relative p-7 md:p-10">
          <div className="absolute -left-16 -top-16 h-48 w-48 rounded-full bg-orange/25 blur-3xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-orange px-4 py-1.5 text-[10px] font-bold uppercase tracking-eyebrow text-white">
              <Sparkles size={13} aria-hidden />
              {t('activationEvidence')}
            </span>
            <h4 className="display mt-5 text-3xl md:text-4xl">{activation.name}</h4>
            <p className="mt-2 text-sm text-white/85">{activation.location}</p>

            <div className="mt-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
              {metrics.map((metric) => (
                <div key={metric.label}>
                  <metric.icon size={18} className="text-white" aria-hidden />
                  <p className="mt-2 text-xl font-medium leading-tight">{metric.value}</p>
                  <p className="mt-1 text-xs text-white/75">{metric.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-9 flex flex-wrap gap-3">
              {activation.portalRunId ? (
                <Link
                  href={`/data?run=${activation.portalRunId}`}
                  className="inline-flex min-h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-cyan-700 transition-colors hover:bg-cyan-50"
                >
                  {t('openData')}
                  <ArrowUpRight size={16} className="ml-2" aria-hidden />
                </Link>
              ) : null}
              {activation.registrationOpen ? (
                <Button href="/register" className="min-h-11">
                  {t('joinRun')}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
        <div className="relative min-h-56 md:min-h-full">
          <Image src={activation.image} alt="" fill className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-cyan via-cyan/25 to-transparent" />
        </div>
      </div>
    </motion.div>
  );
}

function StageChapter({
  stage,
  activation,
  index,
}: {
  stage: ProjectStage;
  activation?: Activation;
  index: number;
}) {
  const t = useTranslations('ProjectDetail');
  const flipped = index % 2 === 1;

  return (
    <section
      id={stage.id}
      className={cn(
        'relative scroll-mt-24 overflow-hidden px-6 py-20 md:px-12 md:py-28 lg:px-20',
        flipped ? 'bg-orange-50' : 'bg-white',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute -top-8 select-none text-[10rem] font-bold leading-none md:text-[16rem]',
          flipped ? 'right-4 text-orange/10' : 'left-4 text-cyan/[0.12]',
        )}
      >
        {String(stage.order).padStart(2, '0')}
      </span>

      <motion.div {...reveal} className="relative mx-auto max-w-6xl">
        <div
          className={cn(
            'grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16',
            flipped && 'lg:[&>*:first-child]:order-2',
          )}
        >
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-cyan px-4 py-1.5 text-[10px] font-bold uppercase tracking-eyebrow text-white">
                {t('stageNumber', {number: String(stage.order).padStart(2, '0')})}
              </span>
              <span
                className={cn(
                  'rounded-full px-4 py-1.5 text-[10px] font-bold uppercase tracking-eyebrow',
                  stage.status === 'live'
                    ? 'bg-orange text-white'
                    : stage.status === 'done'
                      ? 'bg-cyan/15 text-cyan-600'
                      : 'border border-navy/20 text-navy/50',
                )}
              >
                {stage.status === 'live' ? (
                  <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                ) : null}
                {t(`stageStatus.${stage.status}`)}
              </span>
            </div>

            <p className="mt-6 text-sm font-bold uppercase tracking-eyebrow text-orange-800">
              {stage.dateLabel}
            </p>
            <h3 className="display mt-3 text-4xl text-navy md:text-6xl">{stage.title}</h3>
            <p className="mt-5 text-xl font-medium leading-relaxed text-navy/80">{stage.summary}</p>
            <p className="mt-4 text-base leading-8 text-navy/60">{stage.body}</p>

            {stage.finding ? (
              <div className="mt-8 inline-block rounded-3xl bg-gradient-to-br from-orange to-orange-600 px-7 py-6 text-white shadow-lg">
                <p className="text-4xl font-medium md:text-5xl">{stage.finding.value}</p>
                <p className="mt-1 text-sm font-medium text-orange-50">{stage.finding.label}</p>
                {stage.finding.note ? (
                  <p className="mt-2 text-xs text-orange-50/70">{stage.finding.note}</p>
                ) : null}
              </div>
            ) : null}
          </div>

          <StageCollage stage={stage} />
        </div>

        {activation ? <ActivationEvidence activation={activation} /> : null}

        {stage.quote ? (
          <blockquote className="relative mt-12 max-w-3xl rounded-3xl bg-cyan/10 p-8 md:p-10">
            <span aria-hidden className="absolute left-6 top-2 text-7xl font-bold leading-none text-cyan/35">
              “
            </span>
            <p className="relative text-xl font-medium leading-relaxed text-navy md:text-2xl">
              {stage.quote.text}
            </p>
            <footer className="mt-5 text-sm text-navy/55">
              <span className="font-bold text-navy">{stage.quote.name}</span> · {stage.quote.role}
            </footer>
          </blockquote>
        ) : null}
      </motion.div>
    </section>
  );
}

export function ProjectEvidencePage({
  project,
  activations,
  hubs,
}: {
  project: Project;
  activations: Activation[];
  hubs: Hub[];
}) {
  const t = useTranslations('ProjectDetail');
  const locale = useLocale();
  const coordinating = project.hubIds
    .map((id) => hubs.find((hub) => hub.id === id))
    .filter((hub): hub is Hub => Boolean(hub));
  const upcomingStages = project.stages.filter((stage) => stage.status === 'upcoming').slice(0, 3);
  const projectActivations = activations.filter((item) => item.projectSlug === project.slug);
  const portalRunId = projectActivations.find((item) => item.portalRunId)?.portalRunId;

  return (
    <main className="overflow-x-hidden">
      <section className="relative min-h-[92vh] overflow-hidden bg-cyan">
        <Image src={project.heroImage} alt="" fill priority className="object-cover" />
        <div className="absolute inset-0 bg-cyan/45" />
        <div className="absolute inset-0 bg-gradient-to-tr from-cyan-800/85 via-cyan-700/50 to-orange/30" />
        <div className="absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-orange/30 blur-3xl" />
        <div className="absolute -right-20 top-10 h-72 w-72 rounded-full bg-white/20 blur-3xl" />

        <div className="relative mx-auto flex min-h-[92vh] max-w-6xl flex-col justify-end px-6 pb-12 pt-32 md:px-12 md:pb-16 lg:px-20">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-white/10 px-4 py-1.5 text-[10px] font-bold uppercase tracking-eyebrow text-white backdrop-blur">
              {project.location}
            </span>
            <span
              className={cn(
                'rounded-full px-4 py-1.5 text-[10px] font-bold uppercase tracking-eyebrow',
                project.status === 'live'
                  ? 'bg-orange text-white'
                  : project.status === 'upcoming'
                    ? 'bg-cyan text-white'
                    : 'bg-white text-navy',
              )}
            >
              {project.status === 'live' ? (
                <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              ) : null}
              {t(`projectStatus.${project.status}`)}
            </span>
          </div>

          <h1 className="display mt-7 max-w-4xl text-6xl text-white md:text-8xl">{project.title}</h1>
          <p className="mt-3 max-w-3xl text-2xl font-medium text-orange md:text-3xl">
            {project.subtitle}
          </p>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/90 md:text-lg">
            {project.summary}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-white/75">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={16} className="text-orange" aria-hidden />
              {formatProjectDate(project.startDate, locale)}
              {project.endDate ? ` — ${formatProjectDate(project.endDate, locale)}` : null}
            </span>
            {coordinating.length > 0 ? (
              <span className="inline-flex items-center gap-2">
                <Users size={16} className="text-orange" aria-hidden />
                {coordinating.map((hub) => hub.name).join(' · ')}
              </span>
            ) : null}
          </div>

          <div className="mt-9 flex flex-wrap gap-3">
            <Button href="#journey" className="min-h-14 px-8 text-base font-bold">
              {t('seeEvidence')}
              <ArrowDown size={16} className="ml-2" aria-hidden />
            </Button>
            {project.status !== 'completed' ? (
              <Button href="/register" variant="ghost-light" className="min-h-14 px-8 text-base font-bold">
                {t('joinNextRun')}
              </Button>
            ) : null}
          </div>

          <div className="mt-12 border-t border-white/15 pt-6">
            <p className="sr-only">{t('projectJourney')}</p>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {project.stages.map((stage) => (
                <Link
                  key={stage.id}
                  href={`#${stage.id}`}
                  className={cn(
                    'group shrink-0 rounded-2xl border px-4 py-3 transition-colors',
                    stage.status === 'live'
                      ? 'border-orange bg-orange/20'
                      : stage.status === 'done'
                        ? 'border-white/25 bg-white/5 hover:border-orange'
                        : 'border-dashed border-white/25 hover:border-cyan',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full',
                        stage.status === 'upcoming' ? 'bg-white/40' : 'bg-orange',
                      )}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-wide text-white/75">
                      {stage.dateLabel}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-nowrap text-sm font-medium text-white transition-colors group-hover:text-orange">
                    {stage.title}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-gradient-to-r from-orange via-orange-600 to-orange px-6 py-10 text-white md:px-12 lg:px-20">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
          {project.stats.map((stat, index) => (
            <motion.div key={stat.label} {...revealStagger(index)}>
              <p className="display text-4xl md:text-5xl">{stat.value}</p>
              <p className="mt-2 text-xs font-medium uppercase tracking-eyebrow text-orange-50/85">
                {stat.label}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      <Section tone="light">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div>
            <Eyebrow tone="orange">{t('theProject')}</Eyebrow>
            <h2 className="display mt-4 text-4xl text-navy md:text-6xl">{t('whyThisProject')}</h2>
            <div className="mt-6 space-y-4 text-lg leading-8 text-navy/70">
              {project.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap gap-2">
              {project.hashtags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-cyan px-4 py-2 text-xs font-bold text-white"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>
          <div className="relative">
            <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-orange/20" aria-hidden />
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] bg-orange-100 shadow-xl">
              <Image src={project.introImage} alt="" fill className="object-cover" />
            </div>
            <div className="absolute -bottom-6 -left-6 hidden aspect-square w-40 overflow-hidden rounded-3xl border-4 border-white shadow-lg md:block">
              <Image src={project.gallery[1]?.src ?? project.heroImage} alt="" fill className="object-cover" />
            </div>
          </div>
        </div>
      </Section>

      <Section tone="cream">
        <Eyebrow tone="orange-dark">{t('backedBy')}</Eyebrow>
        <h2 className="display mt-4 text-3xl text-navy md:text-4xl">{t('partners')}</h2>
        <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
          {project.sponsors.map((sponsor, index) => (
            <motion.div
              key={sponsor.name}
              {...revealStagger(index)}
              className="flex min-h-36 flex-col justify-between rounded-3xl bg-white p-6 shadow-sm ring-1 ring-navy/5 transition-transform duration-300 hover:-translate-y-1"
            >
              <div className="relative h-12 w-full">
                <Image
                  src={sponsor.logo ?? '/logos/cityzens_logo.png'}
                  alt={sponsor.name}
                  fill
                  unoptimized
                  className="object-contain object-left"
                />
              </div>
              <p className="mt-4 text-xs font-bold uppercase tracking-eyebrow text-orange-800">
                {sponsor.role}
              </p>
            </motion.div>
          ))}
        </div>
      </Section>

      <section
        id="journey"
        className="relative scroll-mt-20 overflow-hidden bg-cyan px-6 py-20 text-white md:px-12 md:py-28 lg:px-20"
      >
        <div className="absolute -right-32 top-0 h-96 w-96 rounded-full bg-orange/20 blur-3xl" />
        <div className="relative mx-auto max-w-6xl">
          <Eyebrow tone="white">{t('theJourney')}</Eyebrow>
          <div className="mt-4 grid gap-8 md:grid-cols-2 md:items-end">
            <h2 className="display text-4xl text-white md:text-6xl">{t('journeyTitle')}</h2>
            <p className="text-base leading-relaxed text-white/85">{t('journeyBody')}</p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {project.stages.map((stage, index) => (
              <motion.div key={stage.id} {...revealStagger(index)}>
                <Link
                  href={`#${stage.id}`}
                  className={cn(
                    'group flex h-full flex-col rounded-3xl border p-6 transition-colors',
                    stage.status === 'live'
                      ? 'border-orange bg-orange/20'
                      : 'border-white/25 bg-white/15 hover:border-orange',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold',
                        stage.status === 'done'
                          ? 'bg-orange text-white'
                          : stage.status === 'live'
                            ? 'bg-white text-orange-800'
                            : 'border border-white/40 text-white/80',
                      )}
                    >
                      {stage.status === 'done' ? (
                        <Check size={16} strokeWidth={3} aria-hidden />
                      ) : (
                        String(stage.order).padStart(2, '0')
                      )}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-eyebrow text-white/70">
                      {t(`stageStatus.${stage.status}`)}
                    </span>
                  </div>
                  <p className="mt-5 text-xs font-medium text-orange-50">{stage.dateLabel}</p>
                  <p className="mt-1 text-xl font-medium text-white transition-colors group-hover:text-orange">
                    {stage.title}
                  </p>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-white/85">{stage.summary}</p>
                  <ArrowDown
                    size={16}
                    className="mt-5 text-white/60 transition-transform group-hover:translate-y-1 group-hover:text-orange"
                    aria-hidden
                  />
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {project.stages.map((stage, index) => (
        <StageChapter
          key={stage.id}
          stage={stage}
          activation={projectActivations.find((item) => item.id === stage.activationId)}
          index={index}
        />
      ))}

      <section className="relative overflow-hidden bg-cyan px-6 py-20 text-white md:px-12 md:py-24 lg:px-20">
        <div className="absolute -left-16 -top-16 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-[1.3fr_1fr]">
          <div>
            <Eyebrow className="text-white/70">{t('dataEyebrow')}</Eyebrow>
            <h2 className="display mt-4 text-4xl md:text-6xl">{t('dataTitle')}</h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/85 md:text-lg">
              {t('dataBody')}
            </p>
          </div>
          <div className="flex md:justify-end">
            <Link
              href={portalRunId ? `/data?run=${portalRunId}` : '/data'}
              className="inline-flex min-h-14 items-center rounded-full bg-white px-9 text-base font-bold text-cyan-700 transition-colors hover:bg-cyan-50"
            >
              <BarChart3 size={18} className="mr-2" aria-hidden />
              {t('openPortal')}
              <ArrowUpRight size={18} className="ml-2" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {upcomingStages.length > 0 ? (
        <Section tone="cyan-soft">
          <Eyebrow tone="cyan-dark">{t('upNext')}</Eyebrow>
          <div className="mt-4 grid gap-8 md:grid-cols-[0.8fr_1.2fr]">
            <h2 className="display text-3xl text-navy md:text-5xl">{t('whatComing')}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {upcomingStages.map((stage, index) => (
                <motion.div key={stage.id} {...revealStagger(index)}>
                  <Link
                    href={`#${stage.id}`}
                    className="flex h-full flex-col rounded-3xl border border-dashed border-cyan/40 bg-white p-5 transition-colors hover:border-orange"
                  >
                    <p className="text-xs font-bold uppercase tracking-eyebrow text-orange-800">
                      {stage.dateLabel}
                    </p>
                    <p className="mt-3 flex-1 text-lg font-medium text-navy">{stage.title}</p>
                    <ArrowRight size={16} className="mt-5 text-cyan" aria-hidden />
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </Section>
      ) : null}

      <Section tone="light">
        <Eyebrow tone="orange">{t('gallery')}</Eyebrow>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
          <h2 className="display text-4xl text-navy md:text-6xl">{t('fromStreets')}</h2>
          <p className="text-sm text-navy/50">{t('galleryBody')}</p>
        </div>
        <div className="mt-10 grid auto-rows-[150px] grid-cols-2 gap-3 md:auto-rows-[200px] md:grid-cols-4">
          {project.gallery.map((media, index) => (
            <MediaTile
              key={media.id}
              media={media}
              className={cn(
                index % 6 === 0 && 'col-span-2 row-span-2',
                index % 6 === 4 && 'col-span-2',
              )}
            />
          ))}
        </div>
      </Section>

      {project.downloads.length > 0 ? (
        <Section tone="cream">
          <Eyebrow tone="orange-dark">{t('resources')}</Eyebrow>
          <h2 className="display mt-4 text-3xl text-navy md:text-4xl">{t('downloads')}</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {project.downloads.map((download, index) => {
              const content = (
                <>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange/15 text-orange-800">
                    <Download size={20} aria-hidden />
                  </span>
                  <p className="mt-6 text-lg font-bold text-navy">{download.label}</p>
                  <p className="mt-2 text-sm text-navy/50">{download.detail}</p>
                </>
              );
              return (
                <motion.div key={download.label} {...revealStagger(index)}>
                  {download.href ? (
                    <a
                      href={download.href}
                      className="block h-full rounded-3xl bg-white p-6 shadow-sm ring-1 ring-navy/5 transition-transform hover:-translate-y-1"
                    >
                      {content}
                    </a>
                  ) : (
                    <div className="h-full rounded-3xl bg-white/70 p-6 ring-1 ring-navy/5">{content}</div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </Section>
      ) : null}

      <section className="relative overflow-hidden px-6 py-28 text-center md:px-12">
        <Image src={project.heroImage} alt="" fill className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-orange/95 to-orange-600/95" />
        <div className="relative mx-auto max-w-2xl">
          <Sparkles size={30} className="mx-auto text-white" aria-hidden />
          <h2 className="display mt-5 text-4xl text-white md:text-6xl">{t('moveWithUs')}</h2>
          <p className="mt-4 text-base text-orange-50 md:text-lg">{t('moveBody')}</p>
          <Button
            href="/register"
            variant="ghost-dark"
            className="mt-9 min-h-14 border-transparent bg-cyan px-10 text-base font-bold text-white hover:bg-cyan-600"
          >
            {t('joinMovement')}
          </Button>
        </div>
      </section>
    </main>
  );
}
