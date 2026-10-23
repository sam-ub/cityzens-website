'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import type {CSSProperties} from 'react';
import Image from 'next/image';
import {ArrowLeft, ArrowRight} from 'lucide-react';
import {cn} from '@/lib/utils';

/* "Centre stage": one photo large and in focus, the rest fanned out behind it
   on both sides. Every few seconds the row glides on to the next photo. Click a
   photo or use the arrows (or the keyboard arrows) to move; it holds still while
   the pointer or focus is on it. Photos are never cropped: a photo whose shape
   doesn't match the frame sits on a blurred copy of itself. */

export type StagePhoto = {
  id: string;
  src: string;
  alt: string;
  title: string;
  meta: string;
  /** Width ÷ height. Anything well away from the 3:2 frame, or of unknown shape, is shown whole on a blurred backdrop. */
  ratio?: number;
  /** False for photos on hosts next/image isn't set up for (e.g. Spotteron); they load as they are. */
  optimize?: boolean;
};

const FRAME = 3 / 2;
const ADVANCE_MS = 3400;
const OFFSETS = [0, 0.63, 1.03, 1.33, 1.55];
const SCALES = [1, 0.84, 0.7, 0.58, 0.5];

export function CentreStage({photos, labels}: {photos: StagePhoto[]; labels: {prev: string; next: string; show: string}}) {
  const n = photos.length;
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const held = useRef(false);

  useEffect(() => {
    if (!auto || n < 2) return;
    const timer = setInterval(() => {
      if (!held.current && !document.hidden) setActive((a) => (a + 1) % n);
    }, ADVANCE_MS);
    return () => clearInterval(timer);
  }, [auto, n]);

  const go = useCallback(
    (i: number) => {
      setActive(((i % n) + n) % n);
      setAuto(false);
    },
    [n],
  );

  if (!n) return null;
  const current = photos[active];
  // The card is 600px wide on large screens and 78% of the screen below that; everything else is sized from it.
  const W = 'var(--cs-w)';

  return (
    <div
      onMouseEnter={() => (held.current = true)}
      onMouseLeave={() => (held.current = false)}
      onFocusCapture={() => (held.current = true)}
      onBlurCapture={() => (held.current = false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(active - 1);
        if (e.key === 'ArrowRight') go(active + 1);
      }}
      className="flex flex-col items-center"
    >
      {/* the stage */}
      <div
        className="relative w-full [perspective:1600px]"
        style={{['--cs-w' as string]: 'min(600px, 78vw)', height: `calc(${W} / ${FRAME} + 20px)`} as CSSProperties}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 h-[150%] w-[min(900px,100%)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.38),rgba(255,255,255,0))]"
        />
        {photos.map((photo, i) => {
          let d = i - active;
          if (d > n / 2) d -= n;
          if (d < -n / 2) d += n;
          const k = Math.min(Math.abs(d), OFFSETS.length - 1);
          const sign = d < 0 ? -1 : 1;
          const off = k > 3;
          const odd = photo.ratio == null || Math.abs(photo.ratio - FRAME) > 0.15;
          const raw = photo.optimize === false;
          return (
            <button
              key={photo.id}
              type="button"
              tabIndex={off ? -1 : 0}
              aria-hidden={off || undefined}
              aria-label={`${labels.show}: ${photo.title}`}
              aria-current={d === 0 || undefined}
              onClick={() => go(i)}
              className="absolute left-1/2 top-0 overflow-hidden rounded-[22px] border-[6px] border-white bg-[#140A04] shadow-[0_30px_60px_rgba(20,10,4,0.45)] transition-[transform,opacity,filter] duration-700 ease-[cubic-bezier(.16,1,.3,1)]"
              style={{
                width: W,
                height: `calc(${W} / ${FRAME})`,
                marginLeft: `calc(${W} / -2)`,
                transform: `translateX(calc(${W} * ${sign * OFFSETS[k]})) scale(${SCALES[k]}) rotateY(${d === 0 ? 0 : -sign * 38}deg)`,
                opacity: off ? 0 : 1,
                zIndex: 10 - k,
                filter: d === 0 ? 'none' : `brightness(${1 - k * 0.14}) saturate(0.9)`,
              }}
            >
              {odd ? (
                <>
                  <Image src={photo.src} alt="" fill sizes="600px" quality={40} unoptimized={raw} className="scale-110 object-cover blur-2xl" aria-hidden />
                  <Image src={photo.src} alt={photo.alt} fill sizes="600px" quality={85} unoptimized={raw} className="object-contain" />
                </>
              ) : (
                <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 768px) 600px, 80vw" quality={85} unoptimized={raw} className="object-cover" />
              )}
            </button>
          );
        })}
      </div>

      {/* caption and arrows */}
      <div className="mt-8 flex w-full max-w-[720px] items-center justify-between gap-4 md:mt-10 md:gap-7">
        <button
          type="button"
          onClick={() => go(active - 1)}
          aria-label={labels.prev}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#140A04] text-[#140A04] transition-transform hover:scale-105 md:h-14 md:w-14"
        >
          <ArrowLeft size={20} aria-hidden />
        </button>
        <div className="flex min-w-0 flex-col items-center gap-1 text-center" aria-live="polite">
          <p key={current.id} className="cz-cs-cap line-clamp-2 text-xl font-extrabold leading-tight tracking-[-0.01em] md:text-[30px]">
            {current.title}
          </p>
          <p className="font-mono text-xs font-bold md:text-[13px]">{current.meta}</p>
        </div>
        <button
          type="button"
          onClick={() => go(active + 1)}
          aria-label={labels.next}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#140A04] text-white transition-transform hover:scale-105 md:h-14 md:w-14"
        >
          <ArrowRight size={20} aria-hidden />
        </button>
      </div>

      {/* position */}
      <div className="mt-6 flex max-w-full flex-wrap justify-center gap-2" aria-hidden>
        {photos.map((photo, i) => (
          <span
            key={photo.id}
            className={cn('h-1.5 rounded-full transition-all duration-500', i === active ? 'w-8 bg-[#140A04]' : 'w-3 bg-[#140A04]/30')}
          />
        ))}
      </div>

      <style>{`
        @keyframes cz-cs-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        .cz-cs-cap { animation: cz-cs-up .6s cubic-bezier(.16,1,.3,1) both; }
      `}</style>
    </div>
  );
}
