'use client';

import type {ReactNode} from 'react';
import {Check, ChevronDown} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {GuideIllustration} from '@/data/guides';
import {cn} from '@/lib/utils';

/**
 * Drawn versions of the join screens, in the site's own style, for the join
 * guide. They stand in for screenshots while no run is open to capture, and
 * stay readable on a phone where a full-page screenshot would not.
 */

function Pin({n, className}: {n: number; className?: string}) {
  return (
    <span
      aria-hidden
      className={cn(
        'absolute z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-orange text-[11px] font-bold text-white shadow-[0_2px_6px_rgba(1,19,67,0.35)]',
        className,
      )}
    >
      {n}
    </span>
  );
}

function Frame({children, className}: {children: ReactNode; className?: string}) {
  return (
    <div
      aria-hidden
      className={cn(
        'rounded-2xl border border-navy/10 bg-white p-4 shadow-[0_18px_40px_-30px_rgba(1,19,67,0.8)] sm:p-5',
        className,
      )}
    >
      {children}
    </div>
  );
}

const ring = 'ring-[3px] ring-orange ring-offset-2';

function Runs() {
  const t = useTranslations('Guides.illus');
  const cards = [
    {bg: 'from-cyan to-cyan-700', hub: 'Lagos', name: t('runA'), when: t('whenA')},
    {bg: 'from-orange to-orange-800', hub: 'Lagos', name: t('runB'), when: t('whenA')},
    {bg: 'from-navy to-navy-600', hub: 'Abuja', name: t('runC'), when: t('whenC')},
  ];
  return (
    <Frame className="bg-[#f5f7fb]">
      <div className="flex items-baseline justify-between">
        <b className="text-lg text-navy">{t('upcoming')}</b>
        <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-navy/50">{t('runsCount', {count: 3})}</span>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {cards.map((card, index) => (
          <div key={card.name} className="relative">
            {index === 0 ? <Pin n={1} className="-left-2.5 -top-2.5" /> : null}
            <div className={cn('h-full overflow-hidden rounded-xl border border-navy/10 bg-white', index === 0 && ring)}>
              <div className={cn('h-14 bg-gradient-to-br sm:h-20', card.bg)} />
              <div className="flex flex-col gap-0.5 p-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-orange">{card.hub}</span>
                <b className="text-[13px] leading-snug text-navy">{card.name}</b>
                <span className="text-xs text-navy/55">{card.when}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function Account() {
  const t = useTranslations('Guides.illus');
  return (
    <Frame>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="relative flex flex-col gap-2.5 pl-8">
          <Pin n={1} className="left-0 top-0" />
          <b className="text-base text-navy">{t('joinUs')}</b>
          <span className="flex h-10 items-center justify-center rounded-full border border-navy/15 text-sm font-semibold text-navy">
            {t('google')}
          </span>
          <span className="text-center text-[11px] text-navy/45">{t('or')}</span>
          <span className="h-9 rounded-lg border border-navy/15" />
          <span className="h-9 rounded-lg border border-navy/15" />
          <span className="flex h-10 items-center justify-center rounded-full bg-orange text-sm font-semibold text-white">
            {t('createAccount')}
          </span>
        </div>
        <div className="relative flex flex-col gap-2.5 pl-8">
          <Pin n={2} className="left-0 top-0" />
          <b className="text-base text-navy">{t('chooseHub')}</b>
          {[t('hubA'), t('hubB'), t('hubC')].map((hub, index) => (
            <span
              key={hub}
              className={cn(
                'rounded-xl border px-3.5 py-2.5 text-sm text-navy',
                index === 0 ? 'border-2 border-orange font-semibold' : 'border-navy/12',
              )}
            >
              {hub}
            </span>
          ))}
        </div>
      </div>
    </Frame>
  );
}

function Join() {
  const t = useTranslations('Guides.illus');
  return (
    <Frame>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-orange">{t('runHub')}</span>
          <h4 className="mt-1 text-lg font-semibold text-navy sm:text-xl">{t('runA')}</h4>
          <p className="mt-1 text-[13px] text-navy/60">{t('runMeta')}</p>
        </div>
        <span className="relative self-start">
          <Pin n={1} className="-left-3 -top-3" />
          <span className={cn('inline-flex h-10 items-center rounded-full bg-orange px-5 text-sm font-semibold text-white', ring)}>
            {t('joinRun')}
          </span>
        </span>
      </div>
      <div className="relative mt-4 h-28 overflow-hidden rounded-xl bg-gradient-to-br from-[#dfe8f1] to-[#eef3f8] sm:h-36">
        <svg viewBox="0 0 700 150" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <path d="M60 110 C 180 40, 300 130, 400 70 S 580 40, 640 100" fill="none" stroke="#F3722E" strokeWidth="5" strokeLinecap="round" />
        </svg>
        <span className="absolute bottom-2 left-3 text-[11px] text-navy/50">{t('route')}</span>
      </div>
    </Frame>
  );
}

function Form() {
  const t = useTranslations('Guides.illus');
  const field = 'flex h-10 items-center justify-between rounded-lg border border-navy/15 px-3 text-sm text-navy';
  return (
    <Frame>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="relative flex flex-col gap-1.5 pl-4 text-xs font-semibold text-navy/65">
          <Pin n={1} className="-left-2 top-0" />
          {t('shirt')}
          <span className={field}>
            M <ChevronDown size={14} />
          </span>
        </label>
        <label className="relative flex flex-col gap-1.5 pl-4 text-xs font-semibold text-navy/65">
          <Pin n={2} className="-left-2 top-0" />
          {t('whatsapp')}
          <span className={field}>+234 803 …</span>
        </label>
        <div className="relative flex gap-2.5 rounded-xl bg-[#f5f7fb] py-3 pl-6 pr-3 text-[13px] leading-snug text-navy sm:col-span-2">
          <Pin n={3} className="-left-2 top-2.5" />
          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-orange text-white">
            <Check size={12} />
          </span>
          {t('consent')}
        </div>
        <div className="relative flex gap-2.5 pl-4 sm:col-span-2">
          <Pin n={4} className="-left-2 top-2" />
          <span className="inline-flex h-10 items-center rounded-full bg-orange px-5 text-sm font-semibold text-white">{t('confirm')}</span>
          <span className="inline-flex h-10 items-center rounded-full border border-navy/15 px-4 text-sm font-semibold text-navy">
            {t('cancel')}
          </span>
        </div>
      </div>
    </Frame>
  );
}

function WhatsApp() {
  const t = useTranslations('Guides.illus');
  return (
    <Frame>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F5EC] px-2.5 py-1 text-xs font-semibold text-[#1E7A45]">
            <Check size={12} /> {t('youreIn')}
          </span>
          <p className="mt-2 text-sm text-navy">{t('runA')} · {t('whenA')}</p>
        </div>
        <span className="relative self-start sm:self-auto">
          <Pin n={1} className="-left-3 -top-3" />
          <span className={cn('inline-flex h-10 items-center rounded-full bg-[#25D366] px-5 text-sm font-semibold text-white', ring)}>
            {t('joinWhatsapp')}
          </span>
        </span>
      </div>
    </Frame>
  );
}

export function GuideIllustrationView({kind}: {kind: GuideIllustration}) {
  switch (kind) {
    case 'runs':
      return <Runs />;
    case 'account':
      return <Account />;
    case 'join':
      return <Join />;
    case 'form':
      return <Form />;
    case 'whatsapp':
      return <WhatsApp />;
  }
}
