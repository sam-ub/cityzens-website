'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';
import type { Activation } from '@/data/types';

// The Lagos run loop (cut from "URBAN BETTER NEW.mp4"): 14s, muted, no burned-in text.
// Served from CloudFront (the files are gitignored); upload new cuts with
// scripts/upload-hero-video.py. Objects are cached for a year, so a changed video
// needs a new file name rather than a re-upload under the same one.
const HERO_BASE = 'https://d1ysxofx1b4k09.cloudfront.net/hero/video';

// AV1 first (sharp at a small size, keeps the film grain); browsers that can't play it
// (mostly older iPhones and Macs) fall back to H.264. Phones get 720p.
const VIDEO = {
  poster: `${HERO_BASE}/cityzens-hero-lagos-poster.jpg`,
  mobileAv1: `${HERO_BASE}/cityzens-hero-lagos-720p-av1.mp4`,
  mobile: `${HERO_BASE}/cityzens-hero-lagos-720p.mp4`,
  av1: `${HERO_BASE}/cityzens-hero-lagos-1080p-av1.mp4`,
  mp4: `${HERO_BASE}/cityzens-hero-lagos-1080p.mp4`,
};

const STORY_URL = 'https://www.youtube.com/@UrbanBetter';

/** Waypoints on the route line, as % of the hero box (the SVG path passes through them). */
const PINS = [
  { left: '62.5%', top: '80%' },
  { left: '77.8%', top: '68%' },
  { left: '92.4%', top: '55%' },
];

