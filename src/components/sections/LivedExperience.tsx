'use client';

import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';
import { PhotoMosaic } from '@/components/ui/PhotoMosaic';

/* Every photo is a frame from the Clean Air Lagos walk. The quote is the
   wording on a real placard carried that day. */
const PHOTOS = [
  { file: 'street-walk', alt: 'altStreet', title: 'tStreet' },
  { file: 'run-leader-sensor', alt: 'altSensor', title: 'tSensor' },
  { file: 'talking-to-traders', alt: 'altTraders', title: 'tTraders' },
  { file: 'warm-up', alt: 'altWarmUp', title: 'tWarmUp' },
  { file: 'dancing', alt: 'altDancing', title: 'tDancing' },
  { file: 'placard-dirty-dey-kill', alt: 'altPlacard', title: 'tPlacard' },
  { file: 'water-break', alt: 'altWater', title: 'tWater' },
  { file: 'stay-air-aware', alt: 'altStayAware', title: 'tStayAware' },
  { file: 'in-her-words', alt: 'altVoice', title: 'tVoice' },
  { file: 'placards-corner', alt: 'altCorner', title: 'tCorner' },
  { file: 'kit-handout', alt: 'altKit', title: 'tKit' },
  { file: 'group-walking', alt: 'altGroup', title: 'tGroup' },
] as const;

export function LivedExperience() {
  const t = useTranslations('Lived');

  return (
    <section id="lived-experience" className="bg-orange py-16 text-[#140A04] md:py-20">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 md:flex-row md:items-end md:justify-between md:gap-12 md:px-8 lg:px-12">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-eyebrow md:text-sm">{t('eyebrow')}</p>
          <h2 className={cn(anton.className, 'mt-2 text-[52px] uppercase leading-[0.9] md:text-7xl lg:text-[88px]')}>
            {t('titleOne')}
            <br />
            <span className="text-white">{t('titleTwo')}</span>
          </h2>
        </div>
        <div className="flex max-w-sm flex-col gap-4 md:pb-2">
          <p className="text-base font-medium leading-relaxed md:text-lg">{t('body')}</p>
          <Link
            href="/runs"
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-full bg-[#140A04] px-6 text-base font-extrabold text-white transition-colors hover:bg-navy"
          >
            {t('cta')}
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-7xl px-4 md:mt-14 md:px-8 lg:px-12">
        <PhotoMosaic
          badge={t('badge')}
          photos={PHOTOS.map((p) => ({
            id: p.file,
            src: `/lived/${p.file}.jpg`,
            alt: t(p.alt),
            title: t(p.title),
            meta: t('capWalk'),
          }))}
          extras={[
            { kind: 'quote', text: t('quoteGutter'), meta: t('capPlacard') },
            { kind: 'more', title: t('moreTitle'), cta: t('moreCta'), href: '/runs' },
          ]}
        />
      </div>
    </section>
  );
}
