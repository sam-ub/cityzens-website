'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';
import { useReducedMotion } from '@/lib/motion';
import type { CycleStage } from '@/data/types';

const RING = { size: 600, r: 210, labelR: 262 };
const C = RING.size / 2;
const CIRC = 2 * Math.PI * RING.r;
const AUTO_MS = 4500;

function point(i: number, total: number, r: number) {
  const a = (i / total) * Math.PI * 2 - Math.PI / 2;
  return { x: C + Math.cos(a) * r, y: C + Math.sin(a) * r, cos: Math.cos(a) };
}

/** The Precision Advocacy Cycle: seven stages on a ring, with the active stage's detail beside it. */
export function HowWeWork({ stages }: { stages: CycleStage[] }) {
  const t = useTranslations('Cycle');
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const total = stages.length;

  useEffect(() => {
    if (!auto || reduced || total < 2) return;
    const id = setTimeout(() => setActive((i) => (i + 1) % total), AUTO_MS);
    return () => clearTimeout(id);
  }, [active, auto, reduced, total]);

  const go = (i: number) => {
    setAuto(false);
    setActive((i + total) % total);
  };

  const stage = stages[active];
  const num = String(stage.index).padStart(2, '0');

  return (
    <section id="about" className="scroll-mt-20 bg-white py-20 text-navy md:py-28">
      <div className="mx-auto max-w-7xl px-4 md:px-8 lg:px-12">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-12">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">
              {t('eyebrow')}
            </p>
            <h2 className={cn(anton.className, 'mt-2 text-5xl uppercase leading-[0.92] md:text-6xl lg:text-[76px]')}>
              {t('titleOne')}
              <br />
              <span className="text-cyan">{t('titleTwo')}</span>
            </h2>
          </div>
          <p className="max-w-md text-base leading-relaxed text-ink-body md:pb-1 md:text-lg">{t('description')}</p>
        </div>

        <div className="mt-12 grid grid-cols-1 items-center gap-12 lg:mt-16 lg:grid-cols-2 lg:gap-16">
          {/* Ring */}
          <div className="mx-auto w-full max-w-[600px]">
            <div className="relative aspect-square w-full">
              <svg viewBox={`0 0 ${RING.size} ${RING.size}`} className="absolute inset-0 h-full w-full" aria-hidden>
                <circle cx={C} cy={C} r={RING.r} fill="none" stroke="#CFEBFA" strokeWidth={10} />
                <circle
                  cx={C}
                  cy={C}
                  r={RING.r}
                  fill="none"
                  stroke="#F3722E"
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeDasharray={CIRC}
                  strokeDashoffset={CIRC * (1 - (active + 1) / total)}
                  transform={`rotate(-90 ${C} ${C})`}
                  style={{ transition: reduced ? undefined : 'stroke-dashoffset 600ms cubic-bezier(0.16,1,0.3,1)' }}
                />
                <circle cx={C} cy={C} r={150} fill="#E9F7FD" />
              </svg>

              <div className="absolute inset-[25%] flex flex-col items-center justify-center text-center" aria-live="polite">
                <span className="font-mono text-[10px] font-bold tracking-eyebrow text-cyan-600 md:text-xs">{t('stage')}</span>
                <span className={cn(anton.className, 'text-6xl leading-none md:text-8xl')}>{num}</span>
                <span className="mt-1 font-mono text-[10px] text-ink-body md:text-xs">
                  {t('of', { total })} · {stage.summary}
                </span>
              </div>

              {stages.map((s, i) => {
                const p = point(i, total, RING.r);
                const l = point(i, total, RING.labelR);
                const on = i === active;
                const done = i < active;
                const tx = l.cos > 0.3 ? '0%' : l.cos < -0.3 ? '-100%' : '-50%';
                return (
                  <div key={s.id}>
                    <button
                      type="button"
                      onClick={() => go(i)}
                      aria-label={t('goTo', { index: s.index, name: s.name })}
                      aria-current={on ? 'step' : undefined}
                      className={cn(
                        anton.className,
                        'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] text-base transition-all duration-300 hover:scale-110 md:text-xl',
                        on
                          ? 'h-11 w-11 border-orange bg-orange text-[#1A0A02] md:h-[58px] md:w-[58px]'
                          : done
                            ? 'h-9 w-9 border-cyan bg-cyan text-[#04121C] md:h-[46px] md:w-[46px]'
                            : 'h-9 w-9 border-cyan bg-white text-navy md:h-[46px] md:w-[46px]',
                      )}
                      style={{ left: `${(p.x / RING.size) * 100}%`, top: `${(p.y / RING.size) * 100}%` }}
                    >
                      {s.index}
                    </button>
                    <span
                      aria-hidden
                      className={cn(
                        'absolute hidden whitespace-nowrap text-sm sm:block md:text-[15px]',
                        on ? 'font-extrabold text-navy' : 'font-semibold text-ink-body',
                      )}
                      style={{
                        left: `${(l.x / RING.size) * 100}%`,
                        top: `${(l.y / RING.size) * 100}%`,
                        transform: `translate(${tx}, -50%)`,
                      }}
                    >
                      {s.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active stage */}
          <div className="flex flex-col gap-5">
            <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-cyan-50">
              {stages.map((s, i) => (
                <Image
                  key={s.id}
                  src={s.image}
                  alt={i === active ? s.name : ''}
                  fill
                  sizes="(min-width: 1024px) 600px, 100vw"
                  className={cn(
                    'object-cover transition-opacity duration-500',
                    i === active ? 'opacity-100' : 'opacity-0',
                  )}
                />
              ))}
              <span className="absolute left-4 top-4 rounded-full bg-orange px-3 py-1.5 font-mono text-xs font-bold text-[#1A0A02]">
                {t('stage')} {num} / {String(total).padStart(2, '0')}
              </span>
            </div>
            <div className="min-h-[9.5rem]">
              <h3 className={cn(anton.className, 'text-4xl uppercase leading-none md:text-5xl')}>{stage.name}</h3>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-body md:text-lg">{stage.detail}</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => go(active - 1)}
                aria-label={t('previous')}
                className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-navy text-navy transition-colors hover:bg-navy hover:text-white"
              >
                <ArrowLeft size={18} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(active + 1)}
                aria-label={t('next')}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-navy text-white transition-colors hover:bg-navy-700"
              >
                <ArrowRight size={18} aria-hidden />
              </button>
              <div className="ml-3 flex gap-1.5" aria-hidden>
                {stages.map((s, i) => (
                  <span
                    key={s.id}
                    className={cn(
                      'h-1.5 rounded-full transition-all duration-300',
                      i === active ? 'w-7 bg-orange' : 'w-3 bg-cyan-100',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
