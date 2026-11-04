'use client';

import {useCallback, useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {guideHref} from '@/data/guides';
import type {Tour, TourStop} from '@/data/tours';
import {cn} from '@/lib/utils';

/**
 * A spotlight tour over the real page: the page dims, one control at a time
 * is lit up, and a bubble explains it. Stops point at `data-tour` markers;
 * a stop whose marker isn't on screen (not rendered, hidden, or covered by
 * another view) is left out, so one tour fits several states of a page.
 *
 * The tour only looks: clicks on the page are blocked while it runs.
 */

const PAD = 6;
const GAP = 14;
const EDGE = 16;
const BUBBLE_W = 320;
/** Above the portal's overlays (z-1200) and Leaflet's panes. */
const Z = 3000;

const OVERLAY_ATTR = 'data-tour-overlay';

/** On screen, not hidden, and not covered by another view. */
function isShown(el: HTMLElement): boolean {
  if (el.closest('[hidden]')) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false;
  const x = rect.left + rect.width / 2;
  const y = rect.top + Math.min(rect.height / 2, 20);
  // Below the fold (e.g. further down a report) counts as shown: we scroll to it.
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return true;
  const hit = document
    .elementsFromPoint(x, y)
    .find((node) => !(node as HTMLElement).closest?.(`[${OVERLAY_ATTR}]`));
  return !hit || el === hit || el.contains(hit) || hit.contains(el);
}

/** The first shown element for a marker (filters render twice: rail and phone). */
export function findStopElement(target: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`);
  for (const node of Array.from(nodes)) {
    if (isShown(node)) return node;
  }
  return null;
}

type Rect = {top: number; left: number; width: number; height: number};
type Place = {top: number; left: number; width: number; mobile: boolean};

function measure(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  return {top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2};
}

/** Right of the control, else left, below, above; on a phone, docked to the screen edge. */
function placeBubble(rect: Rect, bubbleH: number): Place {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(BUBBLE_W, vw - EDGE * 2);
  if (vw < 640) {
    const lowHalf = rect.top + rect.height / 2 > vh / 2;
    return {top: lowHalf ? EDGE : vh - bubbleH - EDGE, left: EDGE, width: vw - EDGE * 2, mobile: true};
  }
  const clampTop = (top: number) => Math.max(EDGE, Math.min(top, vh - bubbleH - EDGE));
  const clampLeft = (left: number) => Math.max(EDGE, Math.min(left, vw - width - EDGE));
  const right = rect.left + rect.width + GAP;
  if (right + width <= vw - EDGE) return {top: clampTop(rect.top), left: right, width, mobile: false};
  const left = rect.left - GAP - width;
  if (left >= EDGE) return {top: clampTop(rect.top), left, width, mobile: false};
  const below = rect.top + rect.height + GAP;
  if (below + bubbleH <= vh - EDGE) return {top: below, left: clampLeft(rect.left), width, mobile: false};
  const above = rect.top - GAP - bubbleH;
  if (above >= EDGE) return {top: above, left: clampLeft(rect.left), width, mobile: false};
  // Big controls (a whole report section): sit inside its top-right corner.
  return {top: clampTop(Math.max(rect.top, 0) + GAP), left: clampLeft(rect.left + rect.width - width - GAP), width, mobile: false};
}

export function GuidedTour({tour, onClose}: {tour: Tour; onClose: () => void}) {
  const t = useTranslations('Guides');
  const titleId = useId();
  const [stops, setStops] = useState<TourStop[] | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  // Which stops are on screen right now decides the tour's length.
  useEffect(() => {
    const shown = tour.stops.filter((stop) => findStopElement(stop.target));
    const missing = tour.stops.filter((stop) => !shown.includes(stop)).map((stop) => stop.target);
    const hintFor = missing.find((target) => tour.moreWhenMissing?.[target]);
    setStops(shown);
    setMore(hintFor ? tour.moreWhenMissing![hintFor] : null);
  }, [tour]);

  const stop = stops?.[index];
  const total = stops?.length ?? 0;
  const last = index >= total - 1;

  const update = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = stop ? findStopElement(stop.target) : null;
      const next = el ? measure(el) : null;
      setRect(next);
      const bubbleH = bubbleRef.current?.offsetHeight ?? 180;
      setPlace(
        next
          ? placeBubble(next, bubbleH)
          : {
              top: Math.max(EDGE, (window.innerHeight - bubbleH) / 2),
              left: Math.max(EDGE, (window.innerWidth - Math.min(BUBBLE_W, window.innerWidth - EDGE * 2)) / 2),
              width: Math.min(BUBBLE_W, window.innerWidth - EDGE * 2),
              mobile: false,
            },
      );
    });
  }, [stop]);

  // Bring the stop into view, then follow it while the page scrolls or resizes.
  useLayoutEffect(() => {
    const el = stop ? findStopElement(stop.target) : null;
    if (el) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({block: 'center', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth'});
    }
    update();
    const timer = window.setTimeout(update, 450);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame.current);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [stop, update]);

  const goNext = useCallback(() => {
    if (last) onClose();
    else setIndex((value) => value + 1);
  }, [last, onClose]);
  const goBack = useCallback(() => setIndex((value) => Math.max(0, value - 1)), []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') goNext();
      else if (event.key === 'ArrowLeft') goBack();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goBack, goNext, onClose]);

  useEffect(() => {
    bubbleRef.current?.focus({preventScroll: true});
  }, [index, stops]);

  if (stops === null || typeof document === 'undefined') return null;

  const textKey = (key: string) => `tours.${tour.id}.${key}`;

  return createPortal(
    <div {...{[OVERLAY_ATTR]: ''}} className="fixed inset-0" style={{zIndex: Z}}>
      {/* Blocks the page while the tour runs; the spotlight's shadow dims it. */}
      <div className={cn('absolute inset-0', !rect && 'bg-navy/55')} aria-hidden />
      {rect ? (
        <span
          aria-hidden
          className="pointer-events-none absolute rounded-xl transition-all duration-200 ease-out motion-reduce:transition-none"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 2px #F3722E, 0 0 0 9999px rgba(1,19,67,0.55)',
          }}
        />
      ) : null}

      <div
        ref={bubbleRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'absolute flex flex-col gap-2 rounded-2xl bg-white p-4 pr-5 shadow-[0_18px_40px_rgba(1,19,67,0.35)] outline-none',
          'transition-[top,left] duration-200 ease-out motion-reduce:transition-none',
        )}
        style={{top: place?.top ?? -9999, left: place?.left ?? 0, width: place?.width ?? BUBBLE_W}}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t('tour.close')}
          className="absolute right-2.5 top-2.5 rounded-full p-1 text-navy/40 transition hover:bg-navy/5 hover:text-navy"
        >
          <X size={16} aria-hidden />
        </button>
        {stop ? (
          <>
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-orange">
              {t('tour.stepOf', {n: index + 1, total})}
            </span>
            <b id={titleId} className="pr-6 text-base leading-snug text-navy">
              {t(textKey(`${stop.key}.title`))}
            </b>
            <p className="text-[13px] leading-[1.55] text-navy/75">{t(textKey(`${stop.key}.text`))}</p>
            {last && more ? (
              <p className="rounded-xl bg-cyan-50 px-3 py-2 text-[12.5px] leading-5 text-cyan-800">
                {t(textKey(`more.${more}`))}
              </p>
            ) : null}
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="flex flex-wrap gap-1" aria-hidden>
                {stops.map((item, dot) => (
                  <span
                    key={item.target}
                    className={cn('h-1.5 w-1.5 rounded-full', dot === index ? 'bg-orange' : 'bg-navy/15')}
                  />
                ))}
              </span>
              <span className="flex shrink-0 gap-1.5">
                {index > 0 ? (
                  <button
                    type="button"
                    onClick={goBack}
                    className="h-8 rounded-full border border-navy/15 px-3 text-xs font-semibold text-navy transition hover:border-orange/40"
                  >
                    {t('tour.back')}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={goNext}
                  className="h-8 rounded-full bg-orange px-3.5 text-xs font-semibold text-white transition hover:bg-orange-600"
                >
                  {last ? t('tour.finish') : t('tour.next')}
                </button>
              </span>
            </div>
            {last ? (
              <Link
                href={guideHref(tour.guide, 'public')}
                onClick={onClose}
                className="text-xs font-semibold text-orange-800 hover:underline"
              >
                {t('tour.readGuide')} →
              </Link>
            ) : null}
          </>
        ) : (
          <>
            <b id={titleId} className="pr-6 text-base leading-snug text-navy">
              {t('tour.emptyTitle')}
            </b>
            <p className="text-[13px] leading-[1.55] text-navy/75">
              {more ? t(textKey(`more.${more}`)) : t('tour.emptyText')}
            </p>
            <Link
              href={guideHref(tour.guide, 'public')}
              onClick={onClose}
              className="text-xs font-semibold text-orange-800 hover:underline"
            >
              {t('tour.readGuide')} →
            </Link>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
