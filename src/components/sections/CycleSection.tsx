'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {useTranslations} from 'next-intl';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { reveal } from '@/lib/motion';
import { Eyebrow } from '@/components/ui';
import type { CycleStage } from '@/data/types';

const RADIUS = 150;
const CENTER = { x: 340, y: 250 };
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Position each stage evenly around the ring, starting at the top. */
function stagePosition(index: number, total: number) {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return {
    x: CENTER.x + Math.cos(angle) * RADIUS,
    y: CENTER.y + Math.sin(angle) * RADIUS,
    angle,
  };
}

type TextAnchor = 'start' | 'middle' | 'end';

/** Label sits outside the ring, anchored away from the centre. */
function labelPosition(index: number, total: number) {
  const { angle } = stagePosition(index, total);
  const lr = RADIUS + 38;
  const x = CENTER.x + Math.cos(angle) * lr;
  const y = CENTER.y + Math.sin(angle) * lr;
  const cos = Math.cos(angle);
  const anchor: TextAnchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
  return { x, y, anchor };
}

export function CycleSection({ stages }: { stages: CycleStage[] }) {
  const t = useTranslations('Cycle');
  const [active, setActive] = useState(0);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Whichever stage image is crossing the middle band of the viewport drives
  // the ring. No pinning, so the scroll length is just the images' own height.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const i = itemRefs.current.indexOf(entry.target as HTMLDivElement);
          if (i !== -1) setActive(i);
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );

    for (const el of itemRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [stages.length]);

  const current = stages[active];
  const progress = (active + 1) / stages.length;

  return (
    <section className="bg-navy">
      <div className="mx-auto max-w-6xl px-6 pb-24 pt-24 md:px-12 md:pb-32 lg:px-20">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 md:gap-16 lg:gap-20">
          <div id="precision-advocacy-stages" className="order-2 md:order-1">
            {stages.map((stage, i) => (
              <div
                key={stage.id}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                className="flex min-h-screen snap-center flex-col justify-center py-16 md:py-0"
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-navy-800">
                  <Image
                    src={stage.image}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 50vw, 100vw"
                    priority={i === 0}
                    className={cn(
                      'object-cover transition-opacity duration-500',
                      i === active ? 'opacity-100' : 'opacity-45',
                    )}
                  />
                </div>
                <div className="mt-5 flex items-baseline gap-4">
                  <span
                    className={cn(
                      'text-sm tabular-nums transition-colors duration-300',
                      i === active ? 'text-orange' : 'text-cyan/70',
                    )}
                  >
                    {String(stage.index).padStart(2, '0')}
                  </span>
                  <div>
                    <p className="text-lg font-medium text-white">{stage.name}</p>
                    <p className="mt-3 text-base leading-relaxed text-ink-soft">
                      {stage.detail}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="order-1 md:order-2 md:sticky md:top-0 md:flex md:h-screen md:items-center md:self-start">
            <motion.div {...reveal} className="w-full">
              <div className="mb-6">
                <Eyebrow tone="orange">{t('eyebrow')}</Eyebrow>
                <h2 className="display mt-3 text-3xl text-white md:text-4xl">
                  {t('title')}
                </h2>
                
              </div>

              <svg
                viewBox="0 0 680 500"
                className="w-full"
                role="img"
                aria-label={t('ariaLabel', {
                  current: current.index,
                  total: stages.length,
                  name: current.name
                })}
              >
              <circle
                cx={CENTER.x}
                cy={CENTER.y}
                r={RADIUS}
                fill="none"
                stroke="#25A9E0"
                strokeWidth={0.5}
                opacity={0.4}
              />
              <circle
                cx={CENTER.x}
                cy={CENTER.y}
                r={RADIUS}
                fill="none"
                stroke="#F3722E"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
                transform={`rotate(-90 ${CENTER.x} ${CENTER.y})`}
                style={{
                  transition: 'stroke-dashoffset 500ms cubic-bezier(0.16,1,0.3,1)',
                }}
              />

              <text
                x={CENTER.x}
                y={CENTER.y - 18}
                textAnchor="middle"
                className="fill-cyan text-[11px]"
                style={{ letterSpacing: '2px' }}
              >
                {t('stage')}
              </text>
              <text
                x={CENTER.x}
                y={CENTER.y + 16}
                textAnchor="middle"
                className="fill-white text-[28px] font-medium"
              >
                {String(current.index).padStart(2, '0')}
              </text>
              <text
                x={CENTER.x}
                y={CENTER.y + 38}
                textAnchor="middle"
                className="fill-[#9FB3CE] text-xs"
              >
                {t('of', {total: stages.length})}
              </text>

              {stages.map((stage, i) => {
                const pos = stagePosition(i, stages.length);
                const lbl = labelPosition(i, stages.length);
                const isActive = i === active;
                return (
                  <g
                    key={stage.id}
                    opacity={isActive ? 1 : 0.4}
                    style={{ transition: 'opacity 400ms' }}
                    className="cursor-pointer"
                    onClick={() =>
                      itemRefs.current[i]?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      })
                    }
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isActive ? 21 : 19}
                      fill={isActive ? '#F3722E' : '#0A2350'}
                      stroke={isActive ? 'none' : '#25A9E0'}
                      strokeWidth={0.5}
                      style={{ transition: 'r 300ms, fill 300ms' }}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 5}
                      textAnchor="middle"
                      className={cn(
                        'text-[13px] font-medium',
                        isActive ? 'fill-white' : 'fill-cyan',
                      )}
                    >
                      {stage.index}
                    </text>
                    <text
                      x={lbl.x}
                      y={lbl.y}
                      textAnchor={lbl.anchor}
                      className="fill-white text-sm font-medium"
                    >
                      {stage.name}
                    </text>
                  </g>
                );
              })}
              </svg>

              <a
                href="#precision-advocacy-stages"
                className="mx-auto mt-5 block w-fit text-center text-base font-bold text-orange transition-colors hover:text-white md:text-lg"
              >
                {t('learnMore')}
              </a>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
