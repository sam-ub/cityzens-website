'use client';

import {useEffect, useRef, useState} from 'react';
import Image from 'next/image';
import {ArrowRight} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {anton} from '@/lib/fonts';

/* A still grid of photos with one large lead tile. When there are more photos
   than tiles, one tile at a time fades to a photo that isn't on show; the small
   tiles take turns and the lead changes least often. It holds still while the
   pointer or keyboard focus is inside. The change is a plain cross-fade, so it
   also runs for visitors who prefer reduced motion. */

export type MosaicPhoto = {
  id: string;
  src: string;
  alt: string;
  title?: string;
  meta?: string;
  /** False for hosts next/image is not configured for; those render as a plain <img>. */
  optimize?: boolean;
};

export type MosaicExtra =
  | {kind: 'quote'; text: string; meta: string}
  | {kind: 'more'; title: string; cta: string; href: string};

const SWAP_MS = 2600;
const FADE = 'cz-mo-fade 1.1s ease both';
const TILE = 'group relative overflow-hidden rounded-2xl bg-[#140A04] shadow-[0_14px_30px_rgba(20,10,4,0.25)]';

function Picture({photo, sizes, className, style}: {photo: MosaicPhoto; sizes: string; className?: string; style?: React.CSSProperties}) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  const cls = cn('object-cover transition-transform duration-700 group-hover:scale-105', className);
  if (photo.optimize === false) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo.src}
        alt={photo.alt}
        loading="lazy"
        onError={() => setBroken(true)}
        className={cn('absolute inset-0 h-full w-full', cls)}
        style={style}
      />
    );
  }
  return <Image src={photo.src} alt={photo.alt} fill sizes={sizes} className={cls} style={style} />;
}

