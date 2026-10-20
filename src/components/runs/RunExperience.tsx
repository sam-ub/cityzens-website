import Image from 'next/image';
import {useLocale, useTranslations} from 'next-intl';
import {ArrowDown, ArrowRight, ArrowUpRight} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {anton, sectionTitle, sectionTitleSm} from '@/lib/fonts';
import {FALLBACK_IMAGE, RunCard, canOptimize} from '@/components/runs/RunCard';
import {RunPhotoWall} from '@/components/runs/RunPhotoWall';
import {TiltedPhotoWall} from '@/components/ui/TiltedPhotoWall';
import {ROUTE_H, ROUTE_W} from '@/lib/run-experience';
import type {RoutePoint, RunAir, RunExperienceData, TagBar} from '@/lib/run-experience';

/* Public page for one completed run: what it was, the route and the air
   along it, the photos and notes Cityzens logged, and the way into the
   run's full data in the portal. */

const SKYLINE = "bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x";
const EYEBROW = 'font-mono text-xs font-bold uppercase tracking-eyebrow md:text-[13px]';
const WALL_MIN = 8;
const PM_COLOURS = ['#FDE2C8', '#FDB07A', '#FF7A33', '#D9480F'] as const;
const PM_RADIUS = [5, 6, 7, 9] as const;

/** "Pumzi ya Jiji: Kamukunji Run" reads better as two lines; short names split after the first word. */
function splitTitle(name: string): [string, string | null] {
  const cut = /\s*[:–—|]\s+|\s+-\s+/.exec(name);
  if (cut && cut.index > 0) {
    const rest = name.slice(cut.index + cut[0].length).trim();
    if (rest) return [name.slice(0, cut.index).trim(), rest];
  }
  const words = name.split(/\s+/);
  if (words.length >= 2 && words.length <= 4) return [words[0], words.slice(1).join(' ')];
  return [name, null];
}

function pct(point: RoutePoint) {
  return {left: `${(point.x / ROUTE_W) * 100}%`, top: `${(point.y / ROUTE_H) * 100}%`};
}

