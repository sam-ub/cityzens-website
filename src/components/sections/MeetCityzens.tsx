'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import Image from 'next/image';
import {useTranslations} from 'next-intl';
import {ArrowLeft, ArrowRight, UserRound} from 'lucide-react';
import {cn} from '@/lib/utils';
import {anton, sectionTitle} from '@/lib/fonts';
import {FEATURED_CITYZENS} from '@/data/cityzens';
import type {FeaturedCityzen} from '@/data/cityzens';

/* "Meet the Cityzens": Run Leaders, coordinators and hub hosts in their own words
   (from the 2025–26 Annual Impact Report). Hover a photo card (or tap it on a
   phone) to turn it over to the quote; people without a photo show as a quote
   card. Sample entries only appear in development. */

const SHOW_SAMPLES = process.env.NODE_ENV !== 'production';
const REPORT_URL =
  'https://urbanbetter.science/wp-content/uploads/2026/09/UrbanBetter_Annual_Report_2025-2026.-Digital.pdf';

const LI = 'w-[78%] shrink-0 snap-start sm:w-[calc(50%-10px)] lg:w-[calc(25%-15px)]';

/** Longer quotes get a smaller size so they fit the card. */
const quoteSize = (q: string) =>
  q.length > 150 ? 'text-[17px] md:text-lg' : q.length > 110 ? 'text-lg md:text-[19px]' : 'text-xl md:text-[22px]';

/** A person without a photo: the quote is the card. */
function QuoteCard({person}: {person: FeaturedCityzen}) {
  const where = person.org ? `${person.hub} · ${person.org}` : person.hub;
  return (
    <li className={LI}>
      <figure className="flex h-[420px] w-full flex-col justify-between rounded-[22px] bg-navy p-6 text-white md:h-[440px]">
        <span className={cn(anton.className, 'text-[80px] leading-[0.6] text-cyan')} aria-hidden>
          “
        </span>
        <blockquote className={cn('font-extrabold leading-snug', quoteSize(person.quote))}>{person.quote}</blockquote>
        <figcaption className="flex flex-col gap-1.5">
          <span className="self-start rounded-full bg-cyan px-2.5 py-1 text-xs font-extrabold text-[#04121C]">{person.role}</span>
          <b className="text-[17px]">{person.name}</b>
          <span className="text-sm font-semibold text-white/75">{where}</span>
        </figcaption>
      </figure>
    </li>
  );
}

