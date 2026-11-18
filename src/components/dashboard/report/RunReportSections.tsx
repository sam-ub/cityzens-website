'use client';

import {useMemo, useState} from 'react';
import {Download, Flame, Microscope} from 'lucide-react';
import {useTranslations} from 'next-intl';
import '@/components/data-portal/data-portal.css';
import {CompareMap, type ColoredPoint, type MapHotspot} from '@/components/data-portal/CompareMap';
import SensorTrackMap, {TRACK_LEGEND} from '@/components/dashboard/SensorTrackMap';
import {pm25Band, PM25_BANDS} from '@/lib/aqi';
import type {CompareRunData} from '@/lib/runs/compare-data';
import {HEAT_HOTSPOT_SETTINGS, HOTSPOT_SETTINGS, hotspotsToCsv, hotspotsToGeoJson, type Hotspot} from '@/lib/runs/hotspots';
import {HEAT_BANDS, heatBand, heatBandIndex, heatIndexC} from '@/lib/heat-index';
import {
  backboneSensor,
  clock,
  hotspotObservations,
  runWindow,
  sensorSummary,
  tagCounts,
  type DataCheck,
  type PmSummary,
} from '@/lib/runs/report-analysis';
import {
  downloadTextFile,
  fetchAllRunObservations,
  fetchAllRunReadings,
  observationsToCsv,
  readingsToCsv,
} from '@/lib/runs/run-data';
import {cn} from '@/lib/utils';
import {SensorPmChart, type ChartHotspotWindow} from './SensorPmChart';
import {
  bandName,
  bandNameAt,
  bandTone,
  checkText,
  DataChecksBox,
  fmt0,
  fmt1,
  hotspotName,
  MiniStat,
  ratioText,
  Section,
  Tag,
  type Translate,
  useHotspotNames,
} from './shared';

/** Hotspot cards shown before "Show all". */
const HOTSPOT_CARDS = 5;
/** Numbered pins on the hotspot map. */
const HOTSPOT_PINS = 10;

export function hotspotWindows(data: CompareRunData): ChartHotspotWindow[] {
  return (data.hotspots?.hotspots ?? [])
    .filter((h) => Number.isFinite(h.windowStart) && Number.isFinite(h.windowEnd))
    .slice(0, HOTSPOT_PINS)
    .map((h) => ({from: h.windowStart, to: h.windowEnd, rank: h.rank}));
}

/* ---------- hero: at a glance ---------- */

type Names = Array<string | null> | undefined;

/** The four hero tiles as text (the page and the PowerPoint export share them). */
export function glanceTiles(t: Translate, summary: PmSummary | null, data: CompareRunData, names: Names) {
  const hotspots = data.hotspots?.hotspots ?? [];
  const worst = hotspots[0];
  const obs = data.observations;
  return [
    {
      label: t('report.glance.average'),
      value: summary ? fmt1(summary.mean) : '—',
      unit: 'µg/m³',
      note: summary
        ? t('report.glance.averageNote', {band: bandName(t, summary.mean), times: (summary.mean / 15).toFixed(1)})
        : null,
    },
    {
      label: t('report.glance.aboveWho'),
      value: summary ? `${Math.round(summary.aboveWho)}%` : '—',
      note: t('report.glance.ofReadings'),
    },
    {
      label: t('report.glance.hotspots'),
      value: data.hotspots ? String(hotspots.length) : '—',
      note: worst
        ? t('report.glance.worst', {ratio: ratioText(worst.ratio), place: hotspotName(t, worst, names)})
        : data.hotspots
          ? t('report.glance.noHotspots')
          : t('report.glance.hotspotsUnavailable'),
    },
    {
      label: t('report.glance.observations'),
      value: obs.total.toLocaleString(),
      note: t('report.glance.observationsNote', {negative: obs.negative, positive: obs.positive, neutral: obs.neutral}),
    },
  ] as Array<{label: string; value: string; unit?: string; note: string | null}>;
}

const GLANCE_NOTE_TONES = ['text-[#F2D45C]', 'text-white/70', 'text-white/75', 'text-white/70'];

export function AtAGlance({summary, data, names}: {summary: PmSummary | null; data: CompareRunData; names: Names}) {
  const t = useTranslations('Dashboard');
  const tile = 'flex flex-col gap-1 rounded-2xl bg-white/[0.07] px-4 py-3.5';
  const label = 'text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/60';
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {glanceTiles(t, summary, data, names).map((item, i) => (
        <div key={item.label} className={cn(tile, i === 2 && 'bg-orange/20')}>
          <span className={cn(label, i === 2 && 'text-[#FFB48A]')}>{item.label}</span>
          <span className="text-[28px] font-semibold leading-tight">
            {item.value}
            {item.unit ? (
              <>
                {' '}
                <small className="text-[13px] font-medium text-white/60">{item.unit}</small>
              </>
            ) : null}
          </span>
          {item.note ? <span className={cn('text-xs', GLANCE_NOTE_TONES[i])}>{item.note}</span> : null}
        </div>
      ))}
    </div>
  );
}

/* ---------- 03: plain words and health ---------- */

