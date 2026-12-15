/* The public page for one hub: what its coordinators wrote (edited in the
   dashboard under "Hub page") plus live numbers, runs, people and stories.
   Sections with nothing in them are left out. */
import {ArrowUpRight, CalendarDays, Clock, MapPin, Radio} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {anton, sectionTitle} from '@/lib/fonts';
import {displayImageSrc} from '@/lib/blog';
import {formatReadings} from '@/lib/public-impact';
import {videoEmbedUrl, type HubPageData, type HubPageRun} from '@/lib/hub-page';
import type {InsightBriefOut} from '@/lib/api';
import {cn} from '@/lib/utils';
import {HubImage, PersonPhoto} from './HubImage';
import {INSIGHT_BRIEFS_ANCHOR, InsightBriefsSection} from './InsightBriefs';
import {RunLeadersGrid} from './RunLeadersGrid';

const WRAP = 'mx-auto max-w-6xl px-6 md:px-10';
const BAND = 'py-16 md:py-20';
const EYEBROW = 'text-xs font-semibold uppercase tracking-eyebrow';

function Heading({eyebrow, title, tone = 'light'}: {eyebrow: string; title: string; tone?: 'light' | 'cyan'}) {
  return (
    <div className="mb-10">
      <p className={cn(EYEBROW, tone === 'cyan' ? 'text-white/80' : 'text-orange-800')}>{eyebrow}</p>
      <h2 className={cn(sectionTitle, 'mt-2', tone === 'cyan' ? 'text-white' : 'text-navy')}>{title}</h2>
    </div>
  );
}

function formatDate(value: string | null, locale: string): string {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'}).format(date);
}

