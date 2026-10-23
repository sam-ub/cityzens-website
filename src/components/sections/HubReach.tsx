'use client';

import {useState} from 'react';
import Image from 'next/image';
import {useTranslations} from 'next-intl';
import {ArrowRight, Plus} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {anton, sectionTitle} from '@/lib/fonts';
import {hubSlug} from '@/data/hubs';
import type {Hub} from '@/data/types';

/* "Our reach": every hub on a world map, numbered, with its host organisation
   in the legend underneath. Hovering (or focusing) a pin or a card highlights
   the hub in both places. The outline in /brand/hub-world.svg is drawn with the
   same Natural Earth projection used for the pins below, so new hubs only need
   a latitude and longitude. */

const MAP_W = 1280;
const MAP_H = 640;
// Projection the outline was drawn with (d3 geoNaturalEarth1, fitted to Colombia → Thailand).
const SCALE = 395.39997495749134;
const TX = 540.2291705273791;
const TY = 360.9510928350936;

function project(lat: number, lng: number): [number, number] {
  const rad = Math.PI / 180;
  const lam = lng * rad;
  const phi = lat * rad;
  const p2 = phi * phi;
  const p4 = p2 * p2;
  const x = lam * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [TX + SCALE * x, TY - SCALE * y];
}

/* Where hubs sit close together, the numbered badge moves aside (in map units)
   and a dotted line points back to the city. */
const BADGE_OFFSETS: Record<string, [number, number]> = {
  lagos: [18, 89],
  accra: [-34, 76],
  nairobi: [78, 15],
  johannesburg: [69, 54],
  antananarivo: [79, -24],
  abuja: [18, -70],
  'addis-ababa': [43, -60],
  'cape-town': [-67, 14],
  freetown: [-41, 70],
  dakar: [-48, -40],
  gaborone: [-80, -13],
  kampala: [-48, 74],
};

const pct = (x: number, y: number) => ({left: `${(x / MAP_W) * 100}%`, top: `${(y / MAP_H) * 100}%`});

type Stats = {live: number; countries: number; continents: number; goal: number};