/** "In plain words" and "What this means for health" as text. */
export function plainWords(t: Translate, summary: PmSummary, data: CompareRunData, names: Names) {
  const top = summary.mix.indexOf(Math.max(...summary.mix));
  const worst = data.hotspots?.hotspots[0];
  const sentences = [
    summary.mix[0] >= 50
      ? t('report.plain.overHalfGood', {share: Math.round(summary.mix[0])})
      : t('report.plain.mostBand', {share: Math.round(summary.mix[top]), band: bandNameAt(t, top)}),
    worst
      ? t('report.plain.hotspot', {
          place: hotspotName(t, worst, names),
          ratio: ratioText(worst.ratio),
          minutes: Math.max(1, Math.round(worst.durationMin)),
        })
      : data.hotspots
        ? t('report.plain.even')
        : null,
    t('report.plain.who', {share: Math.round(summary.aboveWho)}),
  ].filter(Boolean);
  const bandIndex = PM25_BANDS.indexOf(pm25Band(summary.mean));
  const healthKey = ['good', 'moderate', 'sensitive', 'unhealthy', 'veryUnhealthy', 'veryUnhealthy'][bandIndex];
  return {
    text: sentences.join(' '),
    mixLabel: summary.mix
      .map((share, i) => (share >= 0.5 ? `${bandNameAt(t, i)} ${Math.round(share)}%` : null))
      .filter(Boolean)
      .join(' · '),
    health: [
      t(`report.health.${healthKey}`),
      ...(worst ? [t('report.health.hotspot', {place: hotspotName(t, worst, names)})] : []),
    ],
    whatIsPm: t('report.health.whatIsPm'),
  };
}

export function PlainWords({summary, data, names}: {summary: PmSummary; data: CompareRunData; names: Names}) {
  const t = useTranslations('Dashboard');
  const words = plainWords(t, summary, data, names);
  return (
    <div className="mb-7 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
      <div className="rounded-2xl bg-navy/[0.035] p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-navy/55">{t('report.plain.title')}</p>
        <p className="mt-2 text-[15px] leading-7 text-navy/75">{words.text}</p>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full">
          {summary.mix.map((share, i) =>
            share > 0 ? <span key={i} style={{width: `${share}%`, background: PM25_BANDS[i].color}} /> : null,
          )}
        </div>
        <p className="mt-2 text-xs text-navy/60">{words.mixLabel}</p>
      </div>
      <div className="rounded-2xl border border-navy/10 p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-navy/55">{t('report.health.title')}</p>
        {words.health.map((line) => (
          <p key={line} className="mt-2 text-sm leading-6 text-navy/80">
            {line}
          </p>
        ))}
        <p className="mt-3 text-xs leading-5 text-navy/55">{words.whatIsPm}</p>
      </div>
    </div>
  );
}

/* ---------- 03: one card per sensor ---------- */

/** The time axis every sensor chart shares, with a little room either side. */
export function sensorChartRange(span: {start: number; end: number}): [number, number] {
  const pad = Math.max(60_000, (span.end - span.start) * 0.01);
  return [span.start - pad, span.end + pad];
}

export function SensorCards({data, checks}: {data: CompareRunData; checks: DataCheck[]}) {
  const t = useTranslations('Dashboard');
  const span = runWindow(data);
  const windows = useMemo(() => hotspotWindows(data), [data]);
  const backbone = backboneSensor(data);
  if (!data.sensors.length || !span) {
    return <p className="rounded-2xl bg-navy/[0.025] p-6 text-sm text-navy/50">{t('report.noAirData')}</p>;
  }
  const [xMin, xMax] = sensorChartRange(span);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-navy">
          {t('report.sensorCards.title')} <span className="font-normal text-navy/55">· {t('report.sensorCards.subtitle')}</span>
        </p>
        <span className="flex flex-wrap items-center gap-2.5 text-[11px] text-navy/65">
          {TRACK_LEGEND.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{background: item.color}} />
              {item.label}
            </span>
          ))}
          <span>µg/m³</span>
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {data.sensors.map((sensor, index) => {
          const summary = sensorSummary(sensor);
          const first = sensor.points[0];
          const last = sensor.points[sensor.points.length - 1];
          const notes = checks.filter((c) => c.sensorKey === sensor.key);
          return (
            <section key={sensor.key} className="flex flex-col overflow-hidden rounded-2xl border border-navy/10">
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
                <h3 className="font-semibold text-navy">
                  {t('report.sensorNumber', {number: index + 1})} · {sensor.name}
                </h3>
                <span className="text-xs text-navy/55">
                  {first && last ? `${clock(first.t)}–${clock(last.t)} · ` : ''}
                  {sensor.points.length.toLocaleString()} {t('report.readings')}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 px-4 py-3">
                <MiniStat label={t('report.stat.mean')} value={fmt1(summary?.mean)} />
                <MiniStat label={t('report.stat.median')} value={fmt1(summary?.median)} />
                <MiniStat label={t('report.stat.peak')} value={fmt0(summary?.max)} />
                <MiniStat label={t('report.stat.good')} value={summary ? `${Math.round(summary.mix[0])}%` : '—'} />
              </div>
              <SensorTrackMap
                points={sensor.points}
                label={t('report.sensorMapLabel', {name: sensor.name})}
                emptyLabel={t('report.noMapPoints')}
                className="h-60"
              />
              <div className="flex flex-1 flex-col gap-3 p-4">
                {notes.map((note, i) => (
                  <p key={i} className="rounded-xl border border-[#F5E3B5] bg-[#FFFBF0] px-3 py-2 text-xs leading-5 text-[#6B4A00]">
                    {checkText(t, note)}
                  </p>
                ))}
                {sensor === backbone && data.sensors.length > 1 && data.hotspots ? (
                  <p className="rounded-xl bg-navy/[0.035] px-3 py-2 text-xs leading-5 text-navy/70">{t('report.sensorCards.backbone')}</p>
                ) : null}
                <SensorPmChart
                  points={sensor.points}
                  heat={sensor.heat}
                  xMin={xMin}
                  xMax={xMax}
                  windows={windows}
                  label={t('report.sensorCards.chartLabel', {name: sensor.name})}
                  emptyLabel={t('report.noChartReadings')}
                />
              </div>
            </section>
          );
        })}
      </div>
      <p className="mt-3 text-xs leading-5 text-navy/55">
        {t('report.sensorCards.caption')}
        {windows.length ? ` ${t('report.sensorCards.captionHotspots')}` : ''}
      </p>
    </div>
  );
}