function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function Hero({activations}: {activations: Activation[]}) {
  const t = useTranslations('Hero');
  const locale = useLocale();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [nextRun, setNextRun] = useState<Activation | null>(null);

  // Worked out on the client so the "next run" never goes stale between builds.
  useEffect(() => {
    const today = todayIso();
    const upcoming = activations
      .filter((a) => a.registrationOpen && a.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    setNextRun(upcoming[0] ?? null);
  }, [activations]);

  // Autoplay muted for everyone; the pause button stops it. Data-saver
  // connections start on the poster frame instead.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData || userPaused) {
      v.pause();
      setPlaying(false);
      return;
    }
    v.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    );
  }, [userPaused]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      setUserPaused(false);
      v.play().then(() => setPlaying(true), () => setPlaying(false));
    } else {
      setUserPaused(true);
      v.pause();
      setPlaying(false);
    }
  };

  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(
      new Date(`${iso}T12:00:00`),
    );

  return (
    <section
      data-paused={!playing}
      className="cz-hero relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-neutral-950 text-white"
    >
      <style>{`
        @keyframes cz-hero-march { to { stroke-dashoffset: -160; } }
        .cz-hero-route { animation: cz-hero-march 3s linear infinite; }
        .cz-hero[data-paused='true'] .cz-hero-route { animation-play-state: paused; }
        @media (prefers-reduced-motion: reduce) { .cz-hero-route { animation: none; } }
      `}</style>

      {/* Background loop: the Lagos run (pack, cyclists, placards). Decorative. */}
      <video
        ref={videoRef}
        className="absolute inset-0 -z-20 h-full w-full object-cover"
        poster={VIDEO.poster}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden
      >
        <source src={VIDEO.mobileAv1} type='video/mp4; codecs="av01.0.05M.10"' media="(max-width: 767px)" />
        <source src={VIDEO.mobile} type="video/mp4" media="(max-width: 767px)" />
        <source src={VIDEO.av1} type='video/mp4; codecs="av01.0.08M.10"' />
        <source src={VIDEO.mp4} type="video/mp4" />
      </video>

      {/* Black underlay: a light wash over the whole video, heavier behind the menu,
          the copy (bottom-left) and the buttons, so text stays readable on bright shots. */}
      {/* Phones: text spans the full width, so a light wash over everything. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-black/30 md:hidden" />
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-36 bg-gradient-to-b from-black/55 to-transparent" />
      {/* Desktop: shading stays on the left, where the copy sits; the right stays clear. */}
      <div aria-hidden className="absolute inset-y-0 left-0 -z-10 hidden w-[50%] bg-gradient-to-r from-black/75 via-black/45 to-transparent md:block" />
      <div aria-hidden className="absolute bottom-0 left-0 -z-10 hidden h-[60%] w-[55%] bg-gradient-to-tr from-black/60 via-black/20 to-transparent md:block" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-[45%] bg-gradient-to-t from-black/70 to-transparent md:h-24 md:from-black/40" />

      {/* Route line (decorative) */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 hidden lg:block">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="none">
          <path
            className="cz-hero-route"
            d="M720 860 C 800 800, 850 740, 900 720 S 1050 640, 1120 612 S 1270 540, 1330 495 S 1410 440, 1440 420"
            fill="none"
            stroke="#25A9E0"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="2 14"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {PINS.map((p, i) => (
          <span
            key={i}
            className="absolute -ml-[10px] -mt-[10px] h-5 w-5 rounded-full border-4 border-white bg-cyan"
            style={{ left: p.left, top: p.top }}
          />
        ))}
      </div>

      {/* Copy + actions, anchored bottom-left */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 items-end px-4 pb-10 pt-28 md:px-8 lg:px-20 lg:pb-14">
        <div className="flex flex-col items-start">
          <p className="font-mono text-[11px] font-bold uppercase tracking-eyebrow text-orange md:text-sm">
            {t('eyebrow')}
          </p>
          <h1
            className={cn(
              anton.className,
              'mt-1 uppercase tracking-wide',
              'text-[64px] sm:text-[84px] lg:text-[length:min(116px,12.5svh)]',
              // Must come after the size classes: tailwind-merge drops a
              // line-height that precedes a font-size class.
              'leading-[0.9]',
            )}
          >
            <span className="block">{t('line1')}</span>
            <span className="block">{t('line2')}</span>
            <span className="block text-cyan">{t('line3')}</span>
          </h1>
          <p className="mt-3 max-w-md text-base leading-snug text-white/90 md:text-lg">
            {t('body')}
          </p>

          {nextRun ? (
            <Link
              href="/register"
              className="mt-6 inline-flex min-h-11 items-center gap-3 rounded-full border border-white/30 bg-white/15 py-1.5 pl-4 pr-1.5 text-sm font-semibold backdrop-blur-md transition-colors hover:bg-white/25 md:text-[15px]"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden />
              {t('nextRunPill', { name: nextRun.name, date: fmtDate(nextRun.date) })}
              <span className="rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-neutral-950">
                {t('join')}
              </span>
            </Link>
          ) : null}

          <div className="mt-5 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link
              href="/register"
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-orange px-8 text-base font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600 md:text-lg"
            >
              {nextRun ? t('joinNext') : t('becomeCityzen')}
              <ArrowRight size={18} aria-hidden />
            </Link>
            <a
              href={STORY_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-14 items-center justify-center gap-3 rounded-full border-2 border-white/70 bg-white/10 py-2 pl-2 pr-6 text-base font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/20 md:text-lg"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-neutral-950">
                <Play size={16} fill="currentColor" aria-hidden />
              </span>
              {t('watchStory')}
            </a>
          </div>
        </div>
      </div>

      {/* Cyan stats bar + video control */}
      <div className="relative z-10 bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x text-white">
        <div className="mx-auto flex max-w-[1440px] items-center gap-4 px-4 py-4 md:px-8 md:py-5 lg:px-20">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? t('pauseVideo') : t('playVideo')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white bg-navy/70 transition-colors hover:bg-navy"
          >
            {playing ? <Pause size={15} fill="currentColor" aria-hidden /> : <Play size={15} fill="currentColor" aria-hidden />}
          </button>
        </div>
      </div>
    </section>
  );
}
