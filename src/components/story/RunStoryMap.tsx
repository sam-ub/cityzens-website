'use client';

import dynamic from 'next/dynamic';
import {memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {ArrowLeft, ChevronLeft, ChevronRight, Download, Expand, Loader2, Minimize, Pause, Play, Repeat, X} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {apiFetch, isApiError, RUNS, type RunStoryOut} from '@/lib/api';
import {anton} from '@/lib/fonts';
import {PM25_BANDS, pm25Band} from '@/lib/aqi';
import {HEAT_BANDS, HEAT_EXTREME_CAUTION, HEAT_INDEX_NOTE, heatBand} from '@/lib/heat-index';
import {reversePlaceName} from '@/lib/maps/reverse-geocode';
import {loadCompareRun, WHO_PM25_24H, type CompareRunData} from '@/lib/runs/compare-data';
import type {Hotspot} from '@/lib/runs/hotspots';
import {clock, kmText} from '@/lib/runs/report-analysis';
import {
  airVerdict,
  hotspotWho,
  hotspotNameKey,
  storyHotspots,
  walkHeatText,
  walkWhoText,
  buildStory,
  CHAPTER_LABEL,
  FOLLOW_MS,
  followTime,
  HOTSPOT_PHOTO_MS,
  obsKey,
  ROUTE_DRAW_MS,
  routeIndexAt,
  SAW_PHOTO_MS,
  STORY_OBS_RADIUS_M,
  type Story,
  type StoryAir,
  type StoryHeat,
  type StoryMeasure,
  type StoryObservation,
  type StoryPhoto,
  type StorySlide,
} from '@/lib/runs/story';
import {cn} from '@/lib/utils';
import type {Insets, MapMode} from './StoryMapCanvas';
import './story-map.css';

const StoryMapCanvas = dynamic(() => import('./StoryMapCanvas').then((m) => m.StoryMapCanvas), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[#eef1f4]" />,
});

/* The lived-experience story map as a slideshow. Autoplay is off until someone
   presses it; then it loops, for leaving on screen before a presentation. */

const TICK_MS = 100;
/** Slide animations stop counting after this; nothing on a slide runs longer. */
const MAX_T = 60_000;
/** Controls fade out after this long without the mouse moving. */
const IDLE_MS = 3000;
const WIDE = 900;

const EYEBROW = 'text-[11px] font-bold uppercase tracking-[0.16em] md:text-xs';

type LoadState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'blocked'; story: RunStoryOut}
  | {status: 'ready'; story: RunStoryOut; data: CompareRunData};

const MAP_SLIDES = new Set<StorySlide['kind']>(['route', 'follow', 'hotspot']);

const kindLabel = (o: StoryObservation) => (o.kind === 'positive' ? 'Positive' : o.kind === 'negative' ? 'Negative' : 'Observation');

/* ---------- small pieces ---------- */

function Scrim({strong = false}: {strong?: boolean}) {
  return (
    <div
      aria-hidden
      className="absolute inset-0"
      style={{
        background: strong
          ? 'linear-gradient(180deg,rgba(13,79,108,.35) 0%,rgba(13,79,108,0) 26%,rgba(13,79,108,.15) 46%,rgba(13,79,108,.92) 100%)'
          : 'linear-gradient(180deg,rgba(13,79,108,.35) 0%,rgba(13,79,108,0) 22%,rgba(13,79,108,0) 52%,rgba(13,79,108,.85) 100%)',
      }}
    />
  );
}

/** A full-screen photo. Portrait photos sit on a blurred copy of themselves. */
function FullPhoto({photo, position = '50% 40%'}: {photo: StoryPhoto; position?: string}) {
  const [portrait, setPortrait] = useState(false);
  return (
    <>
      {portrait ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.src} alt="" aria-hidden className="absolute inset-[-40px] h-[calc(100%+80px)] w-[calc(100%+80px)] object-cover blur-2xl brightness-50" />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.src}
        alt={photo.caption ?? ''}
        onLoad={(event) => setPortrait(event.currentTarget.naturalHeight > event.currentTarget.naturalWidth * 1.05)}
        className={cn('sp-kb absolute inset-0 h-full w-full', portrait ? 'object-contain' : 'object-cover')}
        style={{objectPosition: position}}
      />
    </>
  );
}

function Legend({dark = false}: {dark?: boolean}) {
  return (
    <div className="flex flex-wrap gap-x-3.5 gap-y-1.5">
      {PM25_BANDS.slice(0, 5).map((band) => (
        <span key={band.label} className={cn('inline-flex items-center gap-1.5 text-[11.5px]', dark ? 'text-white/80' : 'text-navy/75')}>
          <span className="h-[5px] w-4 rounded-full" style={{background: band.color}} aria-hidden />
          {band.label === 'Unhealthy for Sensitive Groups' ? 'Sensitive groups' : band.label}
        </span>
      ))}
    </div>
  );
}

