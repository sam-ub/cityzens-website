'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';

type Tile =
  | { kind: 'photo'; src: string; altKey: string; captionKey: string; w: number; rot: number }
  | { kind: 'quote'; quoteKey: string; tone: 'cyan' | 'ink' | 'white'; w: number; rot: number };

/* Every photo is a frame from the Clean Air Lagos walk. The quotes are
   the words on real placards carried that day. */
const ROW_ONE: Tile[] = [
  { kind: 'photo', src: '/lived/placard-dirty-dey-kill.jpg', altKey: 'altPlacard', captionKey: 'capWalk', w: 360, rot: -2 },
  { kind: 'photo', src: '/lived/dancing.jpg', altKey: 'altDancing', captionKey: 'capWalk', w: 400, rot: 1.5 },
  { kind: 'quote', quoteKey: 'quoteGutter', tone: 'cyan', w: 300, rot: -1.5 },
  { kind: 'photo', src: '/lived/run-leader-sensor.jpg', altKey: 'altSensor', captionKey: 'capSensor', w: 320, rot: 2 },
  { kind: 'photo', src: '/lived/warm-up.jpg', altKey: 'altWarmUp', captionKey: 'capWarmUp', w: 400, rot: -1 },
  { kind: 'photo', src: '/lived/water-break.jpg', altKey: 'altWater', captionKey: 'capWalk', w: 340, rot: 1.8 },
  { kind: 'quote', quoteKey: 'quoteStreets', tone: 'ink', w: 300, rot: 1 },
  { kind: 'photo', src: '/lived/stay-air-aware.jpg', altKey: 'altStayAware', captionKey: 'capWalk', w: 400, rot: -2 },
];

const ROW_TWO: Tile[] = [
  { kind: 'photo', src: '/lived/street-walk.jpg', altKey: 'altStreet', captionKey: 'capWalk', w: 400, rot: 1.2 },
  { kind: 'photo', src: '/lived/talking-to-traders.jpg', altKey: 'altTraders', captionKey: 'capTraders', w: 380, rot: -1.8 },
  { kind: 'quote', quoteKey: 'quotePollution', tone: 'white', w: 300, rot: 2 },
  { kind: 'photo', src: '/lived/in-her-words.jpg', altKey: 'altVoice', captionKey: 'capVoice', w: 320, rot: -1 },
  { kind: 'photo', src: '/lived/placards-corner.jpg', altKey: 'altCorner', captionKey: 'capWalk', w: 400, rot: 1.6 },
  { kind: 'photo', src: '/lived/kit-handout.jpg', altKey: 'altKit', captionKey: 'capKit', w: 360, rot: -2 },
  { kind: 'quote', quoteKey: 'quoteSolutions', tone: 'cyan', w: 300, rot: -1 },
  { kind: 'photo', src: '/lived/group-walking.jpg', altKey: 'altGroup', captionKey: 'capWalk', w: 400, rot: 1.4 },
];

const QUOTE_TONES = {
  cyan: 'bg-cyan text-[#04121C]',
  ink: 'bg-[#140A04] text-white',
  white: 'bg-white text-[#140A04]',
} as const;

function Row({ tiles, reverse }: { tiles: Tile[]; reverse?: boolean }) {
  const t = useTranslations('Lived');
  // Rendered twice so the -50% translate loops seamlessly; the copy is hidden from assistive tech.
  return (
    <div className={cn('cz-le-row flex w-max', reverse && 'cz-le-rev')}>
      {[0, 1].map((copy) =>
        tiles.map((tile, i) => (
          <div
            key={`${copy}-${i}`}
            aria-hidden={copy === 1 || undefined}
            className="cz-le-item mr-4 shrink-0 md:mr-6"
            style={{ ['--w' as string]: `${tile.w}px`, transform: `rotate(${tile.rot}deg)` }}
          >
            {tile.kind === 'photo' ? (
              <figure className="m-0 flex w-[calc(var(--w)*0.66)] flex-col gap-2 rounded-md bg-white p-2 pb-3 shadow-[0_14px_30px_rgba(20,10,4,0.28)] md:w-[var(--w)] md:p-2.5">
                <div className="relative h-[150px] w-full overflow-hidden rounded-sm md:h-[228px]">
                  <Image
                    src={tile.src}
                    alt={copy === 1 ? '' : t(tile.altKey)}
                    fill
                    sizes="(min-width: 768px) 400px, 270px"
                    className="object-cover"
                  />
                </div>
                <figcaption className="hidden font-mono text-[11px] font-bold uppercase tracking-wider text-[#5B4A3F] md:block">
                  {t(tile.captionKey)}
                </figcaption>
              </figure>
            ) : (
              <blockquote
                className={cn(
                  'm-0 flex h-[166px] w-[calc(var(--w)*0.66)] flex-col justify-between rounded-md p-4 shadow-[0_14px_30px_rgba(20,10,4,0.28)] md:h-[270px] md:w-[var(--w)] md:p-6',
                  QUOTE_TONES[tile.tone],
                )}
              >
                <span className={cn(anton.className, 'text-2xl uppercase leading-[1.02] md:text-4xl')}>
                  “{t(tile.quoteKey)}”
                </span>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider opacity-80 md:text-[11px]">
                  {t('capPlacard')}
                </span>
              </blockquote>
            )}
          </div>
        )),
      )}
    </div>
  );
}

export function LivedExperience() {
  const t = useTranslations('Lived');

  return (
    <section id="lived-experience" className="overflow-hidden bg-orange py-16 text-[#140A04] md:py-20">
      <style>{`
        @keyframes cz-le-left { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes cz-le-right { from { transform: translateX(-50%); } to { transform: translateX(0); } }
        .cz-le-row { animation: cz-le-left 70s linear infinite; }
        .cz-le-row.cz-le-rev { animation-name: cz-le-right; animation-duration: 80s; }
        .cz-le-track:hover .cz-le-row { animation-play-state: paused; }
        .cz-le-item { transition: transform .35s cubic-bezier(.16,1,.3,1); }
        .cz-le-item:hover { transform: rotate(0deg) scale(1.04) !important; z-index: 2; }
        @media (prefers-reduced-motion: reduce) { .cz-le-row { animation: none; } }
      `}</style>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 md:flex-row md:items-end md:justify-between md:gap-12 md:px-8 lg:px-12">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-eyebrow md:text-sm">{t('eyebrow')}</p>
          <h2 className={cn(anton.className, 'mt-2 text-[52px] uppercase leading-[0.9] md:text-7xl lg:text-[104px]')}>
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

      <div className="cz-le-track mt-12 flex flex-col gap-5 md:mt-16 md:gap-8">
        <Row tiles={ROW_ONE} />
        <Row tiles={ROW_TWO} reverse />
      </div>
    </section>
  );
}