/* ---------- 04: hotspots ---------- */

function frameOf(data: CompareRunData): Array<[number, number]> {
  const all: Array<[number, number]> = [];
  for (const sensor of data.sensors) {
    const step = Math.max(1, Math.floor(sensor.points.length / 600));
    sensor.points.forEach((p, i) => {
      if (i % step === 0 && p.lat != null && p.lon != null) all.push([p.lat, p.lon]);
    });
  }
  return all;
}

export function hotspotMapLayers(
  t: ReturnType<typeof useTranslations<'Dashboard'>>,
  data: CompareRunData,
  names: Array<string | null> | undefined,
  {routeBy, pins}: {routeBy: 'pm' | 'grey'; pins: number},
): {route: ColoredPoint[]; frame: Array<[number, number]>; hotspots: MapHotspot[]} {
  const backbone = backboneSensor(data);
  const route: ColoredPoint[] = [];
  for (const p of backbone?.points ?? []) {
    if (p.lat == null || p.lon == null) continue;
    route.push({lat: p.lat, lon: p.lon, color: routeBy === 'pm' ? pm25Band(p.pm).color : '#a3aec0'});
  }
  const hotspots: MapHotspot[] = (data.hotspots?.hotspots ?? []).map((h) => ({
    rank: h.rank,
    line: h.line,
    pin: h.pin,
    color: pm25Band(h.mean).color,
    confirmed: h.confirmed,
    repeat: false,
    numbered: h.rank <= pins,
    tooltip: `${h.rank}. ${hotspotName(t, h, names)} · ${ratioText(h.ratio)}×`,
  }));
  return {route, frame: frameOf(data), hotspots};
}

export function HotspotLegend({routeBy}: {routeBy: 'pm' | 'grey'}) {
  const t = useTranslations('Dashboard');
  return (
    <div className="flex flex-col gap-1.5 text-[11px] text-navy/75">
      <span className="flex items-center gap-2">
        <span className="h-[7px] w-6 rounded bg-[#DC3B2A]" />
        {t('report.hotspots.legendConfirmed')}
      </span>
      <span className="flex items-center gap-2">
        <span className="w-6 border-t-[6px] border-dashed border-[#E68A2A]" />
        {t('report.hotspots.legendSingle')}
      </span>
      <span className="flex items-center gap-2">
        <span
          className="h-[6px] w-6 rounded"
          style={{background: routeBy === 'pm' ? 'linear-gradient(90deg,#2EA35B,#E3C42A)' : '#a3aec0'}}
        />
        {routeBy === 'pm' ? t('report.hotspots.legendRoutePm') : t('report.hotspots.legendRouteGrey')}
      </span>
      <span className="text-navy/55">{t('report.hotspots.legendColour')}</span>
    </div>
  );
}

