import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';
import { CentreStage } from '@/components/ui/CentreStage';
import type { StagePhoto } from '@/components/ui/CentreStage';

/* Photos from Cityzens runs in Lagos and Nairobi, shown on the "centre stage":
   one in focus, the rest fanned out behind it. The run-leaders, start-line and
   pack-run photos are kept for "Join in three steps" so nothing repeats. */
const L = 3 / 2; // the camera photos
const PHOTOS = [
  { photo: 'lagos-one-breath-banner', alt: 'altOneBreath', title: 'tOneBreath', place: 'placeLagos', ratio: L },
  { photo: 'nairobi-street-walk', alt: 'altNairobiWalk', title: 'tNairobiWalk', place: 'placeNairobi', ratio: L },
  { photo: 'lagos-flag-run', alt: 'altFlagRun', title: 'tFlagRun', place: 'placeLagos', ratio: L },
  { photo: 'nairobi-banner', alt: 'altNairobiBanner', title: 'tNairobiBanner', place: 'placeNairobi', ratio: L },
  { photo: 'lagos-road-sprint', alt: 'altRoadSprint', title: 'tRoadSprint', place: 'placeLagos', ratio: L },
  { photo: 'stay-air-aware-sign', alt: 'altStayAwareSign', title: 'tStayAware', place: 'placeLagosCityzens', ratio: 2 / 3 },
  { photo: 'nairobi-warm-up', alt: 'altNairobiWarmUp', title: 'tNairobiWarmUp', place: 'placeNairobi', ratio: L },
  { photo: 'lagos-run4breath-placard', alt: 'altRun4Breath', title: 'tRun4Breath', place: 'placeLagos', ratio: L },
  { photo: 'community-day-group', alt: 'altCommunity', title: 'tCommunity', place: 'placeCommunity', ratio: 4 / 3 },
  { photo: 'lagos-cleaner-air-vest', alt: 'altCleanerAirVest', title: 'tCleanerAirVest', place: 'placeLagos', ratio: L },
  { photo: 'lagos-mural-bridge', alt: 'altMuralBridge', title: 'tMuralBridge', place: 'placeLagos', ratio: L },
] as const;

export function LivedExperience() {
  const t = useTranslations('Lived');
  const photos: StagePhoto[] = PHOTOS.map((p) => ({
    id: p.photo,
    src: `/lived/${p.photo}.jpg`,
    alt: t(p.alt),
    title: t(p.title),
    meta: t(p.place),
    ratio: p.ratio,
  }));

  return (
    <section id="lived-experience" className="relative overflow-hidden bg-orange py-16 text-[#140A04] md:py-24">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 md:flex-row md:items-end md:justify-between md:gap-12 md:px-8 lg:px-20">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-eyebrow md:text-sm">{t('eyebrow')}</p>
          <h2 className={cn(anton.className, 'mt-2 text-[52px] uppercase leading-[0.92] md:text-7xl lg:text-[84px]')}>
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
      <div className="mx-auto mt-12 max-w-[1440px] px-4 md:mt-16 md:px-8 lg:px-20">
        <CentreStage
          photos={photos}
          labels={{ prev: t('prevPhoto'), next: t('nextPhoto'), show: t('showPhoto') }}
        />
      </div>
    </section>
  );
}
