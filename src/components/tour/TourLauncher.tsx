'use client';

import {useCallback, useEffect, useState} from 'react';
import {Compass, X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {TourId} from '@/data/guides';
import {TOURS} from '@/data/tours';
import {cn} from '@/lib/utils';
import {GuidedTour} from './GuidedTour';

const seenKey = (id: TourId) => `cityzens-tour-seen:${id}`;

function readSeen(id: TourId): boolean {
  try {
    return window.localStorage.getItem(seenKey(id)) === '1';
  } catch {
    return true; // No storage (private mode): don't nag on every visit.
  }
}

function markSeen(id: TourId) {
  try {
    window.localStorage.setItem(seenKey(id), '1');
  } catch {
    // Ignore: the prompt just shows again next time.
  }
}

/** Drops `tour=1` from the address so a reload or a shared link doesn't restart it. */
function clearTourParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('tour')) return;
  url.searchParams.delete('tour');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

/**
 * The "Tour" button in the corner of a page, the one-time "Take a tour?"
 * prompt on a first visit, and `?tour=1` (from the guides) to start straight away.
 */
export function TourLauncher({tourId, className}: {tourId: TourId; className?: string}) {
  const t = useTranslations('Guides');
  const tour = TOURS[tourId];
  const [running, setRunning] = useState(false);
  const [prompt, setPrompt] = useState(false);

  const start = useCallback(() => {
    markSeen(tourId);
    setPrompt(false);
    setRunning(true);
  }, [tourId]);

  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get('tour') === '1';
    // Give the page a moment to draw its controls before the tour looks for them.
    const timer = window.setTimeout(
      () => {
        if (fromLink) {
          clearTourParam();
          start();
        } else if (!readSeen(tourId)) {
          setPrompt(true);
        }
      },
      fromLink ? 900 : 1500,
    );
    return () => window.clearTimeout(timer);
  }, [start, tourId]);

  const dismiss = () => {
    markSeen(tourId);
    setPrompt(false);
  };

  return (
    <>
      <div
        className={cn(
          'pointer-events-none fixed bottom-4 right-4 z-[1300] flex flex-col items-end gap-3 md:bottom-6 md:right-6',
          className,
        )}
      >
        {prompt && !running ? (
          <div
            role="dialog"
            aria-labelledby={`tour-prompt-${tourId}`}
            className="pointer-events-auto relative w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-navy/10 bg-white p-4 shadow-[0_18px_40px_-12px_rgba(1,19,67,0.45)]"
          >
            <button
              type="button"
              onClick={dismiss}
              aria-label={t('tour.close')}
              className="absolute right-2.5 top-2.5 rounded-full p-1 text-navy/40 transition hover:bg-navy/5 hover:text-navy"
            >
              <X size={15} aria-hidden />
            </button>
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-orange">
              {t(`tours.${tourId}.promptEyebrow`)}
            </span>
            <b id={`tour-prompt-${tourId}`} className="mt-1 block pr-6 text-base leading-snug text-navy">
              {t('tour.promptTitle')}
            </b>
            <p className="mt-1 text-[13px] leading-5 text-navy/70">{t('tour.promptText')}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={start}
                className="h-8 rounded-full bg-orange px-4 text-xs font-semibold text-white transition hover:bg-orange-600"
              >
                {t('tour.start')}
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="h-8 rounded-full border border-navy/15 px-4 text-xs font-semibold text-navy transition hover:border-orange/40"
              >
                {t('tour.notNow')}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-navy/45">{t('tour.promptNote')}</p>
          </div>
        ) : null}
        {!running ? (
          <button
            type="button"
            onClick={start}
            className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full border border-navy/10 bg-white px-3.5 text-[13px] font-semibold text-navy shadow-[0_8px_24px_-10px_rgba(1,19,67,0.45)] transition hover:border-orange/40 hover:text-orange"
          >
            <Compass size={16} className="text-orange" aria-hidden />
            {t('tour.launcher')}
          </button>
        ) : null}
      </div>
      {running ? <GuidedTour tour={tour} onClose={() => setRunning(false)} /> : null}
    </>
  );
}
