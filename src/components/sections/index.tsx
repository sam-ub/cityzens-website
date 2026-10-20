'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {useLocale, useTranslations} from 'next-intl';
import { motion } from 'framer-motion';
import { ArrowRight, Play } from 'lucide-react';
import {Link} from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { anton } from '@/lib/fonts';
import { revealStagger, useReducedMotion } from '@/lib/motion';
import { Button, Eyebrow, Section } from '@/components/ui';
import { hubSlug } from '@/data/hubs';
import type {
  Hub,
  HeroBeat,
  ImpactStat,
  Testimonial,
  EventItem,
  Person,
  Post,
} from '@/data/types';
import {canOptimize} from '@/components/runs/RunCard';
import type {PublicPartner} from '@/lib/public-partners';

/** How long each hero beat holds before advancing. */
const BEAT_MS = 6500;
/** Crossfade length; matches `duration-1000` on each slide. */
const FADE_MS = 1000;
const HERO_ZOOM = 1.08;

/* ─────────────────────────  Hero  ───────────────────────── */

export function Hero({ beats }: { beats: HeroBeat[] }) {
  const t = useTranslations('Hero');
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (reduced || beats.length < 2) return;
    const id = setTimeout(
      () => setActive((i) => (i + 1) % beats.length),
      BEAT_MS,
    );
    return () => clearTimeout(id);
  }, [active, reduced, beats.length]);

  const beat = beats[active];

  return (
    <section className="relative flex min-h-[92vh] items-center overflow-hidden bg-cyan">
      {beats.map((b, i) => (
        <div
          key={b.id}
          aria-hidden
          className={cn(
            'absolute inset-0 transition-opacity duration-1000 ease-out',
            i === active ? 'opacity-100' : 'opacity-0',
          )}
        >
          <motion.div
            className="absolute inset-0 transform-gpu will-change-transform"
            initial={{ scale: 1 }}
            animate={{
              scale: !reduced && i === active ? HERO_ZOOM : 1,
            }}
            transition={
              i === active
                ? {
                    duration: (BEAT_MS + FADE_MS) / 1000,
                    ease: 'linear',
                  }
                : {
                    duration: 0,
                    delay: FADE_MS / 1000,
                  }
            }
          >
            <Image
              src={b.image}
              alt=""
              fill
              sizes="100vw"
              priority={i === 0}
              className="object-cover"
            />
          </motion.div>
        </div>
      ))}

      {/* Keeps the headline legible over any footage without going dark. */}
      <div className="absolute inset-0 bg-cyan/35" />
      <div className="absolute inset-0 bg-gradient-to-r from-cyan-800/80 via-cyan-700/35 to-transparent" />

      <div className="relative mx-auto w-full max-w-6xl px-6 md:px-12 lg:px-20">
        <Eyebrow>{t('eyebrow')}</Eyebrow>

        {/* Three lines: lead (orange) · "the streets" (static) · accent (orange).
            Invisible copies size the orange rows so the middle line never shifts. */}
        <h1 className="display mt-6 min-h-[3.15em] text-5xl text-white md:text-6xl lg:text-7xl">
          <span className="block">
            <span className="relative inline-grid">
              {beats.map((b) => (
                <span
                  key={`lead-size-${b.id}`}
                  className="col-start-1 row-start-1 invisible"
                  aria-hidden
                >
                  {b.lead}
                </span>
              ))}
              <motion.span
                key={beat.lead}
                className="col-start-1 row-start-1 text-orange"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              >
                {beat.lead}
              </motion.span>
            </span>
          </span>
          <span className="block">{beats[0].headline.join(' ')}</span>
          <span className="block">
            <span className="relative inline-grid">
              {beats.map((b) => (
                <span
                  key={`accent-size-${b.id}`}
                  className="col-start-1 row-start-1 invisible"
                  aria-hidden
                >
                  {b.accent}
                </span>
              ))}
              <motion.span
                key={beat.accent}
                className="col-start-1 row-start-1 text-orange"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              >
                {beat.accent}
              </motion.span>
            </span>
          </span>
        </h1>
        <motion.p
          key={beat.id}
          className="mt-6 min-h-[4.5em] max-w-md text-base text-white/90"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          {beat.body}
        </motion.p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button href="/#events">{t('joinNext')}</Button>
          <Button href="/#about" variant="ghost-light">
            <Play size={15} className="mr-2" aria-hidden />
            {t('watchStory')}
          </Button>
        </div>

        <div className="mt-10 flex items-center gap-2">
          {beats.map((b, i) => (
            <button
              key={b.id}
              onClick={() => setActive(i)}
              aria-label={t('showSlide', {
                title: `${b.lead} ${b.headline.join(' ')} ${b.accent}`
              })}
              aria-current={i === active}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                i === active ? 'w-8 bg-orange' : 'w-4 bg-white/35 hover:bg-white/60',
              )}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────  Impact  ───────────────────────── */

const TESTIMONIAL_PAUSE_MS = 7000;

export function ImpactSection({
  stats,
  testimonials,
}: {
  stats: ImpactStat[];
  testimonials: Testimonial[];
}) {
  const t = useTranslations('Landing');
  const reduced = useReducedMotion();
  const [start, setStart] = useState(0);
  const [visibleCount, setVisibleCount] = useState(1);
  const [paused, setPaused] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const maxStart = Math.max(0, testimonials.length - visibleCount);

  useEffect(() => {
    const tablet = window.matchMedia('(min-width: 768px)');
    const desktop = window.matchMedia('(min-width: 1024px)');
    const updateVisibleCount = () =>
      setVisibleCount(desktop.matches ? 3 : tablet.matches ? 2 : 1);

    updateVisibleCount();
    tablet.addEventListener('change', updateVisibleCount);
    desktop.addEventListener('change', updateVisibleCount);
    return () => {
      tablet.removeEventListener('change', updateVisibleCount);
      desktop.removeEventListener('change', updateVisibleCount);
    };
  }, []);

  useEffect(() => {
    setStart((current) => Math.min(current, maxStart));
  }, [maxStart]);

  useEffect(() => {
    if (reduced || paused || maxStart === 0) return;
    const id = setTimeout(
      () => setStart((current) => (current >= maxStart ? 0 : current + 1)),
      TESTIMONIAL_PAUSE_MS,
    );
    return () => clearTimeout(id);
  }, [maxStart, paused, reduced, start]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const card = cardRefs.current[start];
    if (!scroller || !card) return;
    scroller.scrollTo({
      left: card.offsetLeft,
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [reduced, start, visibleCount]);

  return (
    <Section id="impact" tone="light">
      <div className="flex items-center justify-between gap-6">
        <Eyebrow tone="orange">{t('impact')}</Eyebrow>
        <Link
          href="/impact-report"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-full border border-navy/30 px-7 py-3 text-sm font-bold text-navy transition-colors hover:border-orange hover:text-orange"
        >
          {t('impactReport')}
          <ArrowRight size={16} className="ml-2" aria-hidden />
        </Link>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-3">
        {stats.map((s, i) => (
          <motion.div
            key={s.id}
            {...revealStagger(i)}
            className={cn(
              'bg-white p-6',
              i % 3 !== 0 && 'md:border-l md:border-orange',
            )}
          >
            <p className="text-4xl font-medium text-navy">{s.value}</p>
            <p className="mt-2 text-sm text-navy/60">{s.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="mt-20">
        <div
          ref={scrollerRef}
          role="region"
          aria-label={t('testimonialCarousel')}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
          className="no-scrollbar relative overflow-x-auto scroll-smooth"
        >
          <div className="flex items-stretch gap-4">
            {testimonials.map((item) => (
              <blockquote
                key={item.id}
                ref={(element) => {
                  cardRefs.current[testimonials.indexOf(item)] = element;
                }}
                tabIndex={0}
                className={cn(
                  'flex min-h-72 shrink-0 basis-full flex-col rounded-2xl border bg-white p-7 shadow-sm',
                  'md:basis-[calc((100%-1rem)/2)] lg:basis-[calc((100%-2rem)/3)]',
                  item.accent === 'orange' ? 'border-orange/35' : 'border-cyan/35',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'text-6xl font-bold leading-none',
                    item.accent === 'orange' ? 'text-orange' : 'text-cyan',
                  )}
                >
                  “
                </span>
                <p className="mt-3 flex-1 text-base leading-relaxed text-navy/80">
                  {item.quote}
                </p>
                <footer className="mt-6 border-t border-navy/10 pt-4">
                  <p className="text-sm font-bold text-navy">{item.name}</p>
                  <p className="mt-1 text-sm text-navy/55">{item.country}</p>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ─────────────────────────  Events  ───────────────────────── */

function formatEventDate(iso: string, locale: string) {
  const date = new Date(`${iso}T12:00:00`);
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function isUpcoming(iso: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const eventDate = new Date(`${iso}T12:00:00`);
  eventDate.setHours(0, 0, 0, 0);
  return eventDate >= today;
}

export function ProgramCard({
  event,
  hubs,
  index = 0,
}: {
  event: EventItem;
  hubs: Hub[];
  index?: number;
}) {
  const t = useTranslations('Landing');
  const locale = useLocale();
  const upcoming = isUpcoming(event.date);
  const coordinating = event.hubIds
    .map((id) => hubs.find((hub) => hub.id === id))
    .filter((hub): hub is Hub => Boolean(hub));

  return (
    <motion.article {...revealStagger(index)} className="flex h-full flex-col">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-orange-100">
        <Image
          src={event.image}
          alt=""
          fill
          className="object-cover"
        />
      </div>
      <p className="mt-4 text-[11px] font-medium uppercase tracking-eyebrow text-orange-800">
        {formatEventDate(event.date, locale)}
      </p>
      <h3 className="mt-2 text-lg font-medium leading-snug text-navy">
        {event.title}
      </h3>
      <p className="mt-2 flex-1 text-sm text-navy/70">{event.summary}</p>
      {coordinating.length > 0 ? (
        <p className="mt-3 text-xs text-navy/55">
          {t('coordinatingHubs')}:{' '}
          {coordinating.map((hub, i) => (
            <span key={hub.id}>
              {i > 0 ? ', ' : null}
              <Link
                href={`/hubs/${hubSlug(hub.id)}`}
                className="font-medium text-orange-800 transition-colors hover:text-orange"
              >
                {hub.name}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      {event.hashtags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {event.hashtags.map((tag) => (
            <span key={tag} className="text-xs font-medium text-cyan">
              #{tag}
            </span>
          ))}
        </div>
      ) : null}
      <Button
        href={upcoming ? '/register' : `/our_programs#${event.id}`}
        className="mt-4 px-5 py-2 text-xs"
      >
        {upcoming ? t('joinProgram') : t('viewProgram')}
      </Button>
    </motion.article>
  );
}

export function EventsSection({
  events,
  hubs,
}: {
  events: EventItem[];
  hubs: Hub[];
}) {
  const t = useTranslations('Landing');

  return (
    <Section id="events" tone="light">
      <div className="flex items-center justify-between gap-6">
        <Eyebrow tone="orange">{t('happening')}</Eyebrow>
        <Link
          href="/our_programs"
          className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-full border border-navy/30 px-7 py-3 text-sm font-bold text-navy transition-colors hover:border-orange hover:text-orange"
        >
          {t('seeMore')}
          <ArrowRight size={16} className="ml-2" aria-hidden />
        </Link>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {events.map((event, i) => (
          <ProgramCard key={event.id} event={event} hubs={hubs} index={i} />
        ))}
      </div>
    </Section>
  );
}

/* ─────────────────────────  Blog  ───────────────────────── */

export function BlogSection({ posts }: { posts: Post[] }) {
  const t = useTranslations('Landing');

  return (
    <Section tone="cream">
      <Eyebrow tone="orange-dark">{t('blog')}</Eyebrow>
      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        {posts.map((p, i) => (
          <motion.article key={p.id} {...revealStagger(i)}>
            <Link href={p.href} className="group block">
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-orange-100">
                <Image
                  src={p.image}
                  alt=""
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <p className="mt-4 text-[11px] font-medium uppercase tracking-eyebrow text-orange-800">
                {p.category}
              </p>
              <h3 className="mt-2 text-lg font-medium leading-snug text-navy">
                {p.title}
              </h3>
              <p className="mt-2 text-sm text-orange-900">{p.excerpt}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-orange-800">
                {t('readMore')}
                <ArrowRight size={14} aria-hidden />
              </span>
            </Link>
          </motion.article>
        ))}
      </div>
    </Section>
  );
}

/* ─────────────────────────  People  ───────────────────────── */

export function PeopleSection({ people }: { people: Person[] }) {
  const t = useTranslations('Landing');

  return (
    <Section tone="light">
      <Eyebrow>{t('people')}</Eyebrow>
      <div className="mt-10 grid grid-cols-2 gap-8 md:grid-cols-4">
        {people.map((p, i) => (
          <motion.div key={p.id} {...revealStagger(i)} className="text-center">
            <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-full bg-orange-50">
              <Image src={p.image} alt="" fill className="object-cover" />
            </div>
            <p className="mt-4 text-sm font-medium text-navy">{p.name}</p>
            <p className="text-xs text-navy/55">{p.role}</p>
          </motion.div>
        ))}
      </div>
    </Section>
  );
}

/* ─────────────────────────  Sponsors  ───────────────────────── */

function SponsorLogo({partner, decorative = false}: {partner: PublicPartner; decorative?: boolean}) {
  const frame = 'flex h-24 w-56 shrink-0 items-center justify-center rounded-lg border border-navy/10 bg-white px-6';
  const label = decorative ? '' : partner.name;
  const image = partner.logoUrl ? (
    canOptimize(partner.logoUrl) ? (
      <Image src={partner.logoUrl} alt={label} width={200} height={64} className="h-16 w-auto max-w-[12rem] object-contain" />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={partner.logoUrl} alt={label} className="h-16 w-auto max-w-[12rem] object-contain" />
    )
  ) : (
    <span className="text-sm font-medium tracking-wide text-navy/45">{partner.name}</span>
  );
  if (!partner.websiteUrl) return <div className={frame}>{image}</div>;
  return (
    <a
      href={partner.websiteUrl}
      className={frame}
      target="_blank"
      rel="noreferrer"
      tabIndex={decorative ? -1 : undefined}
    >
      {image}
    </a>
  );
}

export function SponsorsSection({partners}: {partners: PublicPartner[]}) {
  const t = useTranslations('Landing');
  if (!partners.length) return null;
  const logos = [...partners, ...partners];

  return (
    <Section tone="cream">
      <Eyebrow tone="orange-dark">{t('sponsors')}</Eyebrow>
      <div className="mt-10 overflow-hidden">
        <div className="animate-marquee flex w-max items-center gap-10">
          {logos.map((partner, i) => (
            <div key={`${partner.id}-${i}`} aria-hidden={i >= partners.length}>
              <SponsorLogo partner={partner} decorative={i >= partners.length} />
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ─────────────────────────  Goal  ───────────────────────── */

export function GoalSection({ live, goal }: { live: number; goal: number }) {
  const t = useTranslations('Landing');
  const pct = Math.round((live / goal) * 100);
  return (
    <Section tone="cyan">
      <Eyebrow tone="white">{t('goalEyebrow')}</Eyebrow>
      <h2 className="display mt-4 text-3xl text-white md:text-4xl">
        {t('goalTitle')}
      </h2>
      <div className="mt-10 h-1.5 overflow-hidden rounded-full bg-white/25">
        <motion.div
          className="h-full rounded-full bg-orange"
          initial={{ width: 0 }}
          whileInView={{ width: `${pct}%` }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
      <div className="mt-3 flex justify-between text-xs text-white/80">
        <span>{t('liveToday', {count: live})}</span>
        <span>{t('byYear', {count: goal})}</span>
      </div>
    </Section>
  );
}

/* ─────────────────────────  CTA  ───────────────────────── */

export function JoinSection() {
  const t = useTranslations('Landing');

  return (
    <section className="relative overflow-hidden text-white">
      <Image
        src="/lived/lagos-pack-run.jpg"
        alt=""
        fill
        sizes="100vw"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-orange/[0.86]" aria-hidden />

      <div className="relative mx-auto max-w-3xl px-6 py-24 text-center md:py-28">
        <h2 className={cn(anton.className, 'text-5xl uppercase leading-[0.92] text-[#140A04] md:text-7xl')}>
          {t('joinTitleOne')}
          <br />
          <span className="text-white">{t('joinTitleTwo')}</span>
        </h2>
        <p className="mt-5 text-lg font-semibold text-[#140A04] md:text-xl">
          {t('joinBody')}
        </p>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row sm:gap-4">
          <Link
            href="/register"
            className="inline-flex min-h-14 items-center justify-center rounded-full bg-[#140A04] px-10 text-base font-extrabold text-white transition-colors hover:bg-navy md:text-lg"
          >
            {t('becomeCityzen')}
          </Link>
          <Link
            href="/register?intent=host"
            className="inline-flex min-h-14 items-center justify-center rounded-full bg-white px-10 text-base font-extrabold text-[#140A04] transition-colors hover:bg-orange-50 md:text-lg"
          >
            {t('hostRun')}
          </Link>
        </div>
      </div>
    </section>
  );
}