export async function HubPageView({
  page,
  locale,
  fallbackImage,
  fallbackHost,
  briefs = [],
}: {
  page: HubPageData;
  locale: string;
  fallbackImage: string;
  fallbackHost: string | null;
  briefs?: InsightBriefOut[];
}) {
  const [t, tBriefs] = await Promise.all([getTranslations('HubPage'), getTranslations('InsightBriefs')]);
  const {hub, content, counts} = page;
  const city = hub.city ?? hub.name ?? '';
  const place = [hub.city, hub.country].filter(Boolean).join(', ');
  const host = hub.hosting_organisation || fallbackHost;
  const heroImages = content.hero_images.length ? content.hero_images : [fallbackImage];
  const embed = videoEmbedUrl(content.video_url);
  const number = new Intl.NumberFormat(locale);

  const liveStats = [
    {value: number.format(counts.cityzens), label: t('countCityzens')},
    {value: number.format(counts.runs_held), label: t('countRuns')},
    {value: formatReadings(counts.air_readings), label: t('countReadings')},
  ];
  const partners = content.partners.filter((p) => p.kind === 'partner');
  const donors = content.partners.filter((p) => p.kind === 'donor');
  const hasAbout = content.mission || content.what_we_do || content.scope.length || content.themes.length || content.sdgs.length;
  const hasFind = content.address_lines.length || content.socials.length || content.radio_note || content.location_image;

  function RunRow({run, upcoming}: {run: HubPageRun; upcoming: boolean}) {
    const href = upcoming ? `/run/${run.public_slug}` : `/run_experience/${run.public_slug}`;
    const meta = upcoming
      ? [run.starting_time?.slice(0, 5), run.starting_location].filter(Boolean).join(' · ')
      : [
          t('participants', {count: run.participants}),
          run.distance_km ? t('km', {distance: number.format(run.distance_km)}) : null,
        ].filter(Boolean).join(' · ');
    return (
      <li className="flex items-center justify-between gap-4 rounded-2xl border border-navy/10 bg-white p-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-eyebrow text-cyan-700">
            <CalendarDays size={14} aria-hidden /> {formatDate(run.date, locale)}
          </p>
          <p className="mt-1 truncate font-semibold text-navy">{run.name ?? t('untitledRun')}</p>
          {meta ? (
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-navy/60">
              {upcoming ? <Clock size={13} aria-hidden /> : null}
              {meta}
            </p>
          ) : null}
        </div>
        <Link
          href={href}
          className={cn(
            'shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors',
            upcoming ? 'bg-orange text-[#1A0A02] hover:bg-orange-600 hover:text-white' : 'border border-navy/20 text-navy hover:bg-navy/5',
          )}
        >
          {upcoming ? t('joinRun') : t('seeRun')}
        </Link>
      </li>
    );
  }

  return (
    <>
      {/* Hero */}
      <section className="bg-cyan pb-16 pt-28 text-white md:pb-20 md:pt-32">
        <div className={cn(WRAP, 'grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]')}>
          <div>
            <Link href="/hubs" className="text-sm text-white/85 transition-colors hover:text-white">
              {t('back')}
            </Link>
            <p className={cn(EYEBROW, 'mt-6 text-white/85')}>{t('eyebrow', {place: place || city})}</p>
            <h1 className={cn(anton.className, 'mt-3 text-5xl uppercase leading-[0.95] md:text-6xl lg:text-[72px]')}>
              {content.tagline || hub.name}
            </h1>
            {content.intro ? <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/90">{content.intro}</p> : null}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="rounded-full bg-orange px-7 py-3.5 text-sm font-semibold text-[#1A0A02] transition-colors hover:bg-orange-600 hover:text-white">
                {t('join')} →
              </Link>
              <a href="#runs" className="rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-cyan-700 transition-colors hover:bg-cyan-50">
                {t('seeRuns')}
              </a>
              {briefs.length ? (
                <a href={`#${INSIGHT_BRIEFS_ANCHOR}`} className="rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-cyan-700 transition-colors hover:bg-cyan-50">
                  {tBriefs('eyebrow')}
                </a>
              ) : null}
            </div>
          </div>
          <div className="grid gap-3">
            <div className={cn('grid gap-3', heroImages.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
              {heroImages.slice(0, 2).map((src, index) => (
                <div key={src} className={cn('relative overflow-hidden rounded-2xl bg-cyan-600', heroImages.length > 1 ? 'aspect-[4/5]' : 'aspect-[4/3]', index === 1 && 'mt-8')}>
                  <HubImage src={src} priority={index === 0} sizes="(min-width: 1024px) 25vw, 50vw" />
                </div>
              ))}
            </div>
            {embed ? (
              <div className="relative aspect-video overflow-hidden rounded-2xl bg-navy">
                <iframe
                  src={embed}
                  title={t('videoTitle', {city})}
                  className="absolute inset-0 h-full w-full"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                />
              </div>
            ) : content.video_url ? (
              <a href={content.video_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-white underline underline-offset-4">
                {t('watchVideo')} <ArrowUpRight size={16} aria-hidden />
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* At a glance */}
      <section className={cn(BAND, 'bg-cyan-50')}>
        <div className={WRAP}>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <h2 className={cn(sectionTitle, 'text-navy')}>{t('glanceTitle')}</h2>
            <p className="text-sm text-navy/60">{t('glanceLive')}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {liveStats.map((stat) => (
              <div key={stat.label} className="rounded-2xl bg-white p-5">
                <dd className="text-3xl font-extrabold text-cyan-600 md:text-4xl">{stat.value}</dd>
                <dt className="mt-1 text-sm text-navy/70">{stat.label}</dt>
              </div>
            ))}
            {content.stats.map((stat) => (
              <div key={stat.label} className="rounded-2xl bg-white p-5">
                <dd className="text-3xl font-extrabold text-orange-800 md:text-4xl">{stat.value}</dd>
                <dt className="mt-1 text-sm text-navy/70">{stat.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Mission, what we do, scope, themes */}
      {hasAbout ? (
        <section className={cn(BAND, 'bg-white')}>
          <div className={cn(WRAP, 'space-y-12')}>
            {content.mission || content.what_we_do ? (
              <div className="grid gap-10 md:grid-cols-2">
                {content.mission ? (
                  <div>
                    <p className={cn(EYEBROW, 'text-orange-800')}>{t('mission')}</p>
                    <p className="mt-3 text-lg leading-relaxed text-navy/85">{content.mission}</p>
                  </div>
                ) : null}
                {content.what_we_do ? (
                  <div>
                    <p className={cn(EYEBROW, 'text-orange-800')}>{t('whatWeDo')}</p>
                    <p className="mt-3 text-lg leading-relaxed text-navy/85">{content.what_we_do}</p>
                  </div>
                ) : null}
              </div>
            ) : null}
            {content.scope.length ? (
              <div>
                <p className={cn(EYEBROW, 'text-orange-800')}>{t('scope')}</p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {content.scope.map((item) => (
                    <li key={item} className="rounded-full bg-cyan-50 px-4 py-2 text-sm font-medium text-cyan-700">{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {content.themes.length || content.sdgs.length ? (
              <div className="grid gap-10 md:grid-cols-2">
                {content.themes.length ? (
                  <div>
                    <p className={cn(EYEBROW, 'text-orange-800')}>{t('themes')}</p>
                    <ul className="mt-4 space-y-3">
                      {content.themes.map((theme) => (
                        <li key={theme.title} className="rounded-2xl border border-navy/10 p-4">
                          <p className="font-semibold text-navy">{theme.title}</p>
                          {theme.body ? <p className="mt-1 text-sm text-navy/65">{theme.body}</p> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {content.sdgs.length ? (
                  <div>
                    <p className={cn(EYEBROW, 'text-orange-800')}>{t('sdgs')}</p>
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {content.sdgs.map((goal) => (
                        <li key={goal} className="rounded-xl bg-navy px-3 py-2 text-sm font-bold text-white">{t('sdg', {number: goal})}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Main activities */}
      {content.activities.length ? (
        <section className={cn(BAND, 'bg-cyan-50')}>
          <div className={WRAP}>
            <Heading eyebrow={t('activitiesEyebrow')} title={t('activitiesTitle')} />
            <ol className="grid gap-4 md:grid-cols-2">
              {content.activities.map((activity, index) => (
                <li key={activity.title} className="rounded-2xl bg-white p-6">
                  <span className="text-sm font-bold text-orange-800">{String(index + 1).padStart(2, '0')}</span>
                  <h3 className="mt-2 text-xl font-bold text-navy">{activity.title}</h3>
                  {activity.body ? <p className="mt-2 leading-relaxed text-navy/70">{activity.body}</p> : null}
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      {/* Highlights */}
      {content.highlights.length ? (
        <section className={cn(BAND, 'bg-cyan text-white')}>
          <div className={WRAP}>
            <Heading eyebrow={t('highlightsEyebrow')} title={t('highlightsTitle')} tone="cyan" />
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {content.highlights.map((item) => (
                <li key={item.title} className="flex flex-col overflow-hidden rounded-2xl bg-white text-navy">
                  {item.image_url ? (
                    <div className="relative aspect-[4/3] bg-cyan-50">
                      <HubImage src={item.image_url} sizes="(min-width: 1024px) 25vw, 50vw" />
                    </div>
                  ) : null}
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-bold leading-snug">{item.title}</h3>
                    {item.body ? <p className="mt-2 flex-1 text-sm text-navy/70">{item.body}</p> : null}
                    {item.link_url ? (
                      <a href={item.link_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-cyan-700">
                        {t('learnMore')} <ArrowUpRight size={14} aria-hidden />
                      </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* Runs */}
      <section id="runs" className={cn(BAND, 'scroll-mt-20 bg-white')}>
        <div className={WRAP}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Heading eyebrow={t('runsEyebrow')} title={t('runsTitle', {city})} />
            <p className="mb-10 text-sm text-navy/60">{t('live')}</p>
          </div>
          <div className="grid gap-10 md:grid-cols-2">
            <div>
              <h3 className="mb-4 text-lg font-bold text-navy">{t('upcoming')}</h3>
              {page.upcoming_runs.length ? (
                <ul className="space-y-3">{page.upcoming_runs.map((run) => <RunRow key={run.id} run={run} upcoming />)}</ul>
              ) : (
                <p className="rounded-2xl bg-cyan-50 p-5 text-sm text-navy/70">{t('noUpcoming')}</p>
              )}
            </div>
            <div>
              <h3 className="mb-4 text-lg font-bold text-navy">{t('recent')}</h3>
              {page.recent_runs.length ? (
                <ul className="space-y-3">{page.recent_runs.map((run) => <RunRow key={run.id} run={run} upcoming={false} />)}</ul>
              ) : (
                <p className="rounded-2xl bg-cyan-50 p-5 text-sm text-navy/70">{t('noRecent')}</p>
              )}
            </div>
          </div>
          <Link href="/runs" className="mt-8 inline-block text-sm font-semibold text-cyan-700 hover:underline">
            {t('allRuns')}
          </Link>
        </div>
      </section>

      {/* Insight briefs: only when the hub has published some */}
      <InsightBriefsSection briefs={briefs} city={city} locale={locale} className="border-t border-navy/10 bg-white" />

      {/* People */}
      <section className={cn(BAND, 'bg-cyan-50')}>
        <div className={WRAP}>
          <Heading eyebrow={t('peopleEyebrow')} title={t('peopleTitle')} />
          {content.people_intro ? <p className="-mt-4 mb-10 max-w-3xl text-lg leading-relaxed text-navy/75">{content.people_intro}</p> : null}
          {page.coordinators.length ? (
            <>
              <h3 className="mb-4 text-lg font-bold text-navy">{t('coordinators')}</h3>
              <ul className="mb-12 grid gap-5 md:grid-cols-2">
                {page.coordinators.map((person) => (
                  <li key={person.id ?? person.name} className="flex gap-5 rounded-2xl bg-white p-5">
                    <PersonPhoto src={person.photo_url} initials={person.initials} className="h-24 w-24 text-2xl" />
                    <div>
                      <p className="text-lg font-bold text-navy">{person.name}</p>
                      <p className="text-xs font-semibold uppercase tracking-eyebrow text-cyan-700">{person.role}</p>
                      {person.bio ? <p className="mt-2 text-sm leading-relaxed text-navy/70">{person.bio}</p> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <h3 className="text-lg font-bold text-navy">{t('runLeaders')}</h3>
            <p className="text-sm text-navy/60">{t('live')}</p>
          </div>
          {page.run_leaders.length ? (
            <RunLeadersGrid
              people={page.run_leaders}
              labels={{showAll: t('showAll', {count: page.run_leaders.length}), showFewer: t('showFewer')}}
            />
          ) : (
            <p className="rounded-2xl bg-white p-5 text-sm text-navy/70">{t('noRunLeaders')}</p>
          )}
        </div>
      </section>

      {/* Stories */}
      <section className={cn(BAND, 'bg-white')}>
        <div className={WRAP}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Heading eyebrow={t('storiesEyebrow')} title={t('storiesTitle', {city})} />
            <Link href="/blog" className="mb-10 text-sm font-semibold text-cyan-700 hover:underline">{t('allStories')}</Link>
          </div>
          {page.stories.length ? (
            <ul className="grid gap-5 md:grid-cols-3">
              {page.stories.map((story) => (
                <li key={story.id}>
                  <Link href={`/blog/${story.slug}`} className="group block overflow-hidden rounded-2xl border border-navy/10">
                    <div className="relative aspect-[16/10] bg-gradient-to-br from-cyan-100 to-cyan-200">
                      {story.cover_url ? <HubImage src={displayImageSrc(story.cover_url)} sizes="(min-width: 768px) 33vw, 100vw" className="transition-transform duration-500 group-hover:scale-[1.03]" /> : null}
                    </div>
                    <div className="p-5">
                      <p className={cn(EYEBROW, 'text-orange-800')}>{t('blog')}</p>
                      <h3 className="mt-2 font-bold leading-snug text-navy">{story.title}</h3>
                      {story.summary ? <p className="mt-2 line-clamp-3 text-sm text-navy/70">{story.summary}</p> : null}
                      <p className="mt-3 text-sm font-semibold text-cyan-700">{t('readStory')}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-cyan-50 p-5 text-sm text-navy/70">
              {t('noStories')}{' '}
              <Link href="/dashboard/blog" className="font-semibold text-cyan-700 hover:underline">{t('writeStory')}</Link>
            </p>
          )}
        </div>
      </section>

      {/* Partners and donors */}
      {content.partners.length ? (
        <section className={cn(BAND, 'bg-cyan-50')}>
          <div className={WRAP}>
            <Heading eyebrow={t('partnersEyebrow')} title={t('partnersTitle')} />
            {[{label: t('partners'), items: partners}, {label: t('donors'), items: donors}]
              .filter((group) => group.items.length)
              .map((group) => (
                <div key={group.label} className="mb-8">
                  <h3 className="mb-4 text-sm font-semibold uppercase tracking-eyebrow text-navy/60">{group.label}</h3>
                  <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                    {group.items.map((partner) => {
                      const inner = partner.logo_url ? (
                        <div className="relative h-16 w-full">
                          <HubImage src={partner.logo_url} alt={partner.name} fit="contain" sizes="200px" />
                        </div>
                      ) : (
                        <span className="text-center text-sm font-semibold text-navy">{partner.name}</span>
                      );
                      return (
                        <li key={partner.name} className="flex h-28 items-center justify-center rounded-2xl bg-white p-4">
                          {partner.url ? (
                            <a href={partner.url} target="_blank" rel="noreferrer" className="flex h-full w-full items-center justify-center" aria-label={partner.name}>
                              {inner}
                            </a>
                          ) : inner}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
          </div>
        </section>
      ) : null}

      {/* Where to find us */}
      {hasFind ? (
        <section className={cn(BAND, 'bg-white')}>
          <div className={cn(WRAP, 'grid items-center gap-10 md:grid-cols-2')}>
            <div>
              <Heading eyebrow={t('findEyebrow')} title={host ? t('findTitle', {host}) : t('findTitleNoHost')} />
              {content.address_lines.length ? (
                <address className="-mt-4 flex gap-3 not-italic leading-relaxed text-navy/80">
                  <MapPin className="mt-1 shrink-0 text-orange-800" size={18} aria-hidden />
                  <span>
                    {content.address_lines.map((line) => (
                      <span key={line} className="block">{line}</span>
                    ))}
                    {content.map_url ? (
                      <a href={content.map_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-cyan-700 hover:underline">
                        {t('openMap')}
                      </a>
                    ) : null}
                  </span>
                </address>
              ) : null}
              {content.socials.length ? (
                <ul className="mt-6 flex flex-wrap gap-2">
                  {content.socials.map((social) => (
                    <li key={social.url}>
                      <a href={social.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-navy/15 px-4 py-2 text-sm font-medium text-navy transition-colors hover:bg-cyan-50">
                        {social.label} <ArrowUpRight size={14} aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              {content.radio_note ? (
                <p className="mt-6 flex items-center gap-2 text-sm text-navy/70">
                  <Radio size={16} className="text-orange-800" aria-hidden /> {content.radio_note}
                </p>
              ) : null}
            </div>
            {content.location_image ? (
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-cyan-50">
                <HubImage src={content.location_image} sizes="(min-width: 768px) 50vw, 100vw" />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Call to action */}
      <section className="relative overflow-hidden bg-orange py-16 text-[#1A0A02] md:py-20">
        {content.cta_image ? (
          <div className="absolute inset-0 opacity-20 mix-blend-multiply">
            <HubImage src={content.cta_image} sizes="100vw" />
          </div>
        ) : null}
        <div className={cn(WRAP, 'relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between')}>
          <div>
            <h2 className={cn(anton.className, 'text-4xl uppercase leading-none md:text-5xl')}>{t('ctaTitle', {city})}</h2>
            <p className="mt-3 max-w-xl text-lg">{t('ctaBody', {city})}</p>
          </div>
          <Link href="/register" className="shrink-0 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-orange-800 transition-colors hover:bg-orange-50">
            {t('ctaButton')}
          </Link>
        </div>
      </section>
    </>
  );
}