/** A hotspot card's text (the page and the PowerPoint export share it). */
export function hotspotCardText(t: Translate, hotspot: Hotspot, names: Names) {
  const tags = tagCounts(hotspot.observations)
    .slice(0, 6)
    .map(([tag, n]) => `${tag} ${n}`)
    .join(', ');
  const from = clock(hotspot.windowStart);
  const to = clock(hotspot.windowEnd);
  const when = from && to && from !== to ? `${from}–${to}` : from;
  const length = Math.round(hotspot.lengthM);
  return {
    name: hotspotName(t, hotspot, names),
    where: `${(hotspot.startM / 1000).toFixed(2)}–${(hotspot.endM / 1000).toFixed(2)} km`,
    kind: t(`report.hsKind.${hotspot.kind}`),
    confirmation: hotspot.confirmed
      ? t('report.hotspots.confirmedBy', {seen: hotspot.seenBy.length, passed: hotspot.passedBy.length})
      : t('report.hotspots.oneSensorTag'),
    ratio: t('report.hotspots.ratio', {ratio: ratioText(hotspot.ratio)}),
    avg: t('report.hotspots.avg', {value: Math.round(hotspot.mean), band: bandName(t, hotspot.mean)}),
    peak: t('report.hotspots.peak', {value: Math.round(hotspot.peak), band: bandName(t, hotspot.peak)}),
    when: `${when ? `${when} · ` : ''}${
      hotspot.kind === 'slowed'
        ? t('report.hotspots.slowed', {minutes: Math.round(hotspot.durationMin), length})
        : t('report.hotspots.length', {length})
    }`,
    saw: hotspot.observations.length
      ? t('report.hotspots.observations', {count: hotspot.observations.length, tags: tags || '—'})
      : t('report.hotspots.noObs'),
    humid: hotspot.humid ? t('report.hotspots.humid', {humidity: Math.round(hotspot.humidity ?? 0)}) : null,
  };
}

function HotspotCard({data, hotspot, names}: {data: CompareRunData; hotspot: Hotspot; names: Names}) {
  const t = useTranslations('Dashboard');
  const photos = hotspotObservations(data, hotspot)
    .filter((o) => o.photo)
    .slice(0, 4);
  const text = hotspotCardText(t, hotspot, names);
  const first = hotspot.rank === 1;
  return (
    <div className={cn('flex flex-col overflow-hidden rounded-2xl border sm:flex-row', first ? 'border-orange' : 'border-navy/10')}>
      {photos.length ? (
        <div className="grid shrink-0 grid-cols-2 gap-0.5 bg-navy/5 sm:w-56">
          {photos.map((o) => (
            <a key={o.id} href={o.photo!} target="_blank" rel="noreferrer" className="block aspect-square">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={o.photo!}
                alt={o.tags.join(', ') || t('report.observationPhotoAlt')}
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden';
                }}
                className="h-full w-full object-cover"
              />
            </a>
          ))}
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-2.5 p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-white',
              first ? 'bg-orange' : 'bg-navy',
            )}
          >
            {hotspot.rank}
          </span>
          <h3 className="text-[17px] font-semibold text-navy">{text.name}</h3>
          <span className="text-sm text-navy/50">· {text.where}</span>
          <Tag>{text.kind}</Tag>
          <Tag tone={hotspot.confirmed ? 'green' : 'amber'}>{text.confirmation}</Tag>
        </div>
        <div className="flex flex-wrap gap-2">
          <Tag tone="red">{text.ratio}</Tag>
          <Tag tone={bandTone(hotspot.mean)}>{text.avg}</Tag>
          <Tag tone={bandTone(hotspot.peak)}>{text.peak}</Tag>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
          <dt className="text-navy/55">{t('report.hotspots.when')}</dt>
          <dd className="font-medium text-navy">{text.when}</dd>
          <dt className="text-navy/55">{t('report.hotspots.saw')}</dt>
          <dd className="font-medium text-navy">{text.saw}</dd>
          {text.humid ? (
            <>
              <dt className="text-navy/55">{t('report.hotspots.humidity')}</dt>
              <dd className="font-medium text-navy">{text.humid}</dd>
            </>
          ) : null}
        </dl>
      </div>
    </div>
  );
}

export function HotspotsSection({data, names}: {data: CompareRunData; names: Array<string | null> | undefined}) {
  const t = useTranslations('Dashboard');
  const [showAll, setShowAll] = useState(false);
  const result = data.hotspots;
  const layers = useMemo(() => hotspotMapLayers(t, data, names, {routeBy: 'pm', pins: HOTSPOT_PINS}), [t, data, names]);
  if (!result) return null;
  const list = showAll ? result.hotspots : result.hotspots.slice(0, HOTSPOT_CARDS);
  const voters = result.sensors.length;
  return (
    <Section icon={Flame} number="04" eyebrow={t('report.hotspots.eyebrow')} title={t('report.hotspots.title')} highlight>
      <p className="max-w-4xl text-[15px] leading-7 text-navy/70">
        {t('report.hotspots.intro', {
          piece: HOTSPOT_SETTINGS.pieceM,
          typical: fmt1(result.typical),
          ratio: HOTSPOT_SETTINGS.ratio,
          floor: HOTSPOT_SETTINGS.floor,
        })}{' '}
        {voters > 1 ? t('report.hotspots.vote', {count: voters}) : t('report.hotspots.oneSensor')}
      </p>
      <div className="mt-5">
        <p className="mb-2 text-sm font-semibold text-navy">
          {t('report.hotspots.mapTitle')}{' '}
          <span className="font-normal text-navy/55">· {t('report.hotspots.mapSubtitle', {count: voters})}</span>
        </p>
        <CompareMap
          route={layers.route}
          frame={layers.frame}
          observations={[]}
          hotspots={layers.hotspots}
          label={t('report.hotspots.mapTitle')}
          className="h-[320px] rounded-2xl md:h-[440px]"
        >
          <div className="pointer-events-none absolute left-3 top-3 z-[500] hidden rounded-xl bg-white/95 px-3 py-2.5 shadow sm:block">
            <HotspotLegend routeBy="pm" />
          </div>
        </CompareMap>
      </div>
      {result.hotspots.length ? (
        <div className="mt-5 flex flex-col gap-3">
          {list.map((h) => (
            <HotspotCard key={h.rank} data={data} hotspot={h} names={names} />
          ))}
          {result.hotspots.length > HOTSPOT_CARDS ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="self-start rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy hover:border-orange hover:text-orange"
            >
              {showAll ? t('report.hotspots.showFewer') : t('report.hotspots.showAll', {count: result.hotspots.length})}
            </button>
          ) : null}
        </div>
      ) : (
        <p className="mt-5 rounded-2xl bg-navy/[0.035] p-5 text-sm leading-6 text-navy/75">
          {t('report.hotspots.none', {piece: HOTSPOT_SETTINGS.pieceM, ratio: HOTSPOT_SETTINGS.ratio, typical: fmt1(result.typical)})}
        </p>
      )}
    </Section>
  );
}