function RouteMap({air, distanceKm}: {air: RunAir; distanceKm: number | null}) {
  const t = useTranslations('RunExperience');
  const chip = [
    distanceKm ? `${distanceKm} km` : null,
    air.durationMin ? t('minutes', {count: air.durationMin}) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const tag = 'absolute whitespace-nowrap rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase md:text-xs';

  return (
    <div className="relative aspect-[832/520] w-full overflow-hidden rounded-3xl bg-[#0E1E4F]">
      <svg viewBox={`0 0 ${ROUTE_W} ${ROUTE_H}`} className="absolute inset-0 h-full w-full" role="img" aria-label={t('mapAlt')}>
        <g stroke="rgba(255,255,255,0.08)" strokeWidth="2" fill="none">
          <path d="M0 80 L832 120" />
          <path d="M0 200 L832 220" />
          <path d="M0 330 L832 300" />
          <path d="M0 450 L832 420" />
          <path d="M110 0 L150 520" />
          <path d="M290 0 L310 520" />
          <path d="M480 0 L460 520" />
          <path d="M660 0 L640 520" />
        </g>
        {air.dots.map((dot, i) => (
          <circle key={i} cx={dot.x} cy={dot.y} r={PM_RADIUS[dot.level]} fill={PM_COLOURS[dot.level]} fillOpacity={0.85} />
        ))}
        {air.line.length > 1 ? (
          <polyline
            className="cz-rx-route"
            points={air.line.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="2.5"
            strokeDasharray="4 8"
            strokeLinejoin="round"
          />
        ) : null}
      </svg>

      {air.start ? (
        <span className={cn(tag, 'translate-x-[-50%] translate-y-[10px] bg-white text-navy')} style={pct(air.start)}>
          {t('start')}
        </span>
      ) : null}
      {air.finish ? (
        <span className={cn(tag, 'translate-x-[-50%] translate-y-[calc(-100%-10px)] bg-white text-navy')} style={pct(air.finish)}>
          {t('finish')}
        </span>
      ) : null}
      {air.peak ? (
        <span className={cn(tag, 'translate-x-[14px] translate-y-[-50%] bg-orange text-[#1A0A02]')} style={pct(air.peak)}>
          {t('peak', {value: air.max})}
          {air.peakTime ? ` · ${air.peakTime}` : ''}
        </span>
      ) : null}

      {chip ? (
        <div className="absolute left-3 top-3 rounded-lg bg-white/15 px-3 py-2 font-mono text-[11px] font-bold uppercase text-white md:left-5 md:top-5 md:text-xs">
          {chip}
        </div>
      ) : null}
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5 font-mono text-[10px] text-white md:bottom-5 md:right-5 md:gap-2 md:text-xs">
        <span>{t('legend')}</span>
        <div className="flex gap-[3px]">
          {PM_COLOURS.map((colour) => (
            <div key={colour} className="h-2.5 w-6 md:w-[30px]" style={{background: colour}} />
          ))}
        </div>
        <div className="flex justify-between">
          <span>{t('low')}</span>
          <span>{t('high')}</span>
        </div>
      </div>
    </div>
  );
}

function TagBars({title, bars, tone}: {title: string; bars: TagBar[]; tone: 'good' | 'bad'}) {
  const t = useTranslations('RunExperience');
  const good = tone === 'good';
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-white p-6 md:p-8">
      <div className="flex items-center gap-2.5">
        <span className={cn('h-3 w-3 rounded-full', good ? 'bg-[#1FA35C]' : 'bg-[#D9480F]')} aria-hidden />
        <h3 className="text-xl font-extrabold text-navy">{title}</h3>
      </div>
      {bars.length ? (
        bars.map((bar) => (
          <div key={bar.label} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-4 text-[15px] font-bold text-navy">
              <span>{bar.label}</span>
              <span className="font-mono">{bar.count}</span>
            </div>
            <div className={cn('h-2.5 rounded-full', good ? 'bg-[#E6F6EC]' : 'bg-[#FDEFE7]')}>
              <div
                className={cn('h-2.5 rounded-full', good ? 'bg-[#1FA35C]' : 'bg-[#D9480F]')}
                style={{width: `${Math.max(bar.pct, 4)}%`}}
              />
            </div>
          </div>
        ))
      ) : (
        <p className="text-sm text-ink-body">{t('noneLogged')}</p>
      )}
    </div>
  );
}

export function RunExperience({data}: {data: RunExperienceData}) {
  const t = useTranslations('RunExperience');
  const locale = useLocale();
  const {run, air, photos, positive, negative, moreRuns, hubName, tools} = data;

  const dataHref = `/data?run=${run.id}`;
  const image = run.image ?? FALLBACK_IMAGE;
  const [titleOne, titleTwo] = splitTitle(run.name);
  const titleSize =
    run.name.length <= 24
      ? 'text-5xl md:text-7xl lg:text-[88px]'
      : run.name.length <= 48
        ? 'text-[40px] md:text-6xl lg:text-[72px]'
        : 'text-4xl md:text-5xl lg:text-[56px]';

  const dateLabel = run.date
    ? new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'short', year: 'numeric'}).format(
        new Date(`${run.date}T12:00:00`),
      )
    : null;
  const meta = [dateLabel, run.time, run.location].filter(Boolean).join(' · ');
  const number = new Intl.NumberFormat(locale);

  const glance = [
    run.participantCount > 0 ? {value: number.format(run.participantCount), label: t('statRan')} : null,
    run.distanceKm ? {value: `${run.distanceKm} km`, label: t('statDistance')} : null,
    air ? {value: String(air.avg), label: t('statPm')} : null,
    data.observationCount > 0 ? {value: number.format(data.observationCount), label: t('statObs')} : null,
  ].filter((item): item is {value: string; label: string} => Boolean(item));

  const hasPhotos = photos.length > 0;
  // Enough photos to fill the drifting wall without obvious repeats; fewer sit as still tiles.
  const wallMode = photos.length >= WALL_MIN;
  const photoLabels = {
    seeAll: t('seeAll', {count: photos.length}),
    showMore: t('showMore'),
    hide: t('hide'),
    photoAlt: t('photoAlt'),
  };
  const hasTags = positive.length > 0 || negative.length > 0;

  return (
    <main className="overflow-x-clip">
      <style>{`
        @keyframes cz-rx-dash { to { stroke-dashoffset: -120; } }
        .cz-rx-route { animation: cz-rx-dash 4s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .cz-rx-route { animation: none; } }
      `}</style>

      {/* ───── Hero ───── */}
      <section className="relative isolate overflow-hidden bg-neutral-950 text-white">
        {canOptimize(image) ? (
          <Image src={image} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        )}
        <div aria-hidden className="absolute inset-0 -z-10 bg-black/45 lg:bg-transparent lg:bg-gradient-to-r lg:from-black/85 lg:via-black/50 lg:to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-black/70 to-transparent" />
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-36 bg-gradient-to-b from-black/55 to-transparent" />

        <div className="mx-auto max-w-[1440px] px-4 pb-36 pt-28 md:px-8 md:pb-44 lg:px-20 lg:pt-32">
          <nav aria-label={t('breadcrumb')} className="font-mono text-xs text-white/80 md:text-[13px]">
            <Link href="/runs" className="hover:text-cyan">{t('runs')}</Link>
            <span className="mx-2 text-cyan">/</span>
            <span aria-current="page">{run.name}</span>
          </nav>

          <div className="mt-10 grid gap-10 lg:mt-20 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-cyan px-3 py-1.5 font-mono text-xs font-bold text-[#04121C]">
                  {t('completed')}
                </span>
                {meta ? <span className={cn(EYEBROW, 'text-orange')}>{meta}</span> : null}
              </div>
              <h1 className={cn(anton.className, 'mt-4 uppercase', titleSize, 'leading-[0.9]')}>
                {titleOne}
                {titleTwo ? (
                  <>
                    <br />
                    <span className="text-cyan">{titleTwo}</span>
                  </>
                ) : null}
              </h1>
              {run.summary ? (
                <p className="mt-5 line-clamp-4 max-w-xl text-base leading-relaxed text-white/90 md:text-lg">{run.summary}</p>
              ) : null}
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link
                  href={dataHref}
                  className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-orange px-7 text-base font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600"
                >
                  {t('viewData')}
                  <ArrowUpRight size={17} aria-hidden />
                </Link>
                {hasPhotos ? (
                  <a
                    href="#lived-experiences"
                    className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full border-2 border-white/75 bg-white/10 px-7 text-base font-bold backdrop-blur-sm transition-colors hover:bg-white/20"
                  >
                    {t('seeLived')}
                    <ArrowDown size={17} aria-hidden />
                  </a>
                ) : null}
              </div>
            </div>

            {glance.length ? (
              <div className="rounded-2xl bg-cyan/95 p-6 text-[#04121C]">
                <p className={cn(EYEBROW, 'text-navy')}>{t('glance')}</p>
                <dl className="mt-4 grid grid-cols-2 gap-5">
                  {glance.map((item) => (
                    <div key={item.label} className="flex flex-col-reverse">
                      <dt className="text-[13px] font-semibold">{item.label}</dt>
                      <dd className={cn(anton.className, 'text-[42px] leading-none text-navy')}>{item.value}</dd>
                    </div>
                  ))}
                </dl>
                {hubName ? (
                  <p className="mt-4 border-t-2 border-navy pt-3.5 font-mono text-xs font-bold">{hubName}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div aria-hidden className={cn('absolute inset-x-0 bottom-0 h-20 md:h-[110px]', SKYLINE)} />
      </section>

      {/* ───── Route + air ───── */}
      {air ? (
        <section id="route" className="bg-white py-16 md:py-24">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-9 px-4 md:px-8 lg:px-20">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-10">
              <div>
                <p className={cn(EYEBROW, 'text-cyan-600')}>{t('routeEyebrow')}</p>
                <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
                  {t('routeTitleOne')}
                  <br />
                  <span className="text-cyan">{t('routeTitleTwo')}</span>
                </h2>
              </div>
              <Link
                href={dataHref}
                className="inline-flex min-h-[52px] items-center gap-2 self-start rounded-full bg-navy px-6 font-extrabold text-white transition-colors hover:bg-navy-700 md:self-auto"
              >
                {t('openPortal')}
                <ArrowUpRight size={17} aria-hidden />
              </Link>
            </div>

            <div className={cn('grid gap-7', air.dots.length ? 'lg:grid-cols-[minmax(0,1fr)_420px]' : '')}>
              {air.dots.length ? <RouteMap air={air} distanceKm={run.distanceKm} /> : null}
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-col gap-1.5 rounded-[20px] bg-cyan p-6 text-[#04121C]">
                  <span className={cn(EYEBROW, 'text-navy')}>{t('avgPm')}</span>
                  <div className="flex items-baseline gap-2">
                    <span className={cn(anton.className, 'text-[88px] leading-none text-navy')}>{air.avg}</span>
                    <span className="text-lg font-bold">µg/m³</span>
                  </div>
                  {air.band ? (
                    <span className="self-start rounded-full bg-navy px-3 py-1.5 font-mono text-xs font-bold text-white">
                      {air.band}
                    </span>
                  ) : null}
                </div>
                <dl className="grid grid-cols-2 gap-3.5">
                  {[
                    {value: number.format(air.max), label: t('highest')},
                    {value: number.format(air.min), label: t('lowest')},
                    {value: number.format(air.readings), label: t('readings')},
                    {value: number.format(air.sensors), label: t('sensors')},
                  ].map((item) => (
                    <div key={item.label} className="flex flex-col-reverse gap-0.5 rounded-[18px] bg-cyan-50 p-[18px]">
                      <dt className="text-[13px] text-ink-body">{item.label}</dt>
                      <dd className={cn(anton.className, 'text-[38px] leading-none text-navy')}>{item.value}</dd>
                    </div>
                  ))}
                </dl>
                {tools.length ? (
                  <div className="flex flex-col gap-2 rounded-[18px] border-2 border-[#CFEBFA] p-[18px]">
                    <span className="text-xs font-semibold text-ink-body">{t('tools')}</span>
                    <div className="flex flex-wrap gap-2">
                      {tools.map((tool) => (
                        <span key={tool} className="rounded-full bg-cyan-50 px-3 py-1.5 text-sm font-bold text-navy">{tool}</span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* ───── Lived experiences ───── */}
      {hasPhotos && wallMode ? (
        <section id="lived-experiences" className="scroll-mt-20 bg-orange text-[#140A04]">
          <div className="relative overflow-hidden">
            <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
              <div className="relative z-10 flex flex-col gap-4 pb-10 pt-16 md:pt-20 lg:min-h-[760px] lg:w-[480px] lg:justify-center lg:py-24">
                <p className="font-mono text-xs font-bold uppercase tracking-eyebrow md:text-sm">{t('livedEyebrow')}</p>
                <h2 className={cn(anton.className, 'text-[52px] uppercase md:text-7xl lg:text-[80px]', 'leading-[0.92]')}>
                  {t('livedTitleOne', {place: data.place ?? t('livedPlaceFallback')})}{' '}
                  <span className="text-white">{t('livedTitleTwo')}</span>
                </h2>
                <p className="mt-2 max-w-md text-base font-medium leading-relaxed md:text-lg">{t('livedBody')}</p>
              </div>
            </div>
            <TiltedPhotoWall
              items={photos.slice(0, 20).map((photo) => ({
                kind: 'photo' as const,
                id: photo.id,
                src: photo.src,
                alt: t('photoAlt'),
                title: photo.note || photo.tags[0]?.label,
                optimize: false,
              }))}
            />
          </div>
          <div className="mx-auto max-w-[1440px] px-4 pb-16 pt-8 md:px-8 md:pb-20 lg:px-20">
            <RunPhotoWall wall photos={photos} labels={photoLabels} />
          </div>
        </section>
      ) : hasPhotos ? (
        <section id="lived-experiences" className="flex scroll-mt-20 flex-col gap-10 bg-orange py-16 text-[#140A04] md:gap-12 md:py-24">
          <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 md:flex-row md:items-end md:justify-between md:gap-12 md:px-8 lg:px-20">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-eyebrow md:text-sm">{t('livedEyebrow')}</p>
              <h2 className={cn(anton.className, 'mt-2 text-[52px] uppercase md:text-7xl lg:text-[80px]', 'leading-[0.9]')}>
                {t('livedTitleOne', {place: data.place ?? t('livedPlaceFallback')})}
                <br />
                <span className="text-white">{t('livedTitleTwo')}</span>
              </h2>
            </div>
            <p className="max-w-sm text-base font-medium leading-relaxed md:pb-2 md:text-lg">{t('livedBody')}</p>
          </div>
          <RunPhotoWall photos={photos} labels={photoLabels} />
        </section>
      ) : null}

      {/* ───── What Cityzens noticed ───── */}
      {hasTags ? (
        <section className="bg-cyan-50 py-16 md:py-24">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-9 px-4 md:px-8 lg:px-20">
            <div>
              <p className={cn(EYEBROW, 'text-cyan-600')}>{t('noticedEyebrow')}</p>
              <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
                {t('noticedTitleOne')}
                <br />
                <span className="text-cyan">{t('noticedTitleTwo')}</span>
              </h2>
            </div>
            <div className="grid gap-7 md:grid-cols-2">
              <TagBars title={t('working')} bars={positive} tone="good" />
              <TagBars title={t('fixing')} bars={negative} tone="bad" />
            </div>
            <p className="font-mono text-xs text-ink-body">{t('noticedNote')}</p>
          </div>
        </section>
      ) : null}

      {/* ───── Run by ───── */}
      {hubName ? (
        <section className="bg-white py-14 md:py-20">
          <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
            <Link
              href="/hubs"
              className="flex flex-col gap-2 rounded-3xl bg-cyan-50 p-7 transition-shadow hover:shadow-lg md:flex-row md:items-end md:justify-between md:gap-10 md:p-9"
            >
              <div className="flex flex-col gap-2">
                <span className={cn(EYEBROW, 'text-cyan-600')}>{t('runBy')}</span>
                <span className={cn(sectionTitleSm, 'text-navy')}>{hubName}</span>
                <span className="max-w-xl text-base leading-relaxed text-ink-body">{t('hubBody')}</span>
              </div>
              <span className="mt-2 inline-flex shrink-0 items-center gap-2 font-extrabold text-cyan-600">
                {t('visitHubs')}
                <ArrowRight size={16} aria-hidden />
              </span>
            </Link>
          </div>
        </section>
      ) : null}

      {/* ───── Data band ───── */}
      <section id="evidence" className="bg-cyan pt-16 text-[#04121C] md:pt-20">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-4 md:flex-row md:items-end md:justify-between md:gap-10 md:px-8 lg:px-20">
          <div>
            <p className={cn(EYEBROW, 'text-navy')}>{t('evidenceEyebrow')}</p>
            <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
              {t('evidenceTitleOne')}
              <br />
              <span className="text-white">{t('evidenceTitleTwo')}</span>
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed md:text-[17px]">{t('evidenceBody')}</p>
          </div>
          <Link
            href={dataHref}
            className="inline-flex min-h-[60px] shrink-0 items-center gap-2 self-start rounded-full bg-navy px-8 text-lg font-extrabold text-white transition-colors hover:bg-navy-700 md:self-auto"
          >
            {t('viewRunData')}
            <ArrowUpRight size={18} aria-hidden />
          </Link>
        </div>
        <div aria-hidden className={cn('mt-10 h-24 md:h-[130px]', SKYLINE)} />
      </section>

      {/* ───── More runs ───── */}
      {moreRuns.length ? (
        <section className="bg-white py-16 md:py-24">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-4 md:px-8 lg:px-20">
            <div className="flex items-end justify-between gap-6">
              <h2 className={cn(sectionTitle, 'text-navy')}>{t('moreRuns')}</h2>
              <Link href="/runs" className="inline-flex shrink-0 items-center gap-2 font-extrabold text-cyan-600 hover:text-navy">
                {t('allRuns')}
                <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {moreRuns.map((item) => (
                <RunCard key={item.id} run={item} />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