export function HubReach({hubs, stats}: {hubs: Hub[]; stats: Stats}) {
  const t = useTranslations('Globe');
  const live = hubs
    .filter((h) => h.status === 'live')
    .sort((a, b) => (a.mapNumber ?? 999) - (b.mapNumber ?? 999) || a.city.localeCompare(b.city))
    .map((hub, i) => {
      const [x, y] = project(hub.lat, hub.lng);
      const [dx, dy] = BADGE_OFFSETS[hub.id] ?? [0, 0];
      return {hub, n: hub.mapNumber ?? i + 1, x, y, bx: x + dx, by: y + dy, lead: dx !== 0 || dy !== 0};
    });
  const [sel, setSel] = useState(0);
  const current = live[sel];
  const progress = Math.min(100, Math.round((stats.live / Math.max(stats.goal, 1)) * 100));

  const statItems = [
    {v: stats.live, l: t('hubsLive')},
    {v: stats.countries, l: t('countries')},
    {v: stats.continents, l: t('continents')},
    {v: stats.goal, l: t('hubGoal'), goal: true},
  ];

  return (
    <section id="hubs" className="scroll-mt-20 border-t border-cyan/20 bg-cyan-50 pt-20 md:pt-28">
      <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
        {/* heading */}
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-10">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('sectionEyebrow')}</p>
            <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>
              {t('reachOne')}
              <br />
              <span className="text-cyan">{t('reachTwo')}</span>
            </h2>
          </div>
          <div className="flex flex-col gap-3.5 md:items-end">
            <p className="max-w-md text-base leading-relaxed text-ink-body md:text-right md:text-[17px]">{t('reachBody')}</p>
            <Link
              href="/hubs"
              className="inline-flex min-h-12 items-center gap-2 self-start rounded-full border-2 border-cyan px-6 font-extrabold text-navy transition-colors hover:bg-cyan hover:text-[#04121C] md:self-auto"
            >
              {t('seeAllHubs')}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </div>

        {/* the numbers */}
        <dl className="mt-10 grid grid-cols-2 border-y border-cyan-100 border-t-navy [border-top-width:2px] md:grid-cols-4">
          {statItems.map((s, i) => (
            <div
              key={s.l}
              className={cn(
                'flex flex-col-reverse justify-end gap-1.5 py-5 md:py-6',
                i % 2 === 1 && 'border-l border-cyan-100 pl-5',
                i >= 1 && 'md:border-l md:border-cyan-100 md:pl-8',
                i >= 2 && 'border-t border-cyan-100 md:border-t-0',
              )}
            >
              <dt className="text-sm font-bold text-navy md:text-[15px]">
                {s.l}
                {s.goal ? (
                  <>
                    <span className="mt-2 block h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-cyan-100">
                      <span className="block h-2 rounded-full bg-orange" style={{width: `${progress}%`}} />
                    </span>
                    <span className="mt-1.5 block text-xs font-bold text-ink-body">{t('goalProgress', {live: stats.live, goal: stats.goal})}</span>
                  </>
                ) : null}
              </dt>
              <dd className={cn(anton.className, 'text-5xl leading-none md:text-[64px]', s.goal ? 'text-orange' : 'text-navy')}>{s.v}</dd>
            </div>
          ))}
        </dl>

        {/* the map */}
        <div className="relative mt-10 rounded-[28px] bg-white p-3 shadow-[0_14px_40px_rgba(1,19,67,0.06)] md:p-6">
          <div className="relative aspect-[2/1] w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/hub-world.svg" alt="" width={MAP_W} height={MAP_H} className="absolute inset-0 h-full w-full select-none" draggable={false} />
            <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              {live.map((p) =>
                p.lead ? (
                  <line key={p.hub.id} x1={p.x} y1={p.y} x2={p.bx} y2={p.by} stroke="#F3722E" strokeWidth={2} strokeDasharray="2 4" strokeLinecap="round" />
                ) : null,
              )}
            </svg>
            {live.map((p) => (
              <span
                key={`dot-${p.hub.id}`}
                aria-hidden
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange md:h-3 md:w-3"
                style={pct(p.x, p.y)}
              />
            ))}
            {live.map((p, i) => (
              <Link
                key={`pin-${p.hub.id}`}
                href={`/hubs/${hubSlug(p.hub.id)}`}
                aria-label={t('hubName', {city: p.hub.city})}
                onMouseEnter={() => setSel(i)}
                onFocus={() => setSel(i)}
                className={cn(
                  'absolute z-10 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[9px] font-extrabold text-white shadow-sm transition-all duration-200 sm:h-7 sm:w-7 sm:text-xs md:h-8 md:w-8 md:border-[3px] md:text-[13px]',
                  i === sel ? 'z-20 scale-125 bg-navy ring-4 ring-orange/40' : 'bg-orange hover:scale-110',
                )}
                style={pct(p.bx, p.by)}
              >
                {p.n}
              </Link>
            ))}
          </div>

          {/* key */}
          <div className="absolute bottom-6 left-6 hidden flex-col gap-2.5 rounded-2xl bg-white/90 px-4 py-3.5 text-sm font-bold text-navy shadow-[0_8px_24px_rgba(1,19,67,0.08)] md:flex lg:bottom-10 lg:left-11">
            <span className="flex items-center gap-2.5">
              <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-orange text-[11px] font-extrabold text-white">1</span>
              {t('keyHub')}
            </span>
            <span className="flex items-center gap-2.5">
              <span className="h-[22px] w-[22px] rounded-full bg-navy" />
              {t('keyHost')}
            </span>
          </div>

          {/* the highlighted hub */}
          {current ? (
            <div className="absolute bottom-6 right-6 hidden w-[330px] items-center gap-3.5 rounded-[18px] bg-navy px-4 py-3.5 text-white shadow-[0_14px_30px_rgba(1,19,67,0.25)] lg:bottom-10 lg:right-11 lg:flex">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange text-lg font-extrabold">{current.n}</span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <b className="text-lg leading-tight">{t('hubName', {city: current.hub.city})}</b>
                <span className="text-[13px] leading-snug opacity-80">
                  {current.hub.country}
                  {current.hub.host ? ` · ${t('hostedBy', {host: current.hub.host.name.replace(/^The /, '').replace(/ \(.*\)$/, '')})}` : ''}
                </span>
              </span>
            </div>
          ) : null}
        </div>

        {/* legend: every hub with its host organisation */}
        <ul className="mt-6 grid gap-2.5 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-4">
          {live.map((p, i) => (
            <li key={`card-${p.hub.id}`}>
              <Link
                href={`/hubs/${hubSlug(p.hub.id)}`}
                onMouseEnter={() => setSel(i)}
                onFocus={() => setSel(i)}
                className={cn(
                  'flex h-full flex-col gap-1 rounded-[16px] px-3.5 py-3 transition-all duration-200 hover:-translate-y-0.5 sm:gap-3 sm:rounded-[18px] sm:p-4 md:p-[18px]',
                  i === sel ? 'bg-white shadow-[0_12px_30px_rgba(1,19,67,0.12)]' : 'bg-white/55',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange text-sm font-extrabold text-white">{p.n}</span>
                  <b className="text-base leading-tight text-navy sm:text-[17px]">{t('hubName', {city: p.hub.city})}</b>
                </span>
                {p.hub.host ? (
                  <span className="flex items-center gap-2.5 pl-[42px] sm:pl-0">
                    <span className="relative hidden h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] sm:flex border-[1.5px] border-cyan-100 bg-white font-mono text-[10px] font-bold tracking-tight text-navy">
                      {p.hub.host.logo ? (
                        <Image src={p.hub.host.logo} alt="" fill sizes="40px" className="object-contain p-1" />
                      ) : (
                        p.hub.host.short
                      )}
                    </span>
                    <span className="text-[12.5px] leading-snug text-ink-body underline underline-offset-[3px] sm:text-[13px]">{p.hub.host.name}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
          <li>
            <Link
              href="/register?intent=host"
              className="flex h-full items-center gap-3.5 rounded-[18px] border-2 border-dashed border-[#A9D9F2] p-4 text-navy transition-colors hover:border-cyan hover:bg-white/60 md:p-[18px]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-cyan bg-white text-cyan">
                <Plus size={20} strokeWidth={3} aria-hidden />
              </span>
              <span className="flex flex-col gap-0.5">
                <b className="text-[17px]">{t('yourCity')}</b>
                <span className="text-[13px] text-ink-body">{t('hostHub')} →</span>
              </span>
            </Link>
          </li>
        </ul>
      </div>

      {/* Skyline strip from the original Cityzens site */}
      <div
        aria-hidden
        className="mt-16 h-[110px] bg-[url('/brand/building-strip.svg')] bg-[length:auto_100%] bg-bottom bg-repeat-x md:mt-20 md:h-[150px]"
      />
    </section>
  );
}
