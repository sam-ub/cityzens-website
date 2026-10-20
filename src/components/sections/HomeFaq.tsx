'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {Minus, Plus} from 'lucide-react';
import {cn} from '@/lib/utils';
import {sectionTitle} from '@/lib/fonts';

/* "Before you lace up": the questions people ask before their first run.
   Sits after the sponsors, just above the footer. Questions open in place
   (more than one can be open). "Ask a question" opens the Ask Cityzens chat. */

const KEYS = ['runner', 'free', 'who', 'bring', 'data', 'startHub'] as const;

export const OPEN_HELP_EVENT = 'cityzens:open-help';

export function HomeFaq() {
  const t = useTranslations('HomeFaq');
  const [open, setOpen] = useState<Record<string, boolean>>({runner: true});

  return (
    <section id="faq" className="scroll-mt-20 bg-white px-4 py-20 md:px-8 md:py-28 lg:px-20">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-20">
        <div className="flex flex-col gap-4 lg:sticky lg:top-28">
          <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('eyebrow')}</p>
          <h2 className={cn(sectionTitle, 'text-navy')}>
            {t('titleOne')}
            <br />
            <span className="text-cyan">{t('titleTwo')}</span>
          </h2>
          <p className="text-base leading-relaxed text-ink-body md:text-[17px]">{t('body')}</p>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_HELP_EVENT))}
            className="mt-2 inline-flex min-h-[52px] items-center self-start rounded-full bg-navy px-6 text-[15px] font-extrabold text-white transition-colors hover:bg-cyan hover:text-[#04121C]"
          >
            {t('ask')}
          </button>
        </div>

        <div className="border-t-2 border-navy">
          {KEYS.map((k) => {
            const isOpen = Boolean(open[k]);
            const panelId = `faq-${k}`;
            return (
              <div key={k} className="border-b border-[#D6E3EC]">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpen((o) => ({...o, [k]: !o[k]}))}
                    className="flex w-full items-center justify-between gap-5 py-5 text-left text-lg font-extrabold text-navy md:py-[22px] md:text-xl"
                  >
                    {t(`items.${k}.q`)}
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-200',
                        isOpen ? 'bg-orange text-[#1A0A02]' : 'bg-cyan-50 text-navy',
                      )}
                      aria-hidden
                    >
                      {isOpen ? <Minus size={20} strokeWidth={2.5} /> : <Plus size={20} strokeWidth={2.5} />}
                    </span>
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  className={cn(
                    'grid transition-[grid-template-rows] duration-300 ease-out',
                    isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                  )}
                >
                  <div className={cn('overflow-hidden transition-[visibility] duration-300', isOpen ? 'visible' : 'invisible')}>
                    <p className="-mt-1.5 mb-6 max-w-[720px] pr-14 text-base leading-relaxed text-ink-body md:text-[17px]">
                      {t(`items.${k}.a`)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