/* ---------- 06: observations linked to the air ---------- */

/** Observations logged at the hotspots, as one sentence; null when there are none. */
export function linkedText(t: Translate, data: CompareRunData, names: Names): string | null {
  const hotspots = (data.hotspots?.hotspots ?? []).filter((h) => h.observations.length);
  if (!hotspots.length) return null;
  const total = hotspots.reduce((n, h) => n + h.observations.length, 0);
  const tags = tagCounts(hotspots.flatMap((h) => h.observations))
    .slice(0, 3)
    .map(([tag, n]) => `${tag.toLowerCase()} (${n})`)
    .join(', ');
  const top = hotspots
    .slice(0, 3)
    .map((h) => t('report.linked.at', {count: h.observations.length, place: hotspotName(t, h, names)}))
    .join('; ');
  return `${t('report.linked.body', {count: total, tags: tags || '—'})} ${top}.`;
}

export function LinkedToAir({data, names}: {data: CompareRunData; names: Names}) {
  const t = useTranslations('Dashboard');
  const text = linkedText(t, data, names);
  if (!text) return null;
  return (
    <div className="mt-6 flex flex-col gap-1 rounded-2xl bg-orange-50 px-5 py-4 text-sm leading-6 text-navy/80 sm:flex-row sm:gap-4">
      <b className="shrink-0 text-[#9C4E0C]">{t('report.linked.title')}</b>
      <span>{text}</span>
    </div>
  );
}

/* ---------- 08: for analysts ---------- */

/** The "Methods" paragraphs. */
export function methodLines(t: Translate, data: CompareRunData): string[] {
  const backbone = backboneSensor(data);
  return [
    t('report.analysts.methodBands'),
    t('report.analysts.methodHotspots', {
      piece: HOTSPOT_SETTINGS.pieceM,
      local: HOTSPOT_SETTINGS.localM / 1000,
      ratio: HOTSPOT_SETTINGS.ratio,
      floor: HOTSPOT_SETTINGS.floor,
      max: HOTSPOT_SETTINGS.maxLengthM / 1000,
      warmup: HOTSPOT_SETTINGS.warmupMs / 60_000,
    }),
    ...(backbone && data.sensors.length > 1
      ? [t('report.analysts.methodBackbone', {sensor: backbone.name, snap: HOTSPOT_SETTINGS.snapM})]
      : []),
  ];
}

