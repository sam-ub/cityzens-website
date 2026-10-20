import {useTranslations} from 'next-intl';
import {ArrowUpRight} from 'lucide-react';
import {cn} from '@/lib/utils';
import {sectionTitle} from '@/lib/fonts';
import {ACADEMY_URL, URBANBETTER_URL} from '@/lib/urbanbetter';

/* "Part of UrbanBetter": the main UrbanBetter site and the Academy. Sits after
   the FAQ, just above the footer, and stays lighter than Join in three steps so
   signing up remains the main action. Both links open in a new tab. */

// Main site on deep blue, Academy on orange; each card sets its own text colours.
const CARDS = [
  {
    key: 'main',
    href: URBANBETTER_URL,
    domain: 'urbanbetter.science',
    card: 'bg-navy text-white',
    muted: 'text-white/75',
  },
  {
    key: 'academy',
    href: ACADEMY_URL,
    domain: 'academy.urbanbetter.science',
    card: 'bg-orange text-[#1A0A02]',
    muted: 'text-[#1A0A02]/75',
  },
] as const;

export function UrbanBetterFamily() {
  const t = useTranslations('UrbanBetterFamily');

  return (
    <section id="urbanbetter" className="scroll-mt-20 bg-cyan-50 px-4 py-20 md:px-8 md:py-24 lg:px-20">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[420px_minmax(0,1fr)] lg:items-center lg:gap-20">
        <div className="flex flex-col gap-4">
          <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('eyebrow')}</p>
          <h2 className={cn(sectionTitle, 'text-navy')}>
            {t('titleOne')}
            <br />
            <span className="text-cyan">{t('titleTwo')}</span>
          </h2>
          <p className="text-base leading-relaxed text-ink-body md:text-[17px]">{t('body')}</p>
        </div>

        <ul className="grid gap-5 md:grid-cols-2 md:gap-6">
          {CARDS.map((card) => (
            <li key={card.key}>
              <a
                href={card.href}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  'group flex h-full flex-col gap-3 rounded-[26px] p-6 transition-shadow hover:shadow-lg md:p-7',
                  card.card,
                )}
              >
                <p className={cn('font-mono text-xs', card.muted)}>{card.domain}</p>
                <h3 className="text-2xl font-extrabold leading-tight tracking-[-0.02em] md:text-[28px]">
                  {t(`cards.${card.key}.name`)}
                </h3>
                <p className={cn('flex-1 text-base leading-relaxed', card.muted)}>{t(`cards.${card.key}.body`)}</p>
                <span className="mt-2 inline-flex items-center gap-1.5 text-[15px] font-extrabold group-hover:underline">
                  {t(`cards.${card.key}.cta`)}
                  <ArrowUpRight size={18} strokeWidth={2.5} aria-hidden />
                  <span className="sr-only">{t('newTab')}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
