'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { anton, sectionTitle } from '@/lib/fonts';
import type { ImpactFigure } from '@/lib/public-impact';

const IMPACT_REPORT_URL =
  'https://urbanbetter.science/wp-content/uploads/2026/09/UrbanBetter_Annual_Report_2025-2026.-Digital.pdf';

/** Impact numbers on the primary cyan. Navy/ink text keeps it readable on cyan. */
export function ImpactNumbers({ stats }: { stats: ImpactFigure[] }) {
  const t = useTranslations('Landing');

  return (
    <section id="impact" className="scroll-mt-20 bg-cyan pt-20 text-[#04121C] md:pt-24">
      <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <h2 className={cn(sectionTitle, 'text-navy')}>
            {t('impactTitleOne')}
            <br />
            <span className="text-white">{t('impactTitleTwo')}</span>
          </h2>
          <a
            href={IMPACT_REPORT_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-full bg-navy px-6 text-base font-extrabold text-white transition-colors hover:bg-navy-700 md:self-auto"
          >
            {t('impactReport')}
            <ArrowRight size={16} aria-hidden />
          </a>
        </div>
        <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map((s) => (
            <div key={s.id} className="flex flex-col-reverse gap-1.5 border-t-[3px] border-navy pt-4">
              <dt className="text-sm font-semibold leading-snug md:text-[15px]">{t(`impactStat.${s.id}`)}</dt>
              <dd className={cn(anton.className, 'text-5xl leading-none text-navy md:text-[56px]')}>{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {/* Skyline strip from the original Cityzens site */}
      <div
        aria-hidden
        className="mt-16 h-[110px] bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x md:mt-20 md:h-[150px]"
      />
    </section>
  );
}
