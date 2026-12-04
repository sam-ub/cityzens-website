import {getTranslations} from 'next-intl/server';
import {ArrowRight} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {anton} from '@/lib/fonts';

/* Homepage link to the Detty December explorer (Lagos heat and air quality). */
export async function DettyDecemberStrip() {
  const t = await getTranslations('DettyDecember.home');
  return (
    <section aria-labelledby="dd-strip-title" className="bg-navy px-4 py-10 text-white md:px-8 md:py-14 lg:px-20">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-orange">{t('eyebrow')}</p>
          <h2 id="dd-strip-title" className={cn(anton.className, 'mt-2 text-[44px] leading-none tracking-wide md:text-[64px]')}>
            DETTY DECEMBER
          </h2>
          <p className="mt-3 text-[16px] leading-relaxed text-white/80 md:text-[18px]">{t('body')}</p>
        </div>
        <div
          aria-hidden
          className="hidden h-28 w-72 shrink-0 rounded-2xl bg-cover bg-center ring-1 ring-white/15 lg:block"
          style={{backgroundImage: 'url(/detty-december/lst-2025.webp)', backgroundColor: '#0A2350', backgroundSize: '180% auto', backgroundPosition: '35% 50%'}}
        />
        <Link
          href="/detty-december"
          className="inline-flex min-h-14 shrink-0 items-center gap-2 self-start rounded-full bg-orange px-7 text-base font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600 md:text-[17px] lg:self-center"
        >
          {t('cta')}
          <ArrowRight size={17} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