export function AnalystsSection({runId, data, names}: {runId: number; data: CompareRunData; names: Array<string | null> | undefined}) {
  const t = useTranslations('Dashboard');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const backbone = backboneSensor(data);

  async function download(kind: 'readings' | 'observations' | 'hotspotsCsv' | 'hotspotsGeo') {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'readings') {
        downloadTextFile(`run-${runId}-readings.csv`, readingsToCsv(await fetchAllRunReadings(runId)));
      } else if (kind === 'observations') {
        downloadTextFile(`run-${runId}-observations.csv`, observationsToCsv(await fetchAllRunObservations(runId)));
      } else if (data.hotspots) {
        const list = data.hotspots.hotspots.map((h) => names?.[h.rank - 1] ?? '');
        if (kind === 'hotspotsCsv') downloadTextFile(`run-${runId}-hotspots.csv`, hotspotsToCsv(data.hotspots, list));
        else
          downloadTextFile(
            `run-${runId}-hotspots.geojson`,
            JSON.stringify(hotspotsToGeoJson(data.hotspots, list)),
            'application/geo+json',
          );
      }
    } catch {
      setError(t('report.analysts.downloadError'));
    } finally {
      setBusy(null);
    }
  }

  const chip =
    'inline-flex items-center gap-1.5 rounded-full border border-navy/12 px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-orange hover:text-orange disabled:opacity-50';
  return (
    <Section icon={Microscope} number="08" eyebrow={t('report.analysts.eyebrow')} title={t('report.analysts.title')}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-navy/10 text-[10.5px] uppercase tracking-[0.06em] text-navy/55">
              <th className="px-2.5 py-2 text-left font-semibold">{t('report.sensor')}</th>
              <th className="px-2.5 py-2 text-right font-semibold">{t('report.analysts.recorded')}</th>
              <th className="px-2.5 py-2 text-right font-semibold">{t('report.analysts.readings')}</th>
              <th className="px-2.5 py-2 text-right font-semibold">{t('report.stat.mean')}</th>
              <th className="px-2.5 py-2 text-right font-semibold">{t('report.stat.median')}</th>
              <th className="px-2.5 py-2 text-right font-semibold">P95</th>
              <th className="px-2.5 py-2 text-right font-semibold">{t('report.stat.max')}</th>
            </tr>
          </thead>
          <tbody>
            {data.sensors.map((sensor) => {
              const s = sensorSummary(sensor);
              const first = sensor.points[0];
              const last = sensor.points[sensor.points.length - 1];
              return (
                <tr key={sensor.key} className="border-b border-navy/5">
                  <td className="px-2.5 py-2 text-left font-semibold text-navy">
                    {sensor.name}
                    {sensor === backbone && data.sensors.length > 1 ? (
                      <span className="ml-1.5 text-[11px] font-normal text-navy/55">{t('report.analysts.backbone')}</span>
                    ) : null}
                    {sensor.sessions > 1 ? (
                      <span className="ml-1.5 text-[11px] font-normal text-navy/55">
                        {t('report.analysts.sessions', {count: sensor.sessions})}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-2.5 py-2 text-right">{first && last ? `${clock(first.t)}–${clock(last.t)}` : '—'}</td>
                  <td className="px-2.5 py-2 text-right">
                    {sensor.stored < sensor.readings
                      ? t('report.analysts.ofReported', {stored: sensor.stored.toLocaleString(), reported: sensor.readings.toLocaleString()})
                      : sensor.points.length.toLocaleString()}
                  </td>
                  <td className="px-2.5 py-2 text-right">{fmt1(s?.mean)}</td>
                  <td className="px-2.5 py-2 text-right">{fmt1(s?.median)}</td>
                  <td className="px-2.5 py-2 text-right">{fmt0(s?.p95)}</td>
                  <td className="px-2.5 py-2 text-right">{fmt0(s?.max)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="space-y-1.5 text-[13px] leading-6 text-navy/75">
          <p className="font-semibold text-navy">{t('report.analysts.methods')}</p>
          {methodLines(t, data).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div>
          <p className="text-[13px] font-semibold text-navy">{t('report.analysts.downloads')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={chip} disabled={busy != null} onClick={() => void download('readings')}>
              <Download size={13} aria-hidden /> {t('report.analysts.readingsCsv')}
            </button>
            {data.observations.total ? (
              <button type="button" className={chip} disabled={busy != null} onClick={() => void download('observations')}>
                <Download size={13} aria-hidden /> {t('report.analysts.observationsCsv')}
              </button>
            ) : null}
            {data.hotspots?.hotspots.length ? (
              <>
                <button type="button" className={chip} disabled={busy != null} onClick={() => void download('hotspotsCsv')}>
                  <Download size={13} aria-hidden /> {t('report.analysts.hotspotsCsv')}
                </button>
                <button type="button" className={chip} disabled={busy != null} onClick={() => void download('hotspotsGeo')}>
                  <Download size={13} aria-hidden /> {t('report.analysts.hotspotsGeo')}
                </button>
              </>
            ) : null}
          </div>
          {busy ? <p className="mt-2 text-xs text-navy/55">{t('report.analysts.preparing')}</p> : null}
          {error ? <p className="mt-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </div>
    </Section>
  );
}

/* ---------- heat stress (only for runs with heat-logger data) ---------- */

export const heatLevel = (t: Translate, value: number) => t(`report.heatIndex.b${heatBandIndex(value)}` as 'report.heatIndex.b0');

/** The heat-stress sentence (the page and any export share it). */
export function heatFindingText(t: Translate, data: CompareRunData): string | null {
  const hi = data.heatIndex;
  if (!hi) return null;
  const hot = hi.minutes.slice(2).reduce((sum, m) => sum + m, 0);
  return `${t('report.heatIndex.finding', {
    typical: fmt1(hi.typical),
    level: heatLevel(t, hi.typical),
    max: fmt1(hi.max),
    maxLevel: heatLevel(t, hi.max),
  })} ${hot >= 0.5 ? t('report.heatIndex.findingExtreme', {minutes: Math.round(hot)}) : t('report.heatIndex.findingNoExtreme')}`;
}

function heatMapLayers(t: Translate, data: CompareRunData, names: Names) {
  const result = data.heatHotspots;
  const logger = data.sensors.find((s) => s.key === result?.backboneKey) ?? data.sensors.find((s) => s.heat.length) ?? null;
  const route: ColoredPoint[] = (logger?.heat ?? []).map((p) => ({
    lat: p.lat,
    lon: p.lon,
    color: heatBand(heatIndexC(p.temp, p.hum)).color,
  }));
  const hotspots: MapHotspot[] = (result?.hotspots ?? []).map((h) => ({
    rank: h.rank,
    line: h.line,
    pin: h.pin,
    color: heatBand(h.mean).color,
    confirmed: h.confirmed,
    repeat: false,
    numbered: h.rank <= HOTSPOT_PINS,
    tooltip: `${h.rank}. ${hotspotName(t, h, names)} · +${fmt1(h.ratio)} °C`,
  }));
  const frame: Array<[number, number]> = route.map((p) => [p.lat, p.lon]);
  return {route, frame: frame.length ? frame : frameOf(data), hotspots};
}

function HeatHotspotCard({data, hotspot, names}: {data: CompareRunData; hotspot: Hotspot; names: Names}) {
  const t = useTranslations('Dashboard');
  const text = hotspotCardText(t, hotspot, names);
  const band = heatBand(hotspot.mean);
  const first = hotspot.rank === 1;
  const photos = hotspotObservations(data, hotspot)
    .filter((o) => o.photo)
    .slice(0, 4);
  return (
    <div className={cn('flex flex-col overflow-hidden rounded-2xl border sm:flex-row', first ? 'border-orange' : 'border-navy/10')}>
      {photos.length ? (
        <div className="grid shrink-0 grid-cols-2 gap-0.5 bg-navy/5 sm:w-56">
          {photos.map((o) => (
            <a key={o.id} href={o.photo!} target="_blank" rel="noreferrer" className="block aspect-square">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={o.photo!}
                alt={o.tags.join(', ') || t('report.observationPhotoAlt')}
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden';
                }}
                className="h-full w-full object-cover"
              />
            </a>
          ))}
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-2.5 p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-white',
              first ? 'bg-orange' : 'bg-navy',
            )}
          >
            {hotspot.rank}
          </span>
          <h3 className="text-[17px] font-semibold text-navy">{text.name}</h3>
          <span className="text-sm text-navy/50">· {text.where}</span>
          <Tag>{text.kind}</Tag>
          <Tag tone={hotspot.confirmed ? 'green' : 'amber'}>
            {hotspot.confirmed
              ? t('report.heatIndex.confirmedBy', {seen: hotspot.seenBy.length, passed: hotspot.passedBy.length})
              : t('report.heatIndex.oneLoggerTag')}
          </Tag>
        </div>
        <div className="flex flex-wrap gap-2">
          <Tag tone="red">{t('report.heatIndex.above', {diff: fmt1(hotspot.ratio)})}</Tag>
          <span
            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
            style={{background: band.tint, color: band.text}}
          >
            {t('report.heatIndex.felt', {value: fmt1(hotspot.mean), level: heatLevel(t, hotspot.mean)})}
          </span>
          <Tag>{t('report.heatIndex.peak', {value: fmt1(hotspot.peak)})}</Tag>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
          <dt className="text-navy/55">{t('report.hotspots.when')}</dt>
          <dd className="font-medium text-navy">{text.when}</dd>
          <dt className="text-navy/55">{t('report.hotspots.saw')}</dt>
          <dd className="font-medium text-navy">{text.saw}</dd>
        </dl>
      </div>
    </div>
  );
}

export function HeatStressBlock({data}: {data: CompareRunData}) {
  const t = useTranslations('Dashboard');
  const [showAll, setShowAll] = useState(false);
  const nameMap = useHotspotNames([data], HOTSPOT_PINS, 'heat');
  const names = nameMap[data.runId];
  const layers = useMemo(() => heatMapLayers(t, data, names), [t, data, names]);
  const hi = data.heatIndex;
  if (!hi) return null;
  const result = data.heatHotspots;
  const S = HEAT_HOTSPOT_SETTINGS;
  const total = hi.minutes.reduce((sum, m) => sum + m, 0);
  const hot = hi.minutes.slice(2).reduce((sum, m) => sum + m, 0);
  const mostIndex = hi.minutes.indexOf(Math.max(...hi.minutes));
  const span = runWindow(data);
  const walkMin = span ? (span.end - span.start) / 60_000 : 0;
  const checks = [
    t('report.heatIndex.checkLoggers', {count: hi.loggers, readings: hi.readings.toLocaleString()}),
    walkMin > 0 ? t('report.heatIndex.checkCoverage', {share: Math.min(100, Math.round((100 * total) / walkMin))}) : null,
    t('report.heatIndex.checkShade'),
  ].filter((line): line is string => Boolean(line));
  const list = result ? (showAll ? result.hotspots : result.hotspots.slice(0, HOTSPOT_CARDS)) : [];
  const voters = result?.sensors.length ?? hi.loggers;
  const typicalBand = heatBand(hi.typical);
  const maxBand = heatBand(hi.max);
  return (
    <div className="mb-8 flex flex-col gap-5">
      <div>
        <h3 className="mb-1 text-sm font-semibold uppercase tracking-[0.08em] text-navy/70">{t('report.heatIndex.title')}</h3>
        <p className="max-w-4xl text-[13px] leading-6 text-navy/60">{t('report.heatIndex.note')}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {label: t('report.heatIndex.typical'), value: `${fmt1(hi.typical)} °C`, note: heatLevel(t, hi.typical), band: typicalBand},
          {label: t('report.heatIndex.hottest'), value: `${fmt1(hi.max)} °C`, note: heatLevel(t, hi.max), band: maxBand},
          {label: t('report.heatIndex.level'), value: t(`report.heatIndex.b${mostIndex}` as 'report.heatIndex.b0'), note: t('report.heatIndex.minutes', {count: Math.round(hi.minutes[mostIndex])}), band: HEAT_BANDS[mostIndex]},
          {
            label: t('report.heatIndex.extreme'),
            value: hot >= 0.5 ? t('report.heatIndex.minutes', {count: Math.round(hot)}) : t('report.heatIndex.none'),
            note: t('report.heatIndex.loggers', {count: hi.loggers}),
            band: hot >= 0.5 ? HEAT_BANDS[2] : HEAT_BANDS[0],
          },
        ].map((tile) => (
          <div
            key={tile.label}
            className="rounded-2xl border border-navy/10 bg-white p-5 shadow-[0_12px_30px_-24px_rgba(1,19,67,0.5)]"
            style={{boxShadow: `inset 4px 0 0 ${tile.band.color}`}}
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-navy/45">{tile.label}</p>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-navy">{tile.value}</p>
            <p className="mt-1 text-xs font-semibold" style={{color: tile.band.text}}>
              {tile.note}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-navy/10 p-4 md:p-5">
        <p className="text-sm font-semibold text-navy">
          {t('report.heatIndex.timeTitle')} <span className="font-normal text-navy/55">· {t('report.heatIndex.timeNote')}</span>
        </p>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-navy/5">
          {total > 0
            ? hi.minutes.map((m, i) =>
                m > 0 ? <span key={i} style={{width: `${(100 * m) / total}%`, background: HEAT_BANDS[i].color}} /> : null,
              )
            : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-navy/75">
          {HEAT_BANDS.map((band, i) => (
            <span key={band.label} className={cn('inline-flex items-center gap-1.5', hi.minutes[i] < 0.5 && 'text-navy/40')}>
              <span className="h-2.5 w-2.5 rounded-full" style={{background: band.color}} />
              {t(`report.heatIndex.b${i}` as 'report.heatIndex.b0')} · <b>{t('report.heatIndex.minutes', {count: Math.round(hi.minutes[i])})}</b>
            </span>
          ))}
        </div>
        <p className="mt-3 text-[14px] leading-6 text-navy/80">{heatFindingText(t, data)}</p>
      </div>

      {result ? (
        <div>
          <h3 className="mb-1 text-sm font-semibold uppercase tracking-[0.08em] text-navy/70">{t('report.heatIndex.hotspotsTitle')}</h3>
          <p className="max-w-4xl text-[14px] leading-6 text-navy/70">
            {t('report.heatIndex.hotspotsIntro', {
              piece: S.pieceM,
              diff: S.ratio,
              floor: S.floor,
              absolute: S.absolute,
              typical: fmt1(result.typical),
            })}{' '}
            {voters > 1 ? t('report.heatIndex.vote', {count: voters}) : t('report.heatIndex.oneLogger')}
          </p>
          <p className="mb-2 mt-4 text-sm font-semibold text-navy">
            {t('report.heatIndex.mapTitle')}{' '}
            <span className="font-normal text-navy/55">· {t('report.heatIndex.mapSubtitle', {count: voters})}</span>
          </p>
          <CompareMap
            route={layers.route}
            frame={layers.frame}
            observations={[]}
            hotspots={layers.hotspots}
            label={t('report.heatIndex.mapTitle')}
            className="h-[320px] rounded-2xl md:h-[420px]"
          >
            <div className="pointer-events-none absolute left-3 top-3 z-[500] hidden flex-col gap-1 rounded-xl bg-white/95 px-3 py-2.5 text-[11px] text-navy/75 shadow sm:flex">
              {HEAT_BANDS.map((band, i) => (
                <span key={band.label} className="flex items-center gap-2">
                  <span className="h-[6px] w-6 rounded" style={{background: band.color}} />
                  {t(`report.heatIndex.b${i}` as 'report.heatIndex.b0')}
                </span>
              ))}
            </div>
          </CompareMap>
          {result.hotspots.length ? (
            <div className="mt-4 flex flex-col gap-3">
              {list.map((h) => (
                <HeatHotspotCard key={h.rank} data={data} hotspot={h} names={names} />
              ))}
              {result.hotspots.length > HOTSPOT_CARDS ? (
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="self-start rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy hover:border-orange hover:text-orange"
                >
                  {showAll ? t('report.hotspots.showFewer') : t('report.hotspots.showAll', {count: result.hotspots.length})}
                </button>
              ) : null}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-navy/[0.035] p-5 text-sm leading-6 text-navy/75">
              {t('report.heatIndex.hotspotsNone', {typical: fmt1(result.typical)})}
            </p>
          )}
        </div>
      ) : null}

      <DataChecksBox checks={checks} title={t('report.heatIndex.checksTitle')} />
    </div>
  );
}