function Card({person, index}: {person: FeaturedCityzen; index: number}) {
  const t = useTranslations('MeetCityzens');
  const [flipped, setFlipped] = useState(false);
  const who = person.age ? `${person.name}, ${person.age}` : person.name;
  const where = person.org ? `${person.hub} · ${person.org}` : person.hub;

  if (!person.photo && !person.sample) return <QuoteCard person={person} />;

  return (
    <li className={LI}>
      <button
        type="button"
        onClick={() => setFlipped((v) => !v)}
        aria-pressed={flipped}
        aria-label={t('readQuote', {name: person.name})}
        className="group relative block h-[420px] w-full overflow-hidden rounded-[22px] bg-navy text-left md:h-[440px]"
      >
        {person.photo ? (
          <Image
            src={person.photo}
            alt=""
            fill
            sizes="(min-width: 1024px) 360px, 80vw"
            className="object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <span className="absolute inset-0 flex items-start justify-center bg-gradient-to-b from-[#3A4A6B] to-navy pt-24 text-white/25" aria-hidden>
            <UserRound size={140} strokeWidth={1.2} />
          </span>
        )}
        {person.sample ? (
          <span className="absolute right-3 top-3 rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-bold text-orange-800">
            {t('sample')}
          </span>
        ) : null}
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-gradient-to-t from-black/85 to-transparent px-5 pb-5 pt-20 text-white">
          <span
            className={cn(
              'self-start rounded-full px-2.5 py-1 text-xs font-extrabold',
              index === 0 ? 'bg-orange text-[#1A0A02]' : 'bg-white text-navy',
            )}
          >
            {person.role}
          </span>
          <span className="text-[22px] font-extrabold leading-tight">{who}</span>
          <span className="text-sm font-semibold opacity-85">{where}</span>
        </span>
        <span
          className={cn(
            'absolute inset-0 flex flex-col justify-between bg-cyan p-6 text-[#04121C] transition-all duration-300',
            'translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100',
            flipped && 'translate-y-0 opacity-100',
          )}
        >
          <span className={cn(anton.className, 'text-[80px] leading-[0.6] text-white')} aria-hidden>
            “
          </span>
          <span className={cn('font-extrabold leading-snug text-navy', quoteSize(person.quote))}>{person.quote}</span>
          <span className="flex flex-col">
            <b className="text-[17px]">{who}</b>
            <span className="text-sm font-semibold">
              {person.role} · {where}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

const AUTO_MS = 6500;

export function MeetCityzens() {
  const t = useTranslations('MeetCityzens');
  const track = useRef<HTMLUListElement>(null);
  const held = useRef(false);
  const people = FEATURED_CITYZENS.filter((p) => SHOW_SAMPLES || !p.sample);
  // Four cards fill a page on large screens (two on tablets, one on phones).
  const [layout, setLayout] = useState({perPage: 4, step: 0});
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(people.length / layout.perPage));

  const measure = useCallback(() => {
    const el = track.current;
    const card = el?.children[0] as HTMLElement | undefined;
    if (!el || !card) return;
    const step = card.offsetWidth + 20; // card + gap
    const perPage = Math.max(1, Math.round((el.clientWidth + 20) / step));
    setLayout({perPage, step});
    setPage(Math.round(el.scrollLeft / (step * perPage)));
  }, []);

  useEffect(() => {
    const el = track.current;
    measure();
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure, people.length]);

  // Page p (wrapping round: after the last page comes the first again).
  const goTo = useCallback(
    (p: number) => {
      const el = track.current;
      if (!el || !layout.step) return;
      const next = ((p % pages) + pages) % pages;
      el.scrollTo({left: Math.min(next * layout.perPage * layout.step, el.scrollWidth - el.clientWidth), behavior: 'smooth'});
      setPage(next);
    },
    [layout, pages],
  );

  // Turns the page on its own; holds while the pointer or keyboard focus is on the section.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (pages < 2) return;
    const timer = setInterval(() => {
      if (!held.current && !document.hidden) goTo(page + 1);
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [pages, page, goTo, tick]);
  const turn = (p: number) => {
    goTo(p);
    setTick((v) => v + 1); // restart the timer after a click
  };

  if (!people.length) return null;
  const arrow = 'flex h-[52px] w-[52px] items-center justify-center rounded-full transition-colors';

  return (
    <section
      id="cityzens"
      className="scroll-mt-20 bg-white px-4 py-20 md:px-8 md:py-28 lg:px-20"
      onMouseEnter={() => (held.current = true)}
      onMouseLeave={() => (held.current = false)}
      onFocusCapture={() => (held.current = true)}
      onBlurCapture={() => (held.current = false)}
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-10">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('eyebrow')}</p>
            <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
              {t('titleOne')}
              <br />
              <span className="text-cyan">{t('titleTwo')}</span>
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <p className="max-w-sm text-base leading-relaxed text-ink-body md:text-[17px]">{t('body')}</p>
            {pages > 1 ? (
              <div className="hidden shrink-0 gap-2.5 md:flex">
                <button
                  type="button"
                  onClick={() => turn(page - 1)}
                  aria-label={t('previous')}
                  className={cn(arrow, 'border-2 border-navy text-navy hover:bg-navy hover:text-white')}
                >
                  <ArrowLeft size={18} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => turn(page + 1)}
                  aria-label={t('next')}
                  className={cn(arrow, 'bg-navy text-white hover:bg-navy-700')}
                >
                  <ArrowRight size={18} aria-hidden />
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <ul
          ref={track}
          onScroll={() => {
            const el = track.current;
            if (el && layout.step) setPage(Math.round(el.scrollLeft / (layout.step * layout.perPage)));
          }}
          className="no-scrollbar relative -mx-4 mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0"
        >
          {people.map((person, i) => (
            <Card key={person.id} person={person} index={i % 4} />
          ))}
        </ul>
        {pages > 1 ? (
          <div className="mt-8 flex justify-center gap-2">
            {Array.from({length: pages}, (_, p) => (
              <button
                key={p}
                type="button"
                onClick={() => turn(p)}
                aria-label={t('page', {page: p + 1, total: pages})}
                aria-current={p === page || undefined}
                className="flex h-6 items-center"
              >
                <span className={cn('h-1.5 rounded-full transition-all duration-500', p === page ? 'w-8 bg-navy' : 'w-3 bg-navy/25')} />
              </button>
            ))}
          </div>
        ) : null}
        <p className="mt-6 text-center text-sm text-ink-body">
          {t.rich('source', {
            report: (chunks) => (
              <a href={REPORT_URL} target="_blank" rel="noreferrer" className="font-bold text-navy underline underline-offset-[3px] hover:text-cyan-600">
                {chunks}
              </a>
            ),
          })}
        </p>
      </div>
    </section>
  );
}
