'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { sectionTitle } from '@/lib/fonts';
import { RunCard } from '@/components/runs/RunCard';
import type { PublicRun } from '@/lib/public-runs';
import type { Project } from '@/data/types';

/* Homepage versions of Runs and Projects, matching the approved mockup.
   The shared ProjectCard / ActivationsSection used on other pages are untouched. */

function SectionHead({
  eyebrow,
  title,
  titleWidth,
  link,
}: {
  eyebrow: string;
  title: string;
  titleWidth: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{eyebrow}</p>
        <h2 className={cn(sectionTitle, 'mt-2 text-navy', titleWidth)}>
          {title}
        </h2>
      </div>
      {link ? (
        <Link
          href={link.href}
          className="inline-flex min-h-11 items-center gap-2 self-start text-base font-extrabold text-cyan-600 transition-colors hover:text-navy md:self-auto"
        >
          {link.label}
          <ArrowRight size={16} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

/* ─────────────────────────  Runs  ───────────────────────── */

/* Real runs from the backend (`getPublicRuns`), already ordered upcoming-first
   then most-recent past. The page passes the first few; "See all runs" opens /runs. */
export function RunsSection({ runs }: { runs: PublicRun[] }) {
  const t = useTranslations('Projects');

  return (
    <section className="bg-white py-20 md:py-28">
      <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
        <SectionHead
          eyebrow={t('activations')}
          title={t('activationsTitle')}
          titleWidth="max-w-[14ch]"
          link={{ href: '/runs', label: t('allRuns') }}
        />

        {runs.length ? (
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {runs.map((run) => (
              <RunCard key={run.id} run={run} />
            ))}
          </div>
        ) : (
          <p className="mt-10 rounded-2xl bg-[#F4F7FB] p-8 text-center text-sm text-ink-body">{t('noRuns')}</p>
        )}
      </div>
    </section>
  );
}

/* ─────────────────────────  Projects  ───────────────────────── */

const STATUS_STYLES = {
  live: 'bg-[#E6F6EC] text-[#136B3A]',
  upcoming: 'bg-orange-50 text-orange-800',
  completed: 'bg-cyan-50 text-cyan-700',
} as const;

export function HomeProjectsSection({ projects }: { projects: Project[] }) {
  const t = useTranslations('Projects');

  return (
    <section id="projects" className="scroll-mt-20 bg-cyan-50 py-20 md:py-28">
      <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
        <SectionHead
          eyebrow={t('happening')}
          title={t('happeningTitle')}
          titleWidth="max-w-[19ch]"
          link={{ href: '/projects', label: t('allProjects') }}
        />

        {projects.length ? (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {projects.map((p) => {
            const reached = p.stages.filter((s) => s.status !== 'upcoming').length;
            const pct = Math.round((reached / p.stages.length) * 100);
            return (
              <Link
                key={p.id}
                href={`/projects/${p.slug}`}
                className="group flex min-h-[300px] flex-col overflow-hidden rounded-2xl bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
              >
                <span className="relative block h-[160px] overflow-hidden bg-navy/5">
                  <Image
                    src={p.heroImage}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <span
                    className={cn(
                      'absolute left-3 top-3 rounded-full px-3 py-1 font-mono text-[11px] font-bold',
                      STATUS_STYLES[p.status],
                    )}
                  >
                    {t(`status.${p.status}`)}
                  </span>
                </span>
                <span className="flex flex-1 flex-col gap-3.5 p-6">
                  <p className="font-mono text-xs text-ink-body">{p.location}</p>
                  <h3 className="text-[22px] font-extrabold leading-tight text-navy transition-colors group-hover:text-cyan-600">
                    {p.title}
                  </h3>
                  <p className="flex-1 text-sm leading-relaxed text-ink-body">
                    <span className="line-clamp-3">{p.summary}</span>
                  </p>
                  <span className="flex flex-col gap-1.5">
                    <span className="h-1.5 overflow-hidden rounded-full bg-[#E3EEF3]">
                      <span className="block h-full rounded-full bg-cyan" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="font-mono text-[11px] text-ink-body">
                      {t('stageCount', { current: reached, total: p.stages.length })}
                    </span>
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
        ) : (
          <p className="mt-10 rounded-2xl bg-white p-8 text-center text-sm text-ink-body">{t('noProjects')}</p>
        )}
      </div>
    </section>
  );
}