/** One photo tile. `previous` stays underneath while the new photo fades in over it. */
export function MosaicTile({
  photo,
  previous,
  lead,
  badge,
  sizes,
  className,
}: {
  photo: MosaicPhoto;
  previous?: MosaicPhoto;
  lead?: boolean;
  badge?: string;
  sizes: string;
  className?: string;
}) {
  const swapped = previous && previous.id !== photo.id;
  return (
    <figure className={cn(TILE, 'm-0', className)}>
      {swapped ? <Picture key={`under-${previous.id}`} photo={{...previous, alt: ''}} sizes={sizes} /> : null}
      <Picture key={photo.id} photo={photo} sizes={sizes} style={swapped ? {animation: FADE} : undefined} />
      {badge ? (
        <span className="absolute left-4 top-4 rounded-full bg-orange px-3 py-1.5 text-[13px] font-extrabold text-[#1A0A02]">
          {badge}
        </span>
      ) : null}
      {photo.title || photo.meta ? (
        <figcaption
          key={`cap-${photo.id}`}
          className={cn(
            'absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t from-black/80 to-transparent text-white',
            lead ? 'px-5 pb-5 pt-20' : 'px-4 pb-3.5 pt-11',
          )}
          style={swapped ? {animation: 'cz-mo-cap .7s ease both'} : undefined}
        >
          {photo.title ? (
            <span className={cn('font-extrabold', lead ? 'line-clamp-3 text-xl leading-tight md:text-[26px]' : 'line-clamp-2 text-sm leading-snug md:text-base')}>
              {photo.title}
            </span>
          ) : null}
          {photo.meta ? (
            <span className={cn('font-mono font-bold', lead ? 'text-xs text-[#7DD3F5]' : 'text-[11px] text-white/80')}>
              {photo.meta}
            </span>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

function ExtraTile({extra, className}: {extra: MosaicExtra; className?: string}) {
  if (extra.kind === 'quote') {
    return (
      <blockquote
        className={cn(
          'm-0 flex flex-col justify-between gap-6 rounded-2xl bg-cyan p-5 text-[#04121C] shadow-[0_14px_30px_rgba(20,10,4,0.25)]',
          className,
        )}
      >
        <span className={cn(anton.className, 'text-[28px] uppercase leading-[1.04] xl:text-[34px]')}>“{extra.text}”</span>
        <span className="text-[13px] font-bold">{extra.meta}</span>
      </blockquote>
    );
  }
  return (
    <Link
      href={extra.href}
      className={cn(
        'flex flex-col justify-between gap-6 rounded-2xl bg-[#140A04] p-5 text-white shadow-[0_14px_30px_rgba(20,10,4,0.25)] transition-colors hover:bg-navy',
        className,
      )}
    >
      <span className="text-xl font-extrabold leading-tight xl:text-2xl">{extra.title}</span>
      <span className="inline-flex items-center gap-2 text-base font-extrabold text-orange">
        {extra.cta}
        <ArrowRight size={16} aria-hidden />
      </span>
    </Link>
  );
}

/** How many photo tiles the mosaic shows for a given supply of photos and extra tiles. */
export function mosaicSlots(photoCount: number, extraCount = 0): number {
  const small = photoCount - 1 + extraCount >= 6 ? 6 : 4;
  return Math.min(photoCount, 1 + small - extraCount);
}

export function PhotoMosaic({
  photos,
  extras = [],
  badge,
}: {
  photos: MosaicPhoto[];
  extras?: MosaicExtra[];
  badge?: string;
}) {
  const held = useRef(false);
  const slots = mosaicSlots(photos.length, extras.length);
  const wide = slots - 1 + extras.length >= 6;

  // cur[i] / prev[i] are indexes into `photos` for slot i (slot 0 is the lead tile).
  const [state, setState] = useState(() => {
    const first = Array.from({length: slots}, (_, i) => i);
    return {cur: first, prev: first, step: 0, next: slots};
  });

  const rotates = photos.length > slots;
  useEffect(() => {
    if (!rotates) return;
    // Small tiles take turns; the lead tile changes once per round.
    const smalls = Array.from({length: slots - 1}, (_, i) => i + 1);
    const half = Math.ceil(smalls.length / 2);
    const order: number[] = [];
    for (let i = 0; i < half; i++) {
      order.push(smalls[i]);
      if (smalls[i + half] !== undefined) order.push(smalls[i + half]);
    }
    order.push(0);
    const timer = setInterval(() => {
      if (held.current || document.hidden) return;
      setState((s) => {
        const slot = order[s.step % order.length];
        let n = s.next % photos.length;
        while (s.cur.includes(n)) n = (n + 1) % photos.length;
        const cur = [...s.cur];
        const prev = [...s.cur];
        cur[slot] = n;
        return {cur, prev, step: s.step + 1, next: n + 1};
      });
    }, SWAP_MS);
    return () => clearInterval(timer);
  }, [rotates, slots, photos.length]);

  if (!photos.length) return null;

  // Small cells in reading order: the first extra sits second, the last extra sits last.
  const small: Array<{slot: number} | {extra: MosaicExtra}> = [];
  for (let i = 1; i < slots; i++) small.push({slot: i});
  if (extras[0]) small.splice(Math.min(1, small.length), 0, {extra: extras[0]});
  for (const extra of extras.slice(1)) small.push({extra});

  const at = (list: number[], i: number) => photos[list[i] ?? i] ?? photos[i];

  return (
    <div
      onMouseEnter={() => (held.current = true)}
      onMouseLeave={() => (held.current = false)}
      onFocusCapture={() => (held.current = true)}
      onBlurCapture={() => (held.current = false)}
      className={cn(
        'grid grid-cols-2 gap-3 md:gap-4 lg:h-[604px] lg:grid-rows-2',
        wide ? 'lg:grid-cols-5' : 'lg:grid-cols-4',
      )}
    >
      <style>{`
        @keyframes cz-mo-fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes cz-mo-cap { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      <MosaicTile
        lead
        photo={at(state.cur, 0)}
        previous={at(state.prev, 0)}
        badge={badge}
        sizes="(min-width: 1024px) 520px, 100vw"
        className="col-span-2 aspect-[4/3] lg:row-span-2 lg:aspect-auto"
      />
      {small.map((cell, i) =>
        'slot' in cell ? (
          <MosaicTile
            key={`slot-${cell.slot}`}
            photo={at(state.cur, cell.slot)}
            previous={at(state.prev, cell.slot)}
            sizes="(min-width: 1024px) 260px, 50vw"
            className="aspect-square lg:aspect-auto"
          />
        ) : (
          <ExtraTile key={`extra-${i}`} extra={cell.extra} className="col-span-2 lg:col-span-1" />
        ),
      )}
    </div>
  );
}
