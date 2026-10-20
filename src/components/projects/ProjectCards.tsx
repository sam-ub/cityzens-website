'use client';

import Image from 'next/image';
import {ArrowRight, CalendarDays, MapPin} from 'lucide-react';
import {motion} from 'framer-motion';
import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {Eyebrow, Section} from '@/components/ui';
import {revealStagger} from '@/lib/motion';
import {cn} from '@/lib/utils';
import type {Activation, Hub, Project} from '@/data/types';

function formatDate(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${iso}T12:00:00`));
}

const statusStyles = {
  live: 'bg-orange text-white',
  upcoming: 'bg-cyan text-white',
  completed: 'bg-white text-navy',
} as const;

export function ProjectCard({
  project,
  hubs,
  index = 0,
}: {
  project: Project;
  hubs: Hub[];
  index?: number;
}) {
  const t = useTranslations('Projects');
  const coordinating = project.hubIds
    .map((id) => hubs.find((hub) => hub.id === id))
    .filter((hub): hub is Hub => Boolean(hub));
  const reached = project.stages.filter((stage) => stage.status !== 'upcoming').length;
  const progress = Math.round((reached / project.stages.length) * 100);

  return (
    <motion.article
      {...revealStagger(index)}
      className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-navy/5 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl"
    >
      <Link href={`/projects/${project.slug}`} className="relative block aspect-[4/3] overflow-hidden bg-orange-100">
        <Image
          src={project.heroImage}
          alt=""
          fill
          className="object-cover transition-transform duration-700 group-hover:scale-110"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-cyan-800/70 via-cyan-800/10 to-transparent" />
        <span
          className={cn(
            'absolute left-4 top-4 rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-eyebrow shadow-sm',
            statusStyles[project.status],
          )}
        >
          {project.status === 'live' ? (
            <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          ) : null}
          {t(`status.${project.status}`)}
        </span>
        <p className="absolute inset-x-4 bottom-3 text-[11px] font-bold uppercase tracking-eyebrow text-white/90">
          {project.location}
        </p>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <Link href={`/projects/${project.slug}`}>
          <h3 className="display text-2xl leading-tight text-navy transition-colors group-hover:text-orange-800">
            {project.title}
          </h3>
        </Link>
        <p className="mt-1.5 text-sm font-bold text-orange-800">{project.subtitle}</p>
        <p className="mt-3 flex-1 text-sm leading-relaxed text-navy/65">
          <span className="line-clamp-3">{project.summary}</span>
        </p>

        {coordinating.length > 0 ? (
          <p className="mt-4 text-xs text-navy/45">
            {coordinating.map((hub) => hub.name).join(' · ')}
          </p>
        ) : null}

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-navy/45">
            <span>{t('journey')}</span>
            <span>{t('stageCount', {current: reached, total: project.stages.length})}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-navy/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange to-cyan"
              style={{width: `${progress}%`}}
            />
          </div>
        </div>

        <Link
          href={`/projects/${project.slug}`}
          className="mt-5 inline-flex items-center text-sm font-bold text-orange-800 transition-colors hover:text-orange"
        >
          {t('viewProject')}
          <ArrowRight size={16} className="ml-2" aria-hidden />
        </Link>
      </div>
    </motion.article>
  );
}

export function ProjectsSection({
  projects,
  hubs,
}: {
  projects: Project[];
  hubs: Hub[];
}) {
  const t = useTranslations('Projects');

  return (
    <Section id="projects" tone="light">
      <div className="flex items-end justify-between gap-6">
        <div>
          <Eyebrow tone="orange">{t('happening')}</Eyebrow>
          <h2 className="display mt-4 max-w-xl text-4xl text-navy md:text-5xl">
            {t('happeningTitle')}
          </h2>
        </div>
        <Link
          href="/projects"
          className="hidden min-h-12 items-center justify-center whitespace-nowrap rounded-full border border-navy/30 px-7 py-3 text-sm font-bold text-navy transition-colors hover:border-orange hover:text-orange sm:inline-flex"
        >
          {t('allProjects')}
          <ArrowRight size={16} className="ml-2" aria-hidden />
        </Link>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {projects.map((project, index) => (
          <ProjectCard key={project.id} project={project} hubs={hubs} index={index} />
        ))}
      </div>

      <Link
        href="/projects"
        className="mt-8 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-navy/30 px-7 py-3 text-sm font-bold text-navy sm:hidden"
      >
        {t('allProjects')}
        <ArrowRight size={16} className="ml-2" aria-hidden />
      </Link>
    </Section>
  );
}

export function ActivationsSection({
  activations,
  projects,
}: {
  activations: Activation[];
  projects: Project[];
}) {
  const t = useTranslations('Projects');
  const locale = useLocale();

  return (
    <Section tone="cyan">
      <div className="max-w-2xl">
        <Eyebrow tone="white">{t('activations')}</Eyebrow>
        <h2 className="display mt-4 text-3xl text-white md:text-5xl">{t('activationsTitle')}</h2>
        <p className="mt-4 text-base leading-relaxed text-white/85">{t('activationsBody')}</p>
      </div>

      <div className="mt-10 grid gap-4">
        {activations.map((activation, index) => {
          const project = projects.find((item) => item.slug === activation.projectSlug);
          return (
            <motion.article
              key={activation.id}
              {...revealStagger(index)}
              className="group grid overflow-hidden rounded-3xl bg-white/15 ring-1 ring-white/25 transition-colors hover:bg-white/25 md:grid-cols-[200px_1fr_auto] md:items-center"
            >
              <Link
                href={`/projects/${activation.projectSlug}`}
                className="relative block aspect-[16/9] overflow-hidden md:h-full md:min-h-40"
              >
                <Image
                  src={activation.image}
                  alt=""
                  fill
                  className="object-cover transition-transform duration-700 group-hover:scale-110"
                />
                {activation.registrationOpen ? (
                  <span className="absolute left-3 top-3 rounded-full bg-orange px-3 py-1 text-[10px] font-bold uppercase tracking-eyebrow text-white">
                    {t('joinActivation')}
                  </span>
                ) : null}
              </Link>
              <div className="p-5 md:p-7">
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-bold text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays size={14} aria-hidden />
                    {formatDate(activation.date, locale)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-white/85">
                    <MapPin size={14} aria-hidden />
                    {activation.location}
                  </span>
                </div>
                <Link href={`/projects/${activation.projectSlug}`}>
                  <h3 className="mt-3 text-2xl font-medium text-white transition-colors group-hover:text-orange-50">
                    {activation.name}
                  </h3>
                </Link>
                <p className="mt-2 text-sm leading-relaxed text-white/85">{activation.summary}</p>
                {project ? (
                  <p className="mt-3 text-xs text-white/70">
                    {t('partOf')} <span className="font-bold text-white">{project.title}</span>
                  </p>
                ) : null}
              </div>
              <div className="px-5 pb-5 md:p-7 md:pl-0">
                <Link
                  href={
                    activation.registrationOpen
                      ? '/register'
                      : `/projects/${activation.projectSlug}#${activation.id}`
                  }
                  className="inline-flex min-h-12 w-full items-center justify-center whitespace-nowrap rounded-full bg-orange px-6 text-sm font-bold text-white transition-colors hover:bg-orange-600 md:w-auto"
                >
                  {activation.registrationOpen ? t('joinActivation') : t('viewEvidence')}
                  <ArrowRight size={15} className="ml-2" aria-hidden />
                </Link>
              </div>
            </motion.article>
          );
        })}
      </div>
    </Section>
  );
}