function Chip({children, bg, fg}: {children: ReactNode; bg: string; fg: string}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold" style={{background: bg, color: fg}}>
      {children}
    </span>
  );
}

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** PM2.5 over the run, drawn up to `time`, with a cursor at `time`. */
function FollowChart({
  air,
  heat = null,
  hotspots,
  from,
  to,
  time,
  height,
}: {
  air: StoryAir;
  /** When given, the chart shows the heat index instead of PM2.5. */
  heat?: StoryHeat | null;
  hotspots: Hotspot[];
  from: number;
  to: number;
  time: number;
  height: number;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const W = Math.max(200, width);
  const H = height;
  const pad = {l: 40, r: 16, t: 30, b: 26};
  const series = heat ? heat.series : air.series;
  // PM2.5 from zero; the heat index around its own range, with the Extreme caution line in view.
  const values = series.map((p) => p.v);
  const vmin = heat ? Math.floor(Math.min(HEAT_EXTREME_CAUTION - 2, ...values) - 1) : 0;
  const vmax = heat
    ? Math.ceil(Math.max(HEAT_EXTREME_CAUTION + 1, ...values) + 1)
    : Math.max(WHO_PM25_24H * 2.5, ...values) * 1.08;
  const ref0 = heat ? HEAT_EXTREME_CAUTION : WHO_PM25_24H;
  const x = (t: number) => pad.l + ((t - from) / Math.max(1, to - from)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (Math.min(Math.max(v, vmin), vmax) - vmin) / (vmax - vmin)) * (H - pad.t - pad.b);
  const all = series.map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const played = series.filter((p) => p.t <= time);
  const playedLine = played.map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = played[played.length - 1]?.v ?? series[0]?.v ?? 0;
  const ticks = [0, 0.33, 0.66, 1].map((f) => from + f * (to - from));
  return (
    <div ref={ref} className="w-full">
      {width ? (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${heat ? 'Heat index' : 'PM2.5'} over the walk, drawn as the dot moves`}>
          <text x={pad.l} y={18} fontSize="12.5" fontWeight="700" fill="#011343">
            {heat
              ? `Heat index (feels like, °C), ${heat.loggers} heat logger${heat.loggers === 1 ? '' : 's'}, one-minute medians`
              : `PM2.5, all ${air.sensors} sensor${air.sensors === 1 ? '' : 's'}, one-minute medians`}
          </text>
          {(heat ? [vmin, Math.round((vmin + vmax) / 2)] : [0, Math.round(vmax / 2)]).map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#011343" strokeOpacity="0.07" />
              <text x={pad.l - 7} y={y(v) + 4} textAnchor="end" fontSize="10.5" fill="#011343" fillOpacity="0.5">
                {v}
              </text>
            </g>
          ))}
          {hotspots.map((h) => (
            <g key={h.rank}>
              <rect x={x(h.windowStart)} y={pad.t} width={Math.max(2, x(h.windowEnd) - x(h.windowStart))} height={H - pad.t - pad.b} fill="#DC3B2A" fillOpacity="0.09" />
              <text x={x(h.windowStart) + 3} y={pad.t + 11} fontSize="10" fontWeight="700" fill="#A52A1C">
                {h.rank}
              </text>
            </g>
          ))}
          <polyline points={all} fill="none" stroke="#011343" strokeOpacity="0.15" strokeWidth="2" strokeLinejoin="round" />
          {playedLine ? <polyline points={playedLine} fill="none" stroke="#F3722E" strokeWidth="2.6" strokeLinejoin="round" /> : null}
          <line x1={pad.l} x2={W - pad.r} y1={y(ref0)} y2={y(ref0)} stroke="#011343" strokeDasharray="4 4" />
          <text x={W - pad.r} y={y(ref0) - 6} textAnchor="end" fontSize="10.5" fontWeight="700" fill="#011343">
            {heat ? `Extreme caution · ${HEAT_EXTREME_CAUTION} °C` : `WHO daily guideline · ${WHO_PM25_24H}`}
          </text>
          <line x1={x(time)} x2={x(time)} y1={pad.t} y2={H - pad.b} stroke="#011343" strokeWidth="1.5" />
          <circle cx={x(time)} cy={y(last)} r="5.5" fill="#F3722E" stroke="#fff" strokeWidth="2" />
          {ticks.map((t, i) => (
            <text key={t} x={x(t)} y={H - 8} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} fontSize="11" fill="#011343" fillOpacity="0.55">
              {clock(t)}
            </text>
          ))}
        </svg>
      ) : (
        <div style={{height: H}} />
      )}
    </div>
  );
}

/* ---------- heat ---------- */

/** "Data at a glance" following the heat: the feels-like reading at the dot. */
function HeatFollow({
  story,
  t,
  wide,
  hotspotNames,
  onMeasure,
}: {
  story: Story;
  t: number;
  wide: boolean;
  hotspotNames: Record<number, string | null>;
  onMeasure: (measure: StoryMeasure) => void;
}) {
  const {air, follow, heat} = story;
  if (!air || !follow || !heat) return null;
  const time = followTime(follow, Math.min(1, t / FOLLOW_MS));
  const p = story.route[routeIndexAt(story.route, time)];
  const hi = p?.hi ?? null;
  const band = hi == null ? null : heatBand(hi);
  const inHotspot = story.heatHotspots.find((h) => time >= h.windowStart && time <= h.windowEnd);
  const hot = heat.minutes.slice(2).reduce((sum, m) => sum + m, 0);
  const name = inHotspot ? hotspotNames[hotspotNameKey('heat', inHotspot.rank)] : null;
  return (
    <>
      {inHotspot ? (
        <div className="sp-pop absolute left-4 top-20 flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_14px_30px_-10px_rgba(1,19,67,0.4)] md:left-[440px] md:top-24">
          <span className={cn(anton.className, 'text-3xl text-[#DC3B2A]')}>+{inHotspot.ratio.toFixed(1)}°</span>
          <span className="text-sm leading-snug text-navy">
            <b>
              Heat hotspot {inHotspot.rank}
              {name ? ` · ${name}` : ''}
            </b>
            <br />
            <span className="text-navy/65">
              hotter than around it · felt like {inHotspot.mean.toFixed(1)} °C · {kmText(inHotspot.lengthM)}
            </span>
          </span>
        </div>
      ) : null}
      <section className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-cyan px-5 pb-[84px] pt-4 text-white md:inset-y-0 md:left-0 md:right-auto md:w-[400px] md:gap-2.5 md:px-10 md:pb-[160px] md:pt-28">
        <span className={cn(EYEBROW, 'text-navy')}>{CHAPTER_LABEL.data} · following the walk</span>
        <MeasureSwitch measure="heat" onMeasure={onMeasure} />
        <div className="flex items-end justify-between gap-4 md:flex-col md:items-start md:gap-2.5">
          <span className={cn(anton.className, 'text-4xl leading-none md:mt-2 md:text-6xl')}>{clock(time)}</span>
          <div className="flex flex-col items-end md:items-start">
            <span className="text-xs font-medium text-white md:mt-3 md:text-sm">Feels like at the dot</span>
            <div className="flex items-baseline gap-2">
              <span className={cn(anton.className, 'text-5xl leading-[0.85] md:text-[130px]')}>{hi == null ? '–' : hi.toFixed(1)}</span>
              <span className="text-sm font-semibold md:text-lg">°C</span>
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-navy">
          <span className="h-2.5 w-2.5 rounded-full" style={{background: band?.color ?? '#a3aec0'}} aria-hidden />
          {band ? `${band.label} · in the shade` : 'No heat reading here'}
        </span>
        {wide ? (
          <div className="mt-auto grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-white/20 px-3.5 py-3">
              <b className={cn(anton.className, 'text-3xl font-normal')}>{heat.typical.toFixed(1)}°</b>
              <div className="text-xs font-medium text-white">typical feels-like · {heatBand(heat.typical).label}</div>
            </div>
            <div className="rounded-2xl bg-white/20 px-3.5 py-3">
              <b className={cn(anton.className, 'text-3xl font-normal')}>{hot >= 0.5 ? `${Math.round(hot)} min` : 'None'}</b>
              <div className="text-xs font-medium text-white">at Extreme caution or worse</div>
            </div>
          </div>
        ) : null}
        {!wide ? (
          <div className="mt-2 rounded-2xl bg-white p-2 text-navy">
            <FollowChart air={air} heat={heat} hotspots={story.heatHotspots} from={follow.start} to={follow.end} time={time} height={150} />
          </div>
        ) : null}
      </section>
      {wide ? (
        <figure className="absolute bottom-[92px] left-[424px] right-6 m-0 rounded-[20px] bg-white px-2 pt-1 shadow-[0_20px_44px_-24px_rgba(1,19,67,0.5)]">
          <FollowChart air={air} heat={heat} hotspots={story.heatHotspots} from={follow.start} to={follow.end} time={time} height={210} />
        </figure>
      ) : null}
      {wide ? (
        <div className="absolute right-7 top-24 rounded-2xl bg-white/95 px-3.5 py-2.5">
          <HeatLegend />
        </div>
      ) : null}
    </>
  );
}

function HeatLegend({dark = false}: {dark?: boolean}) {
  return (
    <div className={cn('flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs font-medium', dark ? 'text-white/85' : 'text-navy/75')}>
      {HEAT_BANDS.map((band) => (
        <span key={band.label} className="inline-flex items-center gap-1.5">
          <i aria-hidden className="block h-[7px] w-5 rounded" style={{background: band.color}} />
          {band.label}
        </span>
      ))}
    </div>
  );
}

/** How hot the walk felt, in one page. */
function HeatGlance({heat}: {heat: StoryHeat}) {
  const typical = heatBand(heat.typical);
  const top = heatBand(heat.max);
  const hot = heat.minutes.slice(2).reduce((sum, m) => sum + m, 0);
  const total = heat.minutes.reduce((sum, m) => sum + m, 0);
  const tiles = [
    {value: `${heat.max.toFixed(1)} °C`, label: `hottest · ${top.label}`, color: top.color},
    {value: hot >= 0.5 ? `${Math.round(hot)} min` : 'None', label: 'at Extreme caution or worse', color: hot >= 0.5 ? HEAT_BANDS[2].color : HEAT_BANDS[0].color},
    {value: String(heat.loggers), label: `heat logger${heat.loggers === 1 ? '' : 's'} carried`, color: '#25A9E0'},
  ];
  return (
    <div className="absolute inset-0 flex items-center overflow-y-auto bg-[#FFF7EC] px-6 py-24 md:px-28">
      <div className="flex w-full max-w-5xl flex-col gap-4 md:gap-5">
        <span className={cn(EYEBROW, 'sp-rise text-orange')}>{CHAPTER_LABEL.heat} · how hot it felt</span>
        <p className="sp-rise m-0 text-lg font-medium text-navy md:text-2xl">The walk mostly felt like</p>
        <h2 className={cn(anton.className, 'sp-rise2 m-0 text-[72px] leading-[0.9] md:text-[170px]')} style={{color: typical.text}}>
          {heat.typical.toFixed(1)} °C
        </h2>
        <span className="sp-rise2 inline-flex items-center gap-2 self-start rounded-full bg-white px-4 py-2 text-[15px] font-semibold text-navy">
          <span className="h-3 w-3 rounded-full" style={{background: typical.color}} aria-hidden />
          {typical.label} · in the shade
        </span>
        <div className="sp-rise3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-2xl bg-white px-5 py-4" style={{boxShadow: `inset 6px 0 0 ${tile.color}`}}>
              <b className={cn(anton.className, 'block text-4xl font-normal text-navy md:text-5xl')}>{tile.value}</b>
              <span className="text-sm text-navy/65">{tile.label}</span>
            </div>
          ))}
        </div>
        {total > 0 ? (
          <div className="sp-rise3 flex flex-col gap-2">
            <div className="flex h-4 overflow-hidden rounded-full bg-navy/5">
              {heat.minutes.map((m, i) =>
                m > 0 ? <span key={i} style={{width: `${(100 * m) / total}%`, background: HEAT_BANDS[i].color}} /> : null,
              )}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-navy/75">
              {HEAT_BANDS.map((band, i) => (
                <span key={band.label} className={cn('inline-flex items-center gap-1.5', heat.minutes[i] < 0.5 && 'opacity-45')}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{background: band.color}} />
                  {band.label} · <b>{Math.round(heat.minutes[i])} min</b>
                </span>
              ))}
            </div>
          </div>
        ) : null}
        <p className="sp-rise3 m-0 max-w-3xl text-[14px] leading-relaxed text-navy/60 md:text-base">{HEAT_INDEX_NOTE}</p>
      </div>
    </div>
  );
}

/* ---------- slides ---------- */

type SlideProps = {
  slide: StorySlide;
  story: Story;
  t: number;
  active: boolean;
  wide: boolean;
  hotspotNames: Record<number, string | null>;
  /** What "Data at a glance" follows: the air, or (for runs with heat loggers) the heat. */
  measure: StoryMeasure;
  onMeasure: (measure: StoryMeasure) => void;
  onNext: () => void;
  onPlay: () => void;
  onRestart: () => void;
};

/** Air / Heat switch on "Data at a glance", only for runs with heat-logger data. */
function MeasureSwitch({measure, onMeasure}: {measure: StoryMeasure; onMeasure: (measure: StoryMeasure) => void}) {
  return (
    <div className="pointer-events-auto inline-flex self-start rounded-full bg-white/25 p-1" role="group" aria-label="Follow the air or the heat">
      {(['pm', 'heat'] as StoryMeasure[]).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={measure === m}
          onClick={(event) => {
            event.stopPropagation();
            onMeasure(m);
          }}
          className={cn(
            'h-8 rounded-full px-4 text-[13px] font-semibold text-white transition',
            measure === m && 'bg-white text-navy',
          )}
        >
          {m === 'pm' ? 'Air' : 'Heat'}
        </button>
      ))}
    </div>
  );
}

const SlideBody = memo(function SlideBody({slide, story, t, wide, hotspotNames, measure, onMeasure, onNext, onPlay, onRestart}: SlideProps) {
  const run = story.run;
  switch (slide.kind) {
    case 'cover':
      return (
        <div className="absolute inset-0 bg-cyan-800">
          {slide.photo ? <FullPhoto photo={slide.photo} position="50% 30%" /> : null}
          <Scrim strong />
          <div className="absolute inset-x-5 bottom-28 flex flex-col gap-4 text-white md:inset-x-[72px] md:bottom-[120px]">
            <span className={cn(EYEBROW, 'sp-rise text-[#FF9B6B]')}>{slide.eyebrow}</span>
            <h1 className={cn(anton.className, 'sp-rise2 max-w-[1100px] text-[52px] uppercase leading-[0.92] md:text-[124px] md:leading-[0.9]')}>
              {run.name || 'Untitled run'}
            </h1>
            {slide.line ? <p className="sp-rise3 text-base text-white/90 md:text-[21px]">{slide.line}</p> : null}
            <div className="sp-rise3 mt-1 flex flex-wrap gap-3">
              <button type="button" onClick={onNext} className="inline-flex h-12 items-center gap-2 rounded-full bg-orange px-6 text-[15px] font-semibold text-white transition hover:bg-orange-600">
                Start the story <ChevronRight size={18} aria-hidden />
              </button>
              <button type="button" onClick={onPlay} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/60 px-6 text-[15px] font-semibold text-white transition hover:bg-white/10">
                <Play size={16} fill="currentColor" aria-hidden /> Play on repeat
              </button>
            </div>
          </div>
        </div>
      );

    case 'section':
      return (
        <div className="absolute inset-0 bg-cyan">
          {slide.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={slide.photo.src} alt="" aria-hidden className="sp-kb absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-luminosity" />
          ) : null}
          <div aria-hidden className="absolute inset-0" style={{background: 'linear-gradient(90deg,#25A9E0 0%,rgba(37,169,224,.82) 55%,rgba(37,169,224,.45) 100%)'}} />
          <div aria-hidden className="sp-curtain absolute inset-0 z-[2] bg-orange" />
          <div className="absolute inset-y-0 left-6 right-6 flex flex-col justify-center gap-4 text-white md:left-28">
            <span className={cn(anton.className, 'sp-rise text-5xl leading-none text-navy md:text-7xl')}>{slide.number}</span>
            <h2 className={cn(anton.className, 'sp-rise2 text-[64px] uppercase leading-[0.88] md:text-[176px] md:leading-[0.86]')}>{slide.title}</h2>
            <i aria-hidden className="sp-wipe mt-2 block h-2 w-60 rounded bg-orange md:w-[560px]" />
            <p className="sp-rise3 max-w-[760px] text-lg font-medium text-white md:text-2xl">{slide.text}</p>
          </div>
        </div>
      );

    case 'route':
      return (
        <div className="sp-rise absolute inset-x-4 bottom-24 flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_24px_50px_-20px_rgba(1,19,67,0.45)] md:inset-x-auto md:bottom-[104px] md:left-14 md:w-[430px] md:p-7">
          <span className={cn(EYEBROW, 'text-orange')}>{CHAPTER_LABEL.route}</span>
          <h2 className={cn(anton.className, 'text-[34px] uppercase leading-[0.95] text-navy md:text-[46px]')}>{slide.title}</h2>
          {slide.text ? <p className="line-clamp-4 text-[15px] leading-relaxed text-navy/75">{slide.text}</p> : null}
          <Legend />
        </div>
      );

    case 'photo':
      return (
        <div className="absolute inset-0 bg-cyan-800">
          <FullPhoto photo={slide.photo} />
          <Scrim />
          <div className="absolute inset-x-5 bottom-28 flex flex-col gap-3 text-white md:inset-x-[72px] md:bottom-[112px]">
            <span className={cn(EYEBROW, 'sp-rise text-[#FF9B6B]')}>
              {CHAPTER_LABEL.lived} · {slide.index + 1} of {slide.total}
            </span>
            {slide.photo.caption ? (
              <h2 className={cn(anton.className, 'sp-rise2 max-w-[1100px] text-[40px] uppercase leading-[0.95] md:text-[84px]')}>{slide.photo.caption}</h2>
            ) : null}
          </div>
        </div>
      );

    case 'follow': {
      const {air, follow} = story;
      if (!air || !follow) return null;
      if (measure === 'heat' && story.heat) {
        return <HeatFollow story={story} t={t} wide={wide} hotspotNames={hotspotNames} onMeasure={onMeasure} />;
      }
      const time = followTime(follow, Math.min(1, t / FOLLOW_MS));
      const p = story.route[routeIndexAt(story.route, time)];
      const band = pm25Band(p?.pm ?? 0);
      const ratio = (p?.pm ?? 0) / WHO_PM25_24H;
      const inHotspot = story.hotspots.find((h) => time >= h.windowStart && time <= h.windowEnd);
      const average = airVerdict(air.mean);
      return (
        <>
          {inHotspot ? (
            <div className="sp-pop absolute left-4 top-20 flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_14px_30px_-10px_rgba(1,19,67,0.4)] md:left-[440px] md:top-24">
              <span className={cn(anton.className, 'text-3xl text-[#DC3B2A]')}>{hotspotWho(inHotspot.peak).big}</span>
              <span className="text-sm leading-snug text-navy">
                <b>
                  Hotspot {inHotspot.rank}
                  {hotspotNames[hotspotNameKey('pm', inHotspot.rank)] ? ` · ${hotspotNames[hotspotNameKey('pm', inHotspot.rank)]}` : ''}
                </b>
                <br />
                <span className="text-navy/65">
                  {hotspotWho(inHotspot.peak).short} · {kmText(inHotspot.lengthM)}
                </span>
              </span>
            </div>
          ) : null}
          <section className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-cyan px-5 pb-[84px] pt-4 text-white md:inset-y-0 md:left-0 md:right-auto md:w-[400px] md:gap-2.5 md:px-10 md:pb-[160px] md:pt-28">
            <span className={cn(EYEBROW, 'text-navy')}>{CHAPTER_LABEL.data} · following the walk</span>
            {story.heat ? <MeasureSwitch measure="pm" onMeasure={onMeasure} /> : null}
            <div className="flex items-end justify-between gap-4 md:flex-col md:items-start md:gap-2.5">
              <span className={cn(anton.className, 'text-4xl leading-none md:mt-2 md:text-6xl')}>{clock(time)}</span>
              <div className="flex flex-col items-end md:items-start">
                <span className="text-xs font-medium text-white md:mt-3 md:text-sm">PM2.5 at the dot</span>
                <div className="flex items-baseline gap-2">
                  <span className={cn(anton.className, 'text-5xl leading-[0.85] md:text-[150px]')}>
                    {p ? Math.round(p.pm) : '–'}
                  </span>
                  <span className="text-sm font-semibold md:text-lg">µg/m³</span>
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-2 self-start rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-navy">
              <span className="h-2.5 w-2.5 rounded-full" style={{background: band.color}} aria-hidden />
              {band.label} · {ratio >= 1.1 ? `${ratio.toFixed(1)}× the WHO daily guideline` : 'within the WHO daily guideline'}
            </span>
            {wide ? (
              <div className="mt-auto grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-white/20 px-3.5 py-3">
                  <b className={cn(anton.className, 'text-3xl font-normal')}>{air.mean.toFixed(1)}</b>
                  <div className="text-xs font-medium text-white">µg/m³ average · {average.band}</div>
                </div>
                <div className="rounded-2xl bg-white/20 px-3.5 py-3">
                  <b className={cn(anton.className, 'text-3xl font-normal')}>{Math.round(air.aboveWho)}%</b>
                  <div className="text-xs font-medium text-white">of readings above WHO</div>
                </div>
              </div>
            ) : null}
            {!wide ? (
              <div className="mt-2 rounded-2xl bg-white p-2 text-navy">
                <FollowChart air={air} hotspots={story.hotspots} from={follow.start} to={follow.end} time={time} height={150} />
              </div>
            ) : null}
          </section>
          {wide ? (
            <figure className="absolute bottom-[92px] left-[424px] right-6 m-0 rounded-[20px] bg-white px-2 pt-1 shadow-[0_20px_44px_-24px_rgba(1,19,67,0.5)]">
              <FollowChart air={air} hotspots={story.hotspots} from={follow.start} to={follow.end} time={time} height={210} />
            </figure>
          ) : null}
          {wide ? (
            <div className="absolute right-7 top-24 rounded-2xl bg-white/95 px-3.5 py-2.5">
              <Legend />
            </div>
          ) : null}
        </>
      );
    }

    case 'hotspot': {
      const h = slide.hotspot;
      const heat = slide.measure === 'heat';
      const peak = heat ? heatBand(h.mean) : pm25Band(h.peak);
      const who = heat ? {big: `+${h.ratio.toFixed(1)}°`, text: 'hotter than the route around it'} : hotspotWho(h.peak);
      const active = slide.photos.length ? Math.floor(t / HOTSPOT_PHOTO_MS) % slide.photos.length : -1;
      const name = hotspotNames[hotspotNameKey(slide.measure, h.rank)];
      const unit = heat ? 'logger' : 'sensor';
      const context = heat ? (story.heat ? walkHeatText(story.heat) : null) : story.air ? walkWhoText(story.air.mean) : null;
      return (
        <aside className="absolute inset-x-0 bottom-0 flex max-h-[68%] flex-col gap-2.5 overflow-hidden rounded-t-3xl bg-white px-5 pb-[72px] pt-5 md:gap-3 shadow-[0_-14px_30px_-18px_rgba(1,19,67,0.4)] md:inset-y-0 md:left-auto md:max-h-none md:w-[520px] md:rounded-none md:px-11 md:pb-[100px] md:pt-[100px]">
          <span className={cn(EYEBROW, 'sp-rise text-orange')}>
            {CHAPTER_LABEL[slide.chapter]} · {slide.index + 1} of {slide.total}
            {slide.index === 0 && slide.total > 1 ? (heat ? ' · the hottest' : ' · the worst') : ''}
          </span>
          <h2 className={cn(anton.className, 'sp-rise text-[32px] uppercase leading-[0.92] text-navy md:text-6xl')}>
            {name || `${heat ? 'Heat hotspot' : 'Hotspot'} ${h.rank}`}
          </h2>
          <div className="sp-rise2 flex items-baseline gap-3.5">
            <span className={cn(anton.className, 'text-[40px] leading-[0.9] text-[#DC3B2A] md:text-[76px]')}>{who.big}</span>
            <span className="text-[15px] leading-snug text-navy/75">
              {who.text}, over {kmText(h.lengthM)} around {clock(h.windowStart)}
            </span>
          </div>
          <div className="sp-rise2 flex flex-wrap gap-2">
            <Chip bg={peak.tint} fg={peak.text}>
              {heat ? `Felt like ${h.mean.toFixed(1)} °C · ${peak.label}` : `Peak ${h.peak.toFixed(0)} µg/m³ · ${peak.label}`}
            </Chip>
            <Chip bg="#eef2f7" fg="#011343">
              {h.confirmed
                ? `Seen by ${h.seenBy.length === h.passedBy.length && h.seenBy.length > 1 ? 'all ' : ''}${h.seenBy.length} ${unit}s`
                : `One ${unit} only`}
            </Chip>
            {h.kind === 'slowed' ? (
              <Chip bg="#eef2f7" fg="#011343">
                The group slowed here
              </Chip>
            ) : null}
            {h.humid && !heat ? (
              <Chip bg="#E8F4FB" fg="#0B5E86">
                Humid air ({Math.round(h.humidity ?? 0)}%) can inflate readings
              </Chip>
            ) : null}
          </div>
          {context ? <p className="sp-rise2 m-0 text-[13.5px] leading-snug text-navy/65">{context}</p> : null}
          {slide.photos.length ? (
            <>
              <span className="mt-1 text-[15px] font-bold text-navy">What Cityzens saw on the spot</span>
              <figure className="relative m-0 h-[150px] shrink-0 overflow-hidden rounded-[18px] bg-navy md:h-[300px]">
                {slide.photos.map((o, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={obsKey(o)}
                    src={o.photo!}
                    alt={[kindLabel(o), ...o.tags].join(', ')}
                    className={cn('sp-fade absolute inset-0 h-full w-full object-cover', i === active && 'is-on')}
                  />
                ))}
                <figcaption className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-navy/90 px-4 pb-3 text-[13.5px] text-white">
                  {slide.photos.map((o, i) => (
                    <div key={obsKey(o)} className={cn('sp-fade absolute inset-x-4 bottom-3 flex items-end justify-between gap-2.5', i === active && 'is-on')}>
                      <b className="truncate">{o.tags.join(' · ') || kindLabel(o)}</b>
                      <span className="shrink-0 opacity-85">
                        {heat ? (Number.isFinite(o.t) ? clock(o.t) : '') : `PM2.5 here ${Math.round(o.pm)}${Number.isFinite(o.t) ? ` · ${clock(o.t)}` : ''}`}
                      </span>
                    </div>
                  ))}
                </figcaption>
              </figure>
              {slide.photos.length > 1 ? (
                <div className="hidden gap-2.5 md:flex">
                  {slide.photos.map((o, i) => (
                    <span
                      key={obsKey(o)}
                      className="block h-[76px] flex-1 overflow-hidden rounded-xl outline outline-[3px] outline-offset-2 transition"
                      style={{outlineColor: i === active ? '#F3722E' : 'transparent', opacity: i === active ? 1 : 0.55}}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={o.photo!} alt="" className="h-full w-full object-cover" />
                    </span>
                  ))}
                </div>
              ) : null}
            </>
          ) : slide.logged ? (
            <p className="text-sm leading-relaxed text-navy/70">
              Logged here: {slide.tags.slice(0, 4).map(([tag, count]) => `${tag.toLowerCase()} ×${count}`).join(', ')}.
            </p>
          ) : (
            <p className="text-sm leading-relaxed text-navy/70">No app observations were logged within {STORY_OBS_RADIUS_M} m of the sensors here.</p>
          )}
        </aside>
      );
    }

    case 'no-hotspots':
      return (
        <div className="absolute inset-0 flex items-center bg-[#f5f7fb] px-6 md:px-28">
          <div className="flex max-w-3xl flex-col gap-4">
            <span className={cn(EYEBROW, 'sp-rise text-orange')}>{CHAPTER_LABEL[slide.chapter]}</span>
            <h2 className={cn(anton.className, 'sp-rise2 text-5xl uppercase leading-[0.92] text-navy md:text-8xl')}>
              {slide.measure === 'heat' ? 'No heat hotspots stood out' : 'No hotspots stood out'}
            </h2>
            {slide.measure === 'heat' ? (
              <p className="sp-rise3 text-lg text-navy/75 md:text-xl">
                No stretch of this route felt clearly hotter than the rest of it
                {slide.typical != null ? ` (typical feels-like ${slide.typical.toFixed(1)} °C)` : ''}. The heat was much the same all the way round.
              </p>
            ) : (
              <p className="sp-rise3 text-lg text-navy/75 md:text-xl">
                No stretch of this route was clearly worse than the rest of it
                {slide.typical != null ? ` (typical level ${slide.typical.toFixed(0)} µg/m³)` : ''}. The air was much the same all the way round.
              </p>
            )}
          </div>
        </div>
      );

    case 'heat-glance':
      return story.heat ? <HeatGlance heat={story.heat} /> : null;

    case 'saw': {
      const active = Math.floor(t / SAW_PHOTO_MS) % slide.cards.length;
      const tone = (o: StoryObservation) => (o.kind === 'positive' ? {ring: '#2EA35B', bg: '#E6F6EC', fg: '#1E7A45', label: 'What’s working'} : {ring: '#F3722E', bg: '#FDEFE7', fg: '#9C4E0C', label: 'Needs fixing'});
      return (
        <div className="absolute inset-0 bg-[#f5f7fb]">
          <section className="absolute inset-x-5 top-20 flex flex-col gap-3 md:inset-y-0 md:left-14 md:right-auto md:top-0 md:w-[400px] md:justify-center md:gap-4">
            <span className={cn(EYEBROW, 'sp-rise text-orange')}>{CHAPTER_LABEL.data} · what Cityzens saw</span>
            <h2 className={cn(anton.className, 'sp-rise text-[34px] uppercase leading-[0.92] text-navy md:text-[64px]')}>{slide.total} things logged on the route</h2>
            <div className="sp-rise2 flex flex-wrap gap-2">
              <Chip bg="#E6F6EC" fg="#1E7A45">
                {slide.positive} what’s working
              </Chip>
              <Chip bg="#FDEFE7" fg="#9C4E0C">
                {slide.negative} needs fixing
              </Chip>
            </div>
            <div className="relative mt-1 h-[86px] md:mt-6 md:h-[200px]">
              {slide.cards.map((o, i) => {
                const c = tone(o);
                return (
                  <div key={obsKey(o)} className={cn('sp-fade absolute inset-0 flex flex-col gap-2 md:gap-3', i === active && 'is-on')}>
                    <span className="self-start rounded-full px-3 py-1 text-[12.5px] font-bold" style={{background: c.bg, color: c.fg}}>
                      {c.label}
                    </span>
                    <b className="text-lg leading-snug text-navy md:text-[26px]">{o.tags.join(' · ') || c.label}</b>
                    {o.description?.trim() && wide ? <p className="text-lg italic leading-snug text-navy/80">“{o.description.trim()}”</p> : null}
                    <span className="text-sm text-navy/65 md:text-[15px]">
                      PM2.5 here {Math.round(o.pm)} µg/m³{Number.isFinite(o.t) ? ` · ${clock(o.t)}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
            {wide ? <span className="text-[12.5px] text-navy/55">Each one was logged in the Cityzens app within {STORY_OBS_RADIUS_M} m of a sensor reading.</span> : null}
          </section>
          <div className="absolute inset-x-5 bottom-[84px] top-[300px] grid grid-cols-4 content-center gap-2.5 md:bottom-auto md:left-[500px] md:right-12 md:top-1/2 md:-translate-y-1/2 md:gap-[22px]">
            {slide.cards.map((o, i) => (
              <figure
                key={obsKey(o)}
                className={cn('sp-tile relative m-0 aspect-[3/4] overflow-hidden rounded-xl md:rounded-[18px]', i === active ? 'is-hi' : 'is-dim')}
                style={{boxShadow: `0 0 0 ${wide ? 4 : 3}px ${tone(o).ring}`}}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={o.photo!} alt={o.tags.join(', ')} className="h-full w-full object-cover" />
              </figure>
            ))}
          </div>
        </div>
      );
    }

    case 'finish':
      return (
        <div className="absolute inset-0 bg-cyan-800">
          {slide.photo ? <FullPhoto photo={slide.photo} position="50% 35%" /> : null}
          <Scrim strong />
          <div className="absolute inset-x-5 bottom-28 flex flex-col gap-3 text-white md:left-[72px] md:bottom-[120px]">
            <span className={cn(EYEBROW, 'sp-rise text-[#FF9B6B]')}>Finish line{slide.time ? ` · ${slide.time}` : ''}</span>
            <h2 className={cn(anton.className, 'sp-rise2 text-7xl uppercase leading-[0.88] md:text-[150px]')}>We made it.</h2>
          </div>
        </div>
      );

    case 'thanks':
      return (
        <div className="absolute inset-0 overflow-y-auto bg-cyan text-white">
          <div className="flex min-h-full flex-col justify-center gap-6 px-6 pb-28 pt-24 md:px-28">
            <div className="sp-rise flex items-center gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logos/cityzens_logo.png" alt="UrbanBetter Cityzens" className="h-14 w-auto rounded-lg bg-white p-1.5 md:h-[76px]" />
            </div>
            <h2 className={cn(anton.className, 'sp-rise2 text-6xl uppercase leading-[0.88] md:text-[150px]')}>
              Thank you,
              <br />
              <span className="text-navy">Cityzens</span>
            </h2>
            <p className="sp-rise2 max-w-[760px] text-lg font-medium text-white md:text-[21px]">
              Every reading and every photo in this story was collected by young people walking their own streets.
            </p>
            {slide.facts.length ? (
              <dl className="sp-rise3 grid grid-cols-2 gap-x-10 gap-y-5 border-t border-white/40 pt-6 md:flex md:gap-16">
                {slide.facts.map((fact) => (
                  <div key={fact.label} className="flex flex-col-reverse">
                    <dt className="mt-1 text-sm font-medium text-white">{fact.label}</dt>
                    <dd className={cn(anton.className, 'text-4xl leading-none md:text-[52px]')}>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <div className="sp-rise3 flex flex-wrap gap-3">
              <Link href={{pathname: '/data', query: {run: String(run.id)}}} className="inline-flex h-12 items-center rounded-full bg-orange px-6 text-[15px] font-semibold text-white hover:bg-orange-600">
                Explore the data
              </Link>
              <Link href={{pathname: '/dashboard/report', query: {run: String(run.id)}}} className="inline-flex h-12 items-center rounded-full border border-white/60 px-6 text-[15px] font-semibold text-white hover:bg-white/10">
                View report
              </Link>
              <button type="button" onClick={onRestart} className="inline-flex h-12 items-center rounded-full border border-white/60 px-6 text-[15px] font-semibold text-white hover:bg-white/10">
                Play again
              </button>
            </div>
          </div>
        </div>
      );
  }
});

/* ---------- player ---------- */

function useViewport() {
  const [size, setSize] = useState({w: 1440, h: 900});
  useEffect(() => {
    const read = () => setSize({w: window.innerWidth, h: window.innerHeight});
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  return size;
}

/** How much of the screen a map slide's own panels cover, so the map flies clear of them. */
function insetsFor(kind: StorySlide['kind'], wide: boolean, h: number): Insets {
  if (wide) {
    if (kind === 'follow') return {top: 100, right: 40, bottom: 330, left: 420};
    if (kind === 'hotspot') return {top: 90, right: 540, bottom: 110, left: 60};
    return {top: 90, right: 60, bottom: 110, left: 520};
  }
  if (kind === 'follow') return {top: 80, right: 16, bottom: Math.round(h * 0.5), left: 16};
  if (kind === 'hotspot') return {top: 70, right: 16, bottom: Math.round(h * 0.6), left: 16};
  return {top: 70, right: 16, bottom: Math.round(h * 0.42), left: 16};
}

/* ---------- download as a video ---------- */

type VideoState =
  | {status: 'idle'}
  | {status: 'making'; phase: 'loading' | 'drawing' | 'finishing'; done: number}
  | {status: 'done'; url: string; name: string; size: number}
  | {status: 'error'; message: string};

function videoFileName(name: string) {
  const slug =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'run';
  return `cityzens-story-${slug}.mp4`;
}

function saveFile(url: string, name: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function VideoDialog({video, onCancel, onClose}: {video: VideoState; onCancel: () => void; onClose: () => void}) {
  if (video.status === 'idle') return null;
  const percent =
    video.status === 'making'
      ? Math.round(video.phase === 'loading' ? video.done * 10 : video.phase === 'drawing' ? 10 + video.done * 87 : 98)
      : 100;
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-cyan-800/60 p-4"
      style={{cursor: 'auto'}}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sp-video-title"
    >
      <div className="flex w-full max-w-md flex-col gap-4 rounded-3xl bg-white p-7 text-navy shadow-[0_24px_60px_-20px_rgba(1,19,67,0.5)]">
        {video.status === 'making' ? (
          <>
            <h2 id="sp-video-title" className="text-xl font-extrabold">
              Making your video
            </h2>
            <p className="text-sm leading-relaxed text-navy/70">This takes a minute or two. Keep this tab open; the MP4 downloads by itself when it’s done.</p>
            <div className="h-2.5 overflow-hidden rounded-full bg-navy/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <div className="h-full rounded-full bg-orange transition-[width] duration-300" style={{width: `${percent}%`}} />
            </div>
            <p className="flex justify-between text-[13px] font-semibold text-navy/60">
              <span>{video.phase === 'loading' ? 'Getting the photos and map' : video.phase === 'drawing' ? 'Drawing the slides' : 'Finishing the file'}</span>
              <span>{percent}%</span>
            </p>
            <button type="button" onClick={onCancel} className="self-start rounded-full border border-navy/15 px-5 py-2.5 text-sm font-semibold hover:bg-navy/5">
              Cancel
            </button>
          </>
        ) : video.status === 'done' ? (
          <>
            <h2 id="sp-video-title" className="text-xl font-extrabold">
              Your video is ready
            </h2>
            <p className="text-sm leading-relaxed text-navy/70">
              {video.name} · {(video.size / 1_048_576).toFixed(0)} MB · 1080p MP4. It should have downloaded already; if not, download it here.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <a href={video.url} download={video.name} className="inline-flex items-center gap-2 rounded-full bg-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
                <Download size={15} aria-hidden /> Download again
              </a>
              <button type="button" onClick={onClose} className="rounded-full border border-navy/15 px-5 py-2.5 text-sm font-semibold hover:bg-navy/5">
                Close
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="sp-video-title" className="text-xl font-extrabold">
              Couldn’t make the video
            </h2>
            <p className="text-sm leading-relaxed text-navy/70">{video.message}</p>
            <button type="button" onClick={onClose} className="self-start rounded-full border border-navy/15 px-5 py-2.5 text-sm font-semibold hover:bg-navy/5">
              Close
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function StoryPlayer({story}: {story: Story}) {
  const {slides} = story;
  const root = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({index: 0, t: 0});
  const [auto, setAuto] = useState(false);
  const [loop, setLoop] = useState(true);
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [hotspotNames, setHotspotNames] = useState<Record<number, string | null>>({});
  const [measure, setMeasure] = useState<StoryMeasure>('pm');
  const [video, setVideo] = useState<VideoState>({status: 'idle'});
  const videoAbort = useRef<AbortController | null>(null);
  const {w, h} = useViewport();
  const wide = w >= WIDE;
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const loopRef = useRef(loop);
  loopRef.current = loop;

  const slide = slides[pos.index];
  const last = slides.length - 1;

  // One clock for the slide's own animations and for autoplay.
  useEffect(() => {
    const id = window.setInterval(() => {
      setPos((p) => {
        const t = p.t + TICK_MS;
        if (autoRef.current && t >= slides[p.index].duration) {
          if (p.index < slides.length - 1) return {index: p.index + 1, t: 0};
          if (loopRef.current) return {index: 0, t: 0};
        }
        return t > MAX_T ? p : {index: p.index, t};
      });
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [slides]);

  // Without loop, autoplay stops on the last slide.
  useEffect(() => {
    if (auto && !loop && pos.index === last && pos.t >= slides[last].duration) setAuto(false);
  }, [auto, loop, pos, last, slides]);

  const go = useCallback((index: number) => setPos({index: (index + slides.length) % slides.length, t: 0}), [slides.length]);
  const next = useCallback(() => setPos((p) => ({index: (p.index + 1) % slides.length, t: 0})), [slides.length]);
  const prev = useCallback(() => setPos((p) => ({index: (p.index - 1 + slides.length) % slides.length, t: 0})), [slides.length]);
  const toggleAuto = useCallback(() => {
    setAuto((on) => !on);
    setPos((p) => ({...p, t: 0}));
  }, []);
  const playFromStart = useCallback(() => {
    setAuto(true);
    setPos({index: 1 % slides.length, t: 0});
  }, [slides.length]);
  const restart = useCallback(() => setPos({index: 0, t: 0}), []);

  // Download as a video: drawn and encoded in the browser, then saved.
  const makeVideo = useCallback(async () => {
    setAuto(false);
    const abort = new AbortController();
    videoAbort.current = abort;
    setVideo({status: 'making', phase: 'loading', done: 0});
    try {
      const {makeStoryVideo} = await import('@/lib/story-video/make-video');
      const blob = await makeStoryVideo(story, hotspotNames, (progress) => setVideo({status: 'making', ...progress}), abort.signal);
      if (abort.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const name = videoFileName(story.run.name || 'run');
      saveFile(url, name);
      setVideo({status: 'done', url, name, size: blob.size});
    } catch (error) {
      if (abort.signal.aborted) {
        setVideo({status: 'idle'});
        return;
      }
      setVideo({
        status: 'error',
        message:
          error instanceof Error && error.name === 'VideoUnsupportedError'
            ? error.message
            : 'Something went wrong while making the video. Try again, or use Chrome or Edge on a computer.',
      });
    } finally {
      if (videoAbort.current === abort) videoAbort.current = null;
    }
  }, [story, hotspotNames]);
  const cancelVideo = useCallback(() => videoAbort.current?.abort(), []);
  const closeVideo = useCallback(() => {
    setVideo((current) => {
      if (current.status === 'done') URL.revokeObjectURL(current.url);
      return {status: 'idle'};
    });
  }, []);
  useEffect(() => () => videoAbort.current?.abort(), []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.().catch(() => undefined);
  }, []);
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Controls fade out when the mouse stays still.
  const idleTimer = useRef<number | undefined>(undefined);
  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), IDLE_MS);
  }, []);
  useEffect(() => {
    wake();
    return () => window.clearTimeout(idleTimer.current);
  }, [wake]);

  // Keys: arrows / Page keys / space move, P plays or pauses, F goes full screen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key;
      if (key === 'ArrowRight' || key === 'PageDown' || key === ' ') next();
      else if (key === 'ArrowLeft' || key === 'PageUp') prev();
      else if (key === 'Home') go(0);
      else if (key === 'End') go(last);
      else if (key === 'p' || key === 'P' || key === 'k' || key === 'K') toggleAuto();
      else if (key === 'f' || key === 'F') toggleFullscreen();
      else return;
      event.preventDefault();
      wake();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, last, next, prev, toggleAuto, toggleFullscreen, wake]);

  // Swipe on touch screens.
  const touch = useRef<{x: number; y: number} | null>(null);

  // Hotspot place names, one at a time (Nominatim allows one request a second).
  useEffect(() => {
    const abort = new AbortController();
    for (const m of ['pm', 'heat'] as StoryMeasure[]) {
      for (const hotspot of storyHotspots(story, m)) {
        const key = hotspotNameKey(m, hotspot.rank);
        void reversePlaceName(hotspot.pin[0], hotspot.pin[1], abort.signal)
          .then((name) => {
            if (!abort.signal.aborted) setHotspotNames((current) => ({...current, [key]: name}));
          })
          .catch(() => undefined);
      }
    }
    return () => abort.abort();
  }, [story]);

  // What the map shows for this slide.
  const mapVisible = MAP_SLIDES.has(slide.kind);
  const mode: MapMode = useMemo(() => {
    const route = story.route;
    if (slide.kind === 'route') {
      const k = Math.floor(Math.min(1, pos.t / ROUTE_DRAW_MS) * (route.length - 1));
      return {kind: 'route', upto: k, label: null, color: '#F3722E', measure: 'pm'};
    }
    if (slide.kind === 'follow' && story.follow) {
      const time = followTime(story.follow, Math.min(1, pos.t / FOLLOW_MS));
      const k = routeIndexAt(route, time);
      if (measure === 'heat' && story.heat) {
        const hi = route[k]?.hi ?? null;
        return {
          kind: 'route',
          upto: k,
          label: hi == null ? null : `${hi.toFixed(1)} °C`,
          color: hi == null ? '#a3aec0' : heatBand(hi).color,
          measure: 'heat',
        };
      }
      const pm = route[k]?.pm ?? 0;
      return {kind: 'route', upto: k, label: `${Math.round(pm)} µg/m³`, color: pm25Band(pm).color, measure: 'pm'};
    }
    if (slide.kind === 'hotspot') {
      const active = slide.photos.length ? slide.photos[Math.floor(pos.t / HOTSPOT_PHOTO_MS) % slide.photos.length] : null;
      return {kind: 'hotspot', rank: slide.hotspot.rank, photos: slide.photos, active: active ? obsKey(active) : null, measure: slide.measure};
    }
    return {kind: 'none'};
  }, [slide, story, pos.t, measure]);
  const lastMode = useRef<MapMode>({kind: 'none'});
  if (mode.kind !== 'none') lastMode.current = mode;
  const insets = insetsFor(mapVisible ? slide.kind : 'route', wide, h);

  const showControls = !idle;
  const progress = Math.min(100, (pos.t / slide.duration) * 100);

  return (
    <div
      ref={root}
      className={cn('sp-root relative h-[100dvh] w-full overflow-hidden bg-cyan select-none', !showControls && 'is-idle')}
      onMouseMove={wake}
      onTouchStart={(event) => {
        wake();
        touch.current = {x: event.touches[0].clientX, y: event.touches[0].clientY};
      }}
      onTouchEnd={(event) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = event.changedTouches[0].clientX - start.x;
        const dy = event.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          if (dx < 0) next();
          else prev();
        }
      }}
      role="region"
      aria-roledescription="carousel"
      aria-label={`Story map: ${story.run.name || 'run'}`}
    >
      <StoryMapCanvas story={story} mode={mapVisible ? mode : lastMode.current} insets={insets} viewKey={`${slide.id}:${wide}`} visible={mapVisible} />

      {slides.map((item, index) => {
        const active = index === pos.index;
        return (
          <section
            key={item.id}
            className={cn('sp-slide', active && 'is-on', MAP_SLIDES.has(item.kind) && 'is-map')}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${slides.length}: ${CHAPTER_LABEL[item.chapter]}`}
            aria-hidden={!active}
          >
            <SlideBody
              slide={item}
              story={story}
              t={active ? pos.t : 0}
              active={active}
              wide={wide}
              hotspotNames={hotspotNames}
              measure={measure}
              onMeasure={setMeasure}
              onNext={next}
              onPlay={playFromStart}
              onRestart={restart}
            />
          </section>
        );
      })}

      {/* Top: marks, run, chapter, close */}
      <div className="sp-chrome pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-4 md:p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logos/cityzens_logo.png" alt="UrbanBetter Cityzens" className="h-9 w-auto rounded-md bg-white p-1 md:h-[44px]" />
        <div className="pointer-events-auto flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-[13px] text-navy shadow-[0_6px_18px_rgba(1,19,67,0.15)] sm:inline-flex">
            <b className="max-w-[260px] truncate">{story.run.name}</b>
            <span className="text-navy/40">·</span>
            <span>{CHAPTER_LABEL[slide.chapter]}</span>
          </span>
          <Link
            href={{pathname: '/data', query: {run: String(story.run.id)}}}
            aria-label="Close the story map"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-navy shadow-[0_6px_18px_rgba(1,19,67,0.15)] hover:bg-white"
          >
            <X size={17} aria-hidden />
          </Link>
        </div>
      </div>

      {/* Bottom: controls */}
      <div aria-hidden className="sp-chrome pointer-events-none absolute inset-x-0 bottom-0 z-20 h-24 bg-gradient-to-b from-transparent to-cyan-800/70" />
      {auto ? (
        <div aria-hidden className="absolute inset-x-0 bottom-0 z-[32] h-1 bg-white/20">
          <div className="h-1 bg-orange" style={{width: `${progress}%`}} />
        </div>
      ) : null}
      <nav aria-label="Story controls" className="sp-chrome absolute inset-x-3 bottom-3 z-30 flex items-center gap-2 md:inset-x-7 md:bottom-[18px] md:gap-4">
        <button type="button" aria-label="Previous slide" onClick={prev} className="sp-ctl w-10 px-0">
          <ChevronLeft size={19} aria-hidden />
        </button>
        <button type="button" aria-label="Next slide" onClick={next} className="sp-ctl w-10 px-0">
          <ChevronRight size={19} aria-hidden />
        </button>
        <span className="min-w-[56px] text-[13.5px] font-semibold text-white">
          {pos.index + 1} / {slides.length}
        </span>
        <div className="hidden flex-1 items-center justify-center gap-[7px] md:flex">
          {slides.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Slide ${index + 1}: ${CHAPTER_LABEL[item.chapter]}`}
              aria-current={index === pos.index ? 'step' : undefined}
              onClick={() => go(index)}
              className="h-2 rounded-full transition-all"
              style={{
                width: index === pos.index ? 22 : 8,
                background: index === pos.index ? '#F3722E' : item.kind === 'section' ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.4)',
              }}
            />
          ))}
        </div>
        <div className="flex-1 md:hidden" />
        <button
          type="button"
          onClick={() => void makeVideo()}
          disabled={video.status === 'making'}
          aria-label="Download the story as a video"
          title="Download as an MP4 video"
          className="sp-ctl disabled:opacity-50"
        >
          <Download size={15} aria-hidden />
          <span className="hidden sm:inline">Video</span>
        </button>
        <button type="button" onClick={toggleAuto} aria-pressed={auto} className={cn('sp-ctl', auto && 'is-on')}>
          {auto ? <Pause size={15} fill="currentColor" aria-hidden /> : <Play size={15} fill="currentColor" aria-hidden />}
          <span className="hidden sm:inline">{auto ? 'Pause' : 'Autoplay'}</span>
        </button>
        <button type="button" onClick={() => setLoop((on) => !on)} aria-pressed={loop} className="sp-ctl">
          <Repeat size={15} aria-hidden />
          <span className="hidden sm:inline">{loop ? 'Loop on' : 'Loop off'}</span>
        </button>
        <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} className="sp-ctl w-10 px-0">
          {fullscreen ? <Minimize size={16} aria-hidden /> : <Expand size={16} aria-hidden />}
        </button>
      </nav>

      <VideoDialog video={video} onCancel={cancelVideo} onClose={closeVideo} />

      <span className="sr-only" aria-live="polite">
        Slide {pos.index + 1} of {slides.length}: {CHAPTER_LABEL[slide.chapter]}
        {auto ? ', playing' : ''}
      </span>
    </div>
  );
}

/* ---------- page ---------- */

function blockerText(story: RunStoryOut): string {
  if (!story.has_gps_track) return 'This run has no GPS track, so there is no route to tell its story on.';
  const missing = story.missing_slots.map((slot) => (slot === 'start_group' ? 'start group photo' : 'end group photo'));
  return `The story map opens once the hub coordinator uploads the ${missing.join(' and the ')}.`;
}

function Message({runId, title, body}: {runId: number; title: string; body: string}) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#f6f8fb] p-4">
      <div className="flex max-w-md flex-col gap-3 rounded-3xl bg-white p-7 shadow-[0_14px_40px_rgba(1,19,67,0.08)]">
        <h1 className="text-xl font-extrabold text-navy">{title}</h1>
        <p className="text-sm leading-relaxed text-navy/70">{body}</p>
        <Link href={{pathname: '/data', query: {run: String(runId)}}} className="inline-flex items-center gap-2 self-start text-sm font-bold text-orange hover:text-navy">
          <ArrowLeft size={16} aria-hidden /> Back to the data portal
        </Link>
      </div>
    </div>
  );
}

export function RunStoryMap({runId}: {runId: number}) {
  const [state, setState] = useState<LoadState>({status: 'loading'});

  useEffect(() => {
    const abort = new AbortController();
    setState({status: 'loading'});
    (async () => {
      try {
        const story = await apiFetch<RunStoryOut>(RUNS.story(runId), {signal: abort.signal});
        if (!story.ready) {
          setState({status: 'blocked', story});
          return;
        }
        const data = await loadCompareRun(runId);
        if (!abort.signal.aborted) setState({status: 'ready', story, data});
      } catch (error) {
        if (abort.signal.aborted) return;
        setState({status: 'error', message: isApiError(error) ? error.message : 'Could not load this run’s story.'});
      }
    })();
    return () => abort.abort();
  }, [runId]);

  const story = useMemo(() => (state.status === 'ready' ? buildStory(state.story, state.data) : null), [state]);

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center gap-3 bg-[#f6f8fb] text-sm font-semibold text-navy/70" role="status">
        <Loader2 size={18} className="animate-spin" aria-hidden /> Building the story map…
      </div>
    );
  }
  if (state.status === 'error') return <Message runId={runId} title="Story map unavailable" body={state.message} />;
  if (state.status === 'blocked') return <Message runId={runId} title="Story map not ready yet" body={blockerText(state.story)} />;
  if (!story || story.route.length < 2) {
    return <Message runId={runId} title="No route to show" body="The sensors on this run did not record enough GPS positions to draw the route." />;
  }
  return <StoryPlayer story={story} />;
}
