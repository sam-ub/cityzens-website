'use client';

import dynamic from 'next/dynamic';
import {useTranslations} from 'next-intl';
import {ArrowRight} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {Eyebrow, Stat} from '@/components/ui';
import type {Hub} from '@/data/types';

const HubMap = dynamic(
  () => import('@/components/globe/HubMap').then((module) => module.HubMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[72vh] min-h-[520px] animate-pulse bg-cyan-100" />
    ),
  },
);

export function MapSection({
  hubs,
  stats,
}: {
  hubs: Hub[];
  stats: {live: number; countries: number; continents: number; goal: number};
}) {
  const t = useTranslations('Globe');

  return (
    <section
      id="hubs"
      className="border-t border-cyan/20 bg-cyan-50 pt-20 md:pt-28"
    >
      <div className="mx-auto mb-10 flex max-w-[1440px] items-center justify-between gap-6 px-4 md:px-8 lg:px-20">
        <Eyebrow tone="cyan-dark">{t('sectionEyebrow')}</Eyebrow>
        <Link
          href="/hubs"
          className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-full border border-cyan px-7 py-3 text-sm font-bold text-cyan-700 transition-colors hover:border-orange hover:text-orange"
        >
          {t('seeAllHubs')}
          <ArrowRight size={16} className="ml-2" aria-hidden />
        </Link>
      </div>

      <HubMap hubs={hubs} />

      <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
        <div className="mt-10 grid grid-cols-2 gap-y-8 border-t border-cyan/20 pt-8 md:grid-cols-4">
          <Stat value={String(stats.live)} label={t('hubsLive')} tone="orange" />
          <Stat value={String(stats.countries)} label={t('countries')} tone="cyan" />
          <Stat value={String(stats.continents)} label={t('continents')} tone="orange" />
          <Stat value={String(stats.goal)} label={t('hubGoal')} tone="cyan" />
        </div>
      </div>

      {/* Skyline strip from the original Cityzens site */}
      <div
        aria-hidden
        className="mt-16 h-[110px] bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x md:mt-20 md:h-[150px]"
      />
    </section>
  );
}
