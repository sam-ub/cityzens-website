'use client';

import {useEffect, useMemo, useState, type CSSProperties} from 'react';
import {
  BarChart3,
  Camera,
  Download,
  Edit3,
  Flame,
  Lightbulb,
  Loader2,
  Microscope,
  Route,
  Save,
  Sparkles,
  Table2,
  Users,
  X,
} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import '@/components/data-portal/data-portal.css';
import {CompareMap} from '@/components/data-portal/CompareMap';
import SensorTrackMap, {TRACK_LEGEND} from '@/components/dashboard/SensorTrackMap';
import type {PortalRunOption} from '@/data/portal-runs';
import {loadCompareRun, WHO_PM25_24H, type CompareRunData} from '@/lib/runs/compare-data';
import {findRepeatHotspots, HOTSPOT_SETTINGS, hotspotsToCsv, type Hotspot, type HotspotRepeat} from '@/lib/runs/hotspots';
import {
  alongRoute,
  backboneSensor,
  binMedians,
  clock,
  partOfDay,
  runDataChecks,
  runPeak,
  runSummary,
  runWindow,
  sensorSummary,
  sharedObservations,
  sharedRouteGroup,
  sharedRouteM,
  sortedTags,
  type PmSummary,
} from '@/lib/runs/report-analysis';
import {downloadTextFile, toCsv} from '@/lib/runs/run-data';
import {cn} from '@/lib/utils';
import {ReportLineChart} from './ReportLineChart';
import {HotspotLegend, hotspotMapLayers} from './RunReportSections';
import {
  BandBar,
  bandName,
  checkText,
  DataChecksBox,
  fmt0,
  fmt1,
  hotspotName,
  MiniStat,
  ratioText,
  Section,
  Tag,
  useHotspotNames,
  type Translate,
} from './shared';

/** Run colours, in the order the runs were picked (same as the compare page). */
const RUN_COLORS = ['#011343', '#25A9E0', '#F3722E', '#2EA35B'];
const HOTSPOT_LIST = 3;
const HOTSPOT_PINS = 5;

type LoadState = {status: 'loading'} | {status: 'error'} | {status: 'ready'; data: CompareRunData};

type RunView = {
  run: PortalRunOption;
  data: CompareRunData;
  color: string;
  summary: PmSummary | null;
  span: {start: number; end: number} | null;
};

type Draft = {headline: string; findings: string[]; recommendations: string[]; ask: string};

function longDate(date: string | null, locale: string) {
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(locale, {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'});
}

function listFormat(items: string[], locale: string) {
  try {
    return new Intl.ListFormat(locale, {style: 'long', type: 'conjunction'}).format(items);
  } catch {
    return items.join(', ');
  }
}

const toLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.replace(/^\s*[•\-]\s*/, '').trim())
    .filter(Boolean);

/* ---------- the draft: built from the numbers, editable ---------- */

function buildDraft(
  t: Translate,
  views: RunView[],
  names: Record<number, Array<string | null>>,
  sharedObs: Array<{a: number; b: number; count: number}>,
): Draft {
  const valid = views.filter((v) => v.summary);
  if (!valid.length) return {headline: '', findings: [], recommendations: [], ask: ''};
  const dirtiest = [...valid].sort((a, b) => b.summary!.mean - a.summary!.mean)[0];
  const nameOf = (v: RunView) => v.run.name;
  const placeOf = (v: RunView, h: Hotspot) => hotspotName(t, h, names[v.data.runId]);

  const allHotspots = views.flatMap((v) => (v.data.hotspots?.hotspots ?? []).map((h) => ({v, h})));
  const worst = [...allHotspots].sort((a, b) => b.h.ratio - a.h.ratio)[0];

  const headline = [
    dirtiest.summary!.aboveWho >= 99.5
      ? t('report.cmp.headlineAllAbove', {run: nameOf(dirtiest), count: valid.length})
      : t('report.cmp.headline', {
          run: nameOf(dirtiest),
          count: valid.length,
          mean: fmt1(dirtiest.summary!.mean),
          share: Math.round(dirtiest.summary!.aboveWho),
        }),
    worst
      ? t('report.cmp.headlineHotspot', {place: placeOf(worst.v, worst.h), run: nameOf(worst.v), ratio: ratioText(worst.h.ratio)})
      : t('report.cmp.headlineNoHotspots'),
  ].join(' ');

  const findings: string[] = [
    t('report.cmp.fDirtiest', {
      run: nameOf(dirtiest),
      mean: fmt1(dirtiest.summary!.mean),
      share: Math.round(dirtiest.summary!.aboveWho),
    }),
  ];
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const [a, b] = valid[i].summary!.mean >= valid[j].summary!.mean ? [valid[i], valid[j]] : [valid[j], valid[i]];
      if (!a.run.date || a.run.date !== b.run.date) continue;
      const ratio = a.summary!.mean / b.summary!.mean;
      if (ratio < 1.2) continue;
      findings.push(
        t('report.cmp.fSameDay', {
          a: nameOf(a),
          b: nameOf(b),
          ratio: ratio.toFixed(1),
          meanA: fmt1(a.summary!.mean),
          meanB: fmt1(b.summary!.mean),
        }),
      );
    }
  }
  for (const v of views) {
    if (v.data.hotspots && !v.data.hotspots.hotspots.length) {
      findings.push(t('report.cmp.fNoHotspots', {run: nameOf(v), typical: fmt1(v.data.hotspots.typical)}));
    }
  }
  if (worst) {
    findings.push(
      worst.h.confirmed
        ? t('report.cmp.fWorstConfirmed', {
            place: placeOf(worst.v, worst.h),
            run: nameOf(worst.v),
            ratio: ratioText(worst.h.ratio),
            count: worst.h.seenBy.length,
          })
        : t('report.cmp.fWorstSingle', {place: placeOf(worst.v, worst.h), run: nameOf(worst.v), ratio: ratioText(worst.h.ratio)}),
    );
  }
  const leads = views.filter((v) => v.data.hotspots?.hotspots.length && v.data.hotspots.hotspots.every((h) => !h.confirmed));
  for (const v of leads) {
    const places = v.data.hotspots!.hotspots.slice(0, 2).map((h) => placeOf(v, h));
    findings.push(t('report.cmp.fLeads', {run: nameOf(v), places: places.join(', ')}));
  }
  const withTypical = views.filter((v) => v.data.hotspots);
  if (withTypical.length > 1) {
    const cleanest = [...withTypical].sort((a, b) => a.data.hotspots!.typical - b.data.hotspots!.typical)[0];
    if (cleanest !== dirtiest) {
      findings.push(t('report.cmp.fCleanest', {run: nameOf(cleanest), typical: fmt1(cleanest.data.hotspots!.typical)}));
    }
  }

  const recommendations: string[] = [];
  for (const v of leads) {
    const places = v.data.hotspots!.hotspots.slice(0, 2).map((h) => placeOf(v, h));
    recommendations.push(t('report.cmp.rMoreSensors', {run: nameOf(v), places: places.join(', ')}));
  }
  const confirmedWorst = allHotspots.filter((x) => x.h.confirmed).sort((a, b) => b.h.ratio - a.h.ratio)[0];
  if (confirmedWorst) {
    recommendations.push(t('report.cmp.rFollowUp', {place: placeOf(confirmedWorst.v, confirmedWorst.h), run: nameOf(confirmedWorst.v)}));
  }
  const parts = new Map<string, number>();
  for (const v of views) if (v.span) parts.set(partOfDay(v.span.start), (parts.get(partOfDay(v.span.start)) ?? 0) + 1);
  if (parts.size > 1) {
    const common = [...parts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    for (const v of views) {
      if (v.span && partOfDay(v.span.start) !== common) {
        recommendations.push(t('report.cmp.rSameTime', {run: nameOf(v), part: t(`report.cmp.part.${common}`)}));
      }
    }
  }
  for (const pair of sharedObs) {
    const a = views.find((v) => v.data.runId === pair.a);
    const b = views.find((v) => v.data.runId === pair.b);
    if (a && b) recommendations.push(t('report.cmp.rFixObservations', {a: nameOf(a), b: nameOf(b)}));
  }
  if (views.every((v) => !v.data.heat.has_data)) recommendations.push(t('report.cmp.rHeat'));

  return {headline, findings, recommendations, ask: t('report.cmp.askDefault', {run: nameOf(dirtiest)})};
}

/* ---------- small pieces ---------- */

function RunDot({color}: {color: string}) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{background: color}} />;
}

const MINUTE_STEPS = [15, 30, 60, 120, 240, 480];

/** A round step that gives at most `max` ticks between 0 and `end`. */
function tickStep(end: number, steps: number[], max = 7) {
  return steps.find((step) => end / step <= max - 1) ?? steps[steps.length - 1];
}

function minuteTicks(xMax: number) {
  const step = tickStep(xMax, MINUTE_STEPS);
  const ticks: Array<{x: number; label: string}> = [];
  for (let x = 0; x <= xMax; x += step) ticks.push({x, label: x + step > xMax ? `${x} min` : String(x)});
  return ticks;
}

function kmTicks(lengthKm: number) {
  const step = tickStep(lengthKm, [1, 2, 5, 10, 20, 50]);
  const ticks: Array<{x: number; label: string}> = [];
  for (let x = 0; x <= lengthKm; x += step) ticks.push({x, label: `km ${x}`});
  return ticks;
}

function EvidenceColumn({view, xMax}: {view: RunView; xMax: number}) {
  const t = useTranslations('Dashboard');
  const {data, summary, color, span} = view;
  const [sensorKey, setSensorKey] = useState(() => backboneSensor(data)?.key ?? data.sensors[0]?.key ?? '');
  const sensor = data.sensors.find((s) => s.key === sensorKey) ?? data.sensors[0];
  const peak = useMemo(() => runPeak(data), [data]);
  const series = useMemo(() => {
    if (!sensor || !span) return [];
    return binMedians(sensor.points, 60_000).map((p) => [(p.t - span.start) / 60_000, p.v] as [number, number]);
  }, [sensor, span]);
  const windows = (data.hotspots?.hotspots ?? []).slice(0, HOTSPOT_PINS).flatMap((h) =>
    span && Number.isFinite(h.windowStart)
      ? [{from: (h.windowStart - span.start) / 60_000, to: (h.windowEnd - span.start) / 60_000, rank: h.rank}]
      : [],
  );
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-navy/10" style={{borderTop: `4px solid ${color}`}}>
      <div className="flex flex-col gap-2.5 p-4">
        <p className="font-semibold text-navy">{view.run.name}</p>
        {summary ? (
          <>
            <p className="flex items-baseline gap-2">
              <span className="text-[34px] font-semibold leading-none text-navy">{fmt1(summary.mean)}</span>
              <span className="text-xs text-navy/60">{t('report.cmp.averageUnit')}</span>
            </p>
            <p className="text-[12.5px] font-semibold text-[#8A6206]">{bandName(t, summary.mean)}</p>
            <div className="grid grid-cols-3 gap-1.5">
              <MiniStat label={t('report.stat.median')} value={fmt1(summary.median)} />
              <MiniStat label={t('report.stat.peak')} value={fmt0(peak?.pm)} />
              <MiniStat label={t('report.cmp.aboveWhoShort')} value={`${Math.round(summary.aboveWho)}%`} />
            </div>
            <BandBar mix={summary.mix} />
          </>
        ) : (
          <p className="text-sm text-navy/55">{t('report.noAirData')}</p>
        )}
      </div>
      <div className="relative">
        {sensor ? (
          <SensorTrackMap
            key={sensor.key}
            points={sensor.points}
            label={t('report.sensorMapLabel', {name: sensor.name})}
            emptyLabel={t('report.noMapPoints')}
            className="h-60"
          />
        ) : null}
        {data.sensors.length > 1 ? (
          <select
            value={sensor?.key}
            onChange={(event) => setSensorKey(event.target.value)}
            aria-label={t('report.cmp.sensorPick')}
            className="absolute right-2 top-2 z-[500] max-w-[75%] rounded-lg border border-navy/10 bg-white/95 px-2 py-1 text-[11px] font-semibold text-navy shadow"
          >
            {data.sensors.map((s, i) => (
              <option key={s.key} value={s.key}>
                {s.name} · {t('report.cmp.sensorOf', {n: i + 1, count: data.sensors.length})}
              </option>
            ))}
          </select>
        ) : sensor ? (
          <span className="absolute right-2 top-2 z-[500] rounded-lg bg-white/95 px-2 py-1 text-[11px] font-semibold text-navy shadow">
            {sensor.name} · {t('report.cmp.onlySensor')}
          </span>
        ) : null}
      </div>
      <div className="px-3 pb-3 pt-2">
        <ReportLineChart
          series={[{color: '#011343', points: series}]}
          xMax={xMax}
          xTicks={minuteTicks(xMax)}
          windows={windows}
          lines={[
            {y: WHO_PM25_24H, color: '#C62D1E', dash: '3 3'},
            ...(data.hotspots ? [{y: data.hotspots.typical, color: 'rgba(1,19,67,0.6)', dash: '1 3'}] : []),
          ]}
          label={t('report.cmp.chartLabel', {run: view.run.name})}
        />
      </div>
    </div>
  );
}

function HotspotColumn({
  view,
  names,
  repeats,
  runName,
}: {
  view: RunView;
  names: Array<string | null> | undefined;
  repeats: Map<string, HotspotRepeat[]>;
  runName: (id: number) => string;
}) {
  const t = useTranslations('Dashboard');
  const {data, color} = view;
  const layers = useMemo(() => {
    const base = hotspotMapLayers(t, data, names, {routeBy: 'grey', pins: HOTSPOT_PINS});
    return {...base, hotspots: base.hotspots.map((h) => ({...h, repeat: repeats.has(`${data.runId}:${h.rank}`)}))};
  }, [t, data, names, repeats]);
  const list = data.hotspots?.hotspots.slice(0, HOTSPOT_LIST) ?? [];
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-navy/10" style={{borderTop: `4px solid ${color}`}}>
      <div className="flex items-baseline justify-between gap-2 px-4 py-3">
        <span className="font-semibold text-navy">{view.run.name}</span>
        {data.hotspots ? (
          <span className="shrink-0 text-xs text-navy/55">{t('report.cmp.typical', {value: fmt1(data.hotspots.typical)})}</span>
        ) : null}
      </div>
      <CompareMap
        route={layers.route}
        frame={layers.frame}
        observations={[]}
        hotspots={layers.hotspots}
        label={t('report.hotspots.mapTitle')}
        className="h-60"
      />
      <div className="flex flex-col px-4 pb-4 pt-1">
        {!data.hotspots ? (
          <p className="mt-3 text-sm text-navy/55">{t('report.glance.hotspotsUnavailable')}</p>
        ) : list.length ? (
          list.map((h) => {
            const again = repeats.get(`${data.runId}:${h.rank}`) ?? [];
            return (
              <div key={h.rank} className="grid grid-cols-[26px_1fr] gap-2.5 border-t border-navy/5 py-2.5 first:border-t-0">
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white',
                    h.rank === 1 ? 'bg-orange' : 'bg-navy',
                  )}
                >
                  {h.rank}
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <b className="text-[13.5px] text-navy">{hotspotName(t, h, names)}</b>
                  <span className="text-[12.5px] font-semibold text-[#C62D1E]">
                    {t('report.cmp.hotspotLevel', {ratio: ratioText(h.ratio), mean: Math.round(h.mean), peak: Math.round(h.peak)})}
                  </span>
                  <span className="text-xs text-navy/60">
                    {[
                      Number.isFinite(h.windowStart) ? clock(h.windowStart) : null,
                      t('report.hotspots.length', {length: Math.round(h.lengthM)}),
                      t('report.cmp.obsCount', {count: h.observations.length}),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    {h.confirmed ? (
                      <Tag tone="green">{t('report.hotspots.confirmedBy', {seen: h.seenBy.length, passed: h.passedBy.length})}</Tag>
                    ) : (
                      <Tag tone="amber">{t('report.hotspots.oneSensorTag')}</Tag>
                    )}
                    {again.map((r) => (
                      <span
                        key={`${r.runId}:${r.rank}`}
                        className="inline-flex items-center rounded-full bg-[#e8f4fb] px-2 py-0.5 text-[11px] font-semibold text-[#14577a]"
                      >
                        ↻ {t('report.cmp.alsoOn', {run: runName(r.runId), rank: r.rank})}
                      </span>
                    ))}
                  </span>
                </div>
              </div>
            );
          })
        ) : (
          <p className="mt-2 rounded-xl bg-navy/[0.035] p-3 text-[13px] leading-5 text-navy/75">
            {t('report.cmp.noHotspots', {piece: HOTSPOT_SETTINGS.pieceM, ratio: HOTSPOT_SETTINGS.ratio, typical: fmt1(data.hotspots.typical)})}
          </p>
        )}
      </div>
    </div>
  );
}

function ObservationColumn({view, warning}: {view: RunView; warning: string | null}) {
  const t = useTranslations('Dashboard');
  const obs = view.data.observations;
  const total = obs.total || 0;
  const tags = [
    ...sortedTags(obs.tags.negative).map(([tag, n]) => ({tag, n, color: '#DC3B2A'})),
    ...sortedTags(obs.tags.positive).map(([tag, n]) => ({tag, n, color: '#2EA35B'})),
  ]
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);
  const top = tags[0]?.n ?? 1;
  const atHotspots = (view.data.hotspots?.hotspots ?? []).reduce((n, h) => n + h.observations.length, 0);
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-navy/10 p-4" style={{borderTop: `4px solid ${view.color}`}}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold text-navy">{view.run.name}</span>
        <span className="text-2xl font-semibold text-navy">{total.toLocaleString()}</span>
      </div>
      {total ? (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-navy/5">
            <span style={{width: `${(100 * obs.negative) / total}%`, background: '#DC3B2A'}} />
            <span style={{width: `${(100 * obs.positive) / total}%`, background: '#2EA35B'}} />
            <span style={{width: `${(100 * obs.neutral) / total}%`, background: '#A9B3C4'}} />
          </div>
          <p className="text-xs text-navy/65">
            {t('report.glance.observationsNote', {negative: obs.negative, positive: obs.positive, neutral: obs.neutral})}
          </p>
          <div className="grid grid-cols-[minmax(0,130px)_1fr_28px] items-center gap-x-2 gap-y-1.5 text-[12.5px]">
            {tags.map((item) => (
              <div key={`${item.color}${item.tag}`} className="contents">
                <span className="truncate text-navy/80">{item.tag}</span>
                <span className="h-2 rounded-full" style={{width: `${Math.max(6, (100 * item.n) / top)}%`, background: item.color}} />
                <b className="text-right text-navy">{item.n}</b>
              </div>
            ))}
          </div>
          {atHotspots ? (
            <p className="rounded-xl bg-orange-50 px-3 py-2 text-xs leading-5 text-navy/80">{t('report.cmp.obsAtHotspots', {count: atHotspots})}</p>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-navy/55">{t('report.cmp.noObservations')}</p>
      )}
      {warning ? (
        <p className="rounded-xl border border-[#F5E3B5] bg-[#FFFBF0] px-3 py-2 text-xs leading-5 text-[#6B4A00]">{warning}</p>
      ) : null}
    </div>
  );
}

const DOWNLOAD_CHIP =
  'inline-flex items-center gap-1.5 rounded-full border border-navy/12 px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-orange hover:text-orange';
const NO_VIEWS: RunView[] = [];

/* ---------- the report ---------- */

export function CompareReport({runs}: {runs: PortalRunOption[]}) {
  const t = useTranslations('Dashboard');
  const locale = useLocale();
  const [loads, setLoads] = useState<Record<number, LoadState>>({});

  useEffect(() => {
    let cancelled = false;
    for (const run of runs) {
      setLoads((current) => ({...current, [run.id]: {status: 'loading'}}));
      loadCompareRun(run.id)
        .then((data) => {
          if (!cancelled) setLoads((current) => ({...current, [run.id]: {status: 'ready', data}}));
        })
        .catch(() => {
          if (!cancelled) setLoads((current) => ({...current, [run.id]: {status: 'error'}}));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [runs]);

  const loading = runs.some((run) => (loads[run.id]?.status ?? 'loading') === 'loading');
  const failed = runs.filter((run) => loads[run.id]?.status === 'error');

  const views = useMemo<RunView[]>(
    () =>
      loading
        ? NO_VIEWS
        : runs.flatMap((run, index) => {
            const state = loads[run.id];
            if (state?.status !== 'ready') return [];
            return [{run, data: state.data, color: RUN_COLORS[index], summary: runSummary(state.data), span: runWindow(state.data)}];
          }),
    [loading, runs, loads],
  );
  const datas = useMemo(() => views.map((v) => v.data), [views]);
  const names = useHotspotNames(datas, HOTSPOT_LIST);
  const group = useMemo(() => (datas.length > 1 ? sharedRouteGroup(datas) : null), [datas]);
  const along = useMemo(() => (group ? alongRoute(group.ref, group.members) : null), [group]);
  const sharedKm = useMemo(
    () =>
      group ? Math.max(...group.members.filter((m) => m !== group.ref).map((m) => sharedRouteM(group.ref, m))) / 1000 : 0,
    [group],
  );
  const repeats = useMemo(
    () =>
      group
        ? findRepeatHotspots(datas.map((d) => ({runId: d.runId, hotspots: d.hotspots?.hotspots ?? []})))
        : new Map<string, HotspotRepeat[]>(),
    [group, datas],
  );
  const sharedObs = useMemo(() => sharedObservations(datas), [datas]);
  const draft = useMemo(() => buildDraft(t, views, names, sharedObs), [t, views, names, sharedObs]);

  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState<Draft | null>(null);
  const [form, setForm] = useState({headline: '', findings: '', recommendations: '', ask: ''});

  if (loading) {
    return (
      <div className="flex min-h-full items-center justify-center p-6">
        <div className="flex max-w-lg flex-col items-center gap-3 rounded-3xl border border-dashed border-navy/15 bg-white/70 px-8 py-14 text-center">
          <Loader2 className="animate-spin text-orange" size={26} aria-hidden />
          <p className="font-semibold text-navy">{t('report.cmp.loading', {count: runs.length})}</p>
          <p className="text-sm text-navy/55">{t('report.cmp.loadingHint')}</p>
        </div>
      </div>
    );
  }
  if (views.length < 2) {
    return (
      <div className="flex min-h-full items-center justify-center p-6">
        <p role="alert" className="max-w-lg rounded-3xl border border-red-200 bg-white px-8 py-10 text-center text-sm text-red-700">
          {t('report.cmp.loadError', {runs: failed.map((r) => r.name).join(', ')})}
        </p>
      </div>
    );
  }

  const runName = (id: number) => views.find((v) => v.data.runId === id)?.run.name ?? `Run ${id}`;
  const shown = edited ?? draft;

  function startEditing() {
    setForm({
      headline: shown.headline,
      findings: shown.findings.join('\n'),
      recommendations: shown.recommendations.join('\n'),
      ask: shown.ask,
    });
    setEditing(true);
  }

  function saveEditing() {
    setEdited({
      headline: form.headline.trim(),
      findings: toLines(form.findings),
      recommendations: toLines(form.recommendations),
      ask: form.ask.trim(),
    });
    setEditing(false);
  }

  const longest = Math.max(...views.map((v) => (v.span ? (v.span.end - v.span.start) / 60_000 : 0)));
  const minuteStep = tickStep(longest, MINUTE_STEPS);
  const xMax = Math.max(30, Math.ceil(longest / minuteStep) * minuteStep);
  const colsStyle = {'--cols': `repeat(${views.length}, minmax(0, 1fr))`} as CSSProperties;
  const colsClass = 'grid grid-cols-1 gap-4 md:[grid-template-columns:var(--cols)]';
  const partText = (v: RunView) => (v.span ? t(`report.cmp.part.${partOfDay(v.span.start)}`) : null);

  /* data checks: per run, plus the ones only a comparison can see */
  const checks: string[] = [];
  for (const pair of sharedObs) {
    checks.push(t('report.checks.sharedObservations', {a: runName(pair.a), b: runName(pair.b), count: pair.count}));
  }
  for (const v of views) {
    for (const check of runDataChecks(v.run, v.data)) {
      if (check.key === 'noHeat') continue;
      checks.push(`${v.run.name}: ${checkText(t, check)}`);
    }
  }
  const noHeat = views.filter((v) => !v.data.heat.has_data);
  if (noHeat.length) {
    checks.push(
      noHeat.length === views.length
        ? t('report.checks.noHeatAll')
        : t('report.checks.noHeatSome', {runs: listFormat(noHeat.map((v) => v.run.name), locale)}),
    );
  }

  /* the table */
  type Row = {label: string; note?: string; values: string[]; worse?: Array<number | null>};
  const hotspotShare = (v: RunView) => {
    const h = v.data.hotspots;
    return h && h.routeM ? h.hotspots.reduce((n, x) => n + x.lengthM, 0) / h.routeM : null;
  };
  const rows: Row[] = [
    {
      label: t('report.cmp.row.when'),
      values: views.map((v) =>
        [longDate(v.run.date, locale), v.span ? `${clock(v.span.start)}–${clock(v.span.end)}` : null].filter(Boolean).join(' · '),
      ),
    },
    {
      label: t('report.cmp.row.distance'),
      values: views.map((v) => (v.data.hotspots ? `${(v.data.hotspots.routeM / 1000).toFixed(1)} km` : '—')),
    },
    {
      label: t('report.cmp.row.sensors'),
      values: views.map((v) => `${v.data.sensors.length} · ${v.data.sensors.reduce((n, s) => n + s.points.length, 0).toLocaleString()}`),
    },
    {label: t('report.cmp.row.mean'), note: 'µg/m³', values: views.map((v) => fmt1(v.summary?.mean)), worse: views.map((v) => v.summary?.mean ?? null)},
    {
      label: t('report.cmp.row.median'),
      note: t('report.medianNote'),
      values: views.map((v) => fmt1(v.summary?.median)),
      worse: views.map((v) => v.summary?.median ?? null),
    },
    {
      label: t('report.cmp.row.p95'),
      note: t('report.cmp.row.p95Note'),
      values: views.map((v) => fmt0(v.summary?.p95)),
      worse: views.map((v) => v.summary?.p95 ?? null),
    },
    {
      label: t('report.cmp.row.peak'),
      note: t('report.cmp.row.peakNote'),
      values: views.map((v) => fmt0(v.summary?.max)),
      worse: views.map((v) => v.summary?.max ?? null),
    },
    {label: t('report.cmp.row.good'), values: views.map((v) => (v.summary ? `${Math.round(v.summary.mix[0])}%` : '—'))},
    {
      label: t('report.cmp.row.aboveWho'),
      note: t('report.cmp.row.aboveWhoNote'),
      values: views.map((v) => (v.summary ? `${Math.round(v.summary.aboveWho)}%` : '—')),
      worse: views.map((v) => v.summary?.aboveWho ?? null),
    },
    {
      label: t('report.cmp.row.typical'),
      note: t('report.cmp.row.typicalNote'),
      values: views.map((v) => fmt1(v.data.hotspots?.typical)),
      worse: views.map((v) => v.data.hotspots?.typical ?? null),
    },
    {
      label: t('report.cmp.row.hotspots'),
      values: views.map((v) => {
        const list = v.data.hotspots?.hotspots;
        if (!list) return '—';
        if (!list.length) return '0';
        const confirmed = list.filter((h) => h.confirmed).length;
        if (confirmed === list.length) return t('report.cmp.row.allConfirmed', {count: list.length});
        if (confirmed === 0) return t('report.cmp.row.noneConfirmed', {count: list.length});
        return t('report.cmp.row.someConfirmed', {count: list.length, confirmed});
      }),
    },
    {
      label: t('report.cmp.row.share'),
      values: views.map((v) => {
        const share = hotspotShare(v);
        return share == null ? '—' : `${Math.round(100 * share)}%`;
      }),
      worse: views.map(hotspotShare),
    },
    {
      label: t('report.cmp.row.worst'),
      values: views.map((v) => {
        const h = v.data.hotspots?.hotspots[0];
        return h ? t('report.cmp.row.worstValue', {ratio: ratioText(h.ratio), mean: Math.round(h.mean)}) : '–';
      }),
      worse: views.map((v) => v.data.hotspots?.hotspots[0]?.ratio ?? null),
    },
  ];

  function downloadTable() {
    downloadTextFile(
      'cityzens-comparison.csv',
      toCsv(
        ['measure', ...views.map((v) => v.run.name)],
        rows.map((row) => [row.label, ...row.values]),
      ),
    );
  }

  function downloadHotspots() {
    const parts = views
      .filter((v) => v.data.hotspots?.hotspots.length)
      .map((v) => {
        const list = v.data.hotspots!.hotspots.map((h) => names[v.data.runId]?.[h.rank - 1] ?? '');
        const [head, ...lines] = hotspotsToCsv(v.data.hotspots!, list).split('\n');
        const runCell = `"${v.run.name.replace(/"/g, '""')}"`;
        return {head, lines: lines.map((line) => `${v.data.runId},${runCell},${line}`)};
      });
    if (!parts.length) return;
    downloadTextFile(
      'cityzens-comparison-hotspots.csv',
      [`run_id,run_name,${parts[0].head}`, ...parts.flatMap((p) => p.lines)].join('\n'),
    );
  }

  const glanceTile = 'flex flex-col gap-1 rounded-2xl bg-white/[0.07] px-4 py-3.5';
  const glanceLabel = 'text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/60';
  const maxMean = Math.max(...views.map((v) => v.summary?.mean ?? 0));
  const maxWho = Math.max(...views.map((v) => v.summary?.aboveWho ?? 0));
  const singles = views.filter((v) => v.data.sensors.length === 1);
  const sharedAll = group != null && group.members.length === views.length;

  return (
    <article className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <header className="relative overflow-hidden rounded-[2rem] bg-navy px-6 py-9 text-white shadow-xl md:px-10 md:py-12">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan/25 blur-3xl" />
        <div className="absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-orange/25 blur-3xl" />
        <div className="relative">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan ring-1 ring-inset ring-white/15">
                <Sparkles size={12} aria-hidden />
                {t('report.cmp.eyebrow', {count: views.length})}
              </span>
              <h1 className="mt-4 max-w-4xl text-3xl font-semibold leading-tight tracking-tight md:text-[42px]">
                {t('report.cmp.title', {names: listFormat(views.map((v) => v.run.name), locale)})}
              </h1>
              {editing ? (
                <input
                  value={form.headline}
                  onChange={(event) => setForm({...form, headline: event.target.value})}
                  className="mt-4 w-full max-w-3xl rounded-xl border border-orange/40 bg-white px-4 py-3 text-sm text-navy outline-none"
                />
              ) : (
                <p className="mt-4 max-w-3xl text-base leading-7 text-cyan/90 md:text-lg">{shown.headline}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              {editing ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white/80"
                  >
                    <X size={14} /> {t('report.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={saveEditing}
                    className="inline-flex items-center gap-2 rounded-full bg-orange px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Save size={14} /> {t('report.save')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-tour="report-edit"
                  onClick={startEditing}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white transition hover:border-orange hover:text-orange"
                >
                  <Edit3 size={14} /> {t('report.edit')}
                </button>
              )}
            </div>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-6 text-sm text-white/75">
            {views.map((v) => (
              <span key={v.run.id} className="inline-flex items-center gap-2">
                <RunDot color={v.color === '#011343' ? '#ffffff' : v.color} />
                {[v.run.name, longDate(v.run.date, locale), partText(v)].filter(Boolean).join(' · ')}
              </span>
            ))}
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className={glanceTile}>
              <span className={glanceLabel}>{t('report.glance.average')}</span>
              <span className="text-2xl font-semibold leading-tight">
                {views.map((v, i) => (
                  <span key={v.run.id} className={v.summary?.mean === maxMean ? 'text-[#FF9B6B]' : undefined}>
                    {i ? ' · ' : ''}
                    {fmt1(v.summary?.mean)}
                  </span>
                ))}
              </span>
              <span className="text-xs text-white/70">µg/m³</span>
            </div>
            <div className={glanceTile}>
              <span className={glanceLabel}>{t('report.glance.aboveWho')}</span>
              <span className="text-2xl font-semibold leading-tight">
                {views.map((v, i) => (
                  <span key={v.run.id} className={v.summary?.aboveWho === maxWho ? 'text-[#FF9B6B]' : undefined}>
                    {i ? ' · ' : ''}
                    {v.summary ? `${Math.round(v.summary.aboveWho)}%` : '—'}
                  </span>
                ))}
              </span>
              <span className="text-xs text-white/70">{t('report.glance.ofReadings')}</span>
            </div>
            <div className={cn(glanceTile, 'bg-orange/20')}>
              <span className={cn(glanceLabel, 'text-[#FFB48A]')}>{t('report.glance.hotspots')}</span>
              <span className="text-2xl font-semibold leading-tight">
                {views.map((v) => (v.data.hotspots ? v.data.hotspots.hotspots.length : '—')).join(' · ')}
              </span>
              <span className="text-xs text-white/75">{t('report.cmp.ownRoute')}</span>
            </div>
            <div className={glanceTile}>
              <span className={glanceLabel}>{t('report.cmp.sharedStreets')}</span>
              <span className="text-2xl font-semibold leading-tight">{group ? `${sharedKm.toFixed(1)} km` : t('report.cmp.none')}</span>
              <span className="text-xs text-white/70">
                {group ? t('report.cmp.sharedNote', {count: group.members.length}) : t('report.cmp.noSharedNote')}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="mt-6 space-y-6">
        <Section
          icon={Users}
          number="01"
          eyebrow=""
          title={sharedAll ? t('report.cmp.runsTitleShared', {count: views.length}) : t('report.cmp.runsTitle', {count: views.length})}
        >
          <div className={colsClass} style={colsStyle}>
            {views.map((v) => (
              <div
                key={v.run.id}
                className="flex min-w-0 flex-col gap-2 rounded-2xl border border-navy/10 p-4"
                style={{borderTop: `4px solid ${v.color}`}}
              >
                <h3 className="font-semibold text-navy">{v.run.name}</h3>
                <p className="text-[13px] text-navy/60">
                  {[longDate(v.run.date, locale), v.span ? t('report.sensorsTime', {from: clock(v.span.start), to: clock(v.span.end)}) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {v.run.startingAddress ? <p className="text-[12.5px] leading-5 text-navy/70">{v.run.startingAddress}</p> : null}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    v.data.hotspots ? t('report.cmp.kmRecorded', {km: (v.data.hotspots.routeM / 1000).toFixed(1)}) : null,
                    v.run.participants ? t('report.cmp.cityzens', {count: v.run.participants}) : null,
                    t('report.cmp.sensorsReadings', {
                      count: v.data.sensors.length,
                      readings: v.data.sensors.reduce((n, s) => n + s.points.length, 0).toLocaleString(),
                    }),
                    t('report.cmp.observationsChip', {count: v.data.observations.total}),
                  ]
                    .filter((chip): chip is string => Boolean(chip))
                    .map((chip) => (
                      <span key={chip} className="rounded-full bg-navy/[0.05] px-2.5 py-1 text-xs font-medium text-navy/70">
                        {chip}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-3 rounded-2xl bg-navy/[0.035] p-4 md:grid-cols-[200px_1fr] md:p-5">
            <b className="text-sm text-navy">{t('report.cmp.before')}</b>
            <ul className="space-y-1.5 text-[13.5px] leading-6 text-navy/80">
              <li>
                {group
                  ? t('report.cmp.beforeShared', {
                      runs: listFormat(group.members.map((m) => runName(m.runId)), locale),
                      km: sharedKm.toFixed(1),
                    })
                  : t('report.cmp.beforePlaces')}
              </li>
              <li>
                {t('report.cmp.beforeTimes', {
                  list: views.map((v) => [v.run.name, longDate(v.run.date, locale), partText(v)].filter(Boolean).join(', ')).join('; '),
                })}
              </li>
              <li>
                {singles.length
                  ? t('report.cmp.beforeSensorsSingle', {
                      counts: views.map((v) => v.data.sensors.length).join(', '),
                      runs: listFormat(singles.map((v) => v.run.name), locale),
                    })
                  : t('report.cmp.beforeSensors', {counts: views.map((v) => v.data.sensors.length).join(', ')})}
              </li>
            </ul>
          </div>
        </Section>

        <Section icon={BarChart3} number="02" eyebrow="" title={t('report.cmp.evidenceTitle')}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-navy/65">{t('report.cmp.evidenceIntro')}</p>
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
          <div className={colsClass} style={colsStyle}>
            {views.map((v) => (
              <EvidenceColumn key={v.run.id} view={v} xMax={xMax} />
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-navy/55">{t('report.cmp.evidenceCaption', {xMax})}</p>
        </Section>

        <Section icon={Table2} number="03" eyebrow="" title={t('report.cmp.tableTitle')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-navy/10">
                  <th className="w-[30%] px-2.5 py-2" />
                  {views.map((v) => (
                    <th key={v.run.id} className="px-2.5 py-2 text-right text-[10.5px] font-semibold uppercase tracking-[0.06em] text-navy/60">
                      <span className="inline-flex items-center gap-1.5">
                        <RunDot color={v.color} />
                        {v.run.name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const nums = row.worse?.filter((n): n is number => n != null) ?? [];
                  const max = nums.length > 1 ? Math.max(...nums) : null;
                  const unique = max != null && nums.filter((n) => n === max).length === 1;
                  return (
                    <tr key={row.label} className="border-b border-navy/5">
                      <td className="px-2.5 py-2 text-left">
                        <b className="text-navy">{row.label}</b>
                        {row.note ? <span className="block text-[11.5px] text-navy/55">{row.note}</span> : null}
                      </td>
                      {row.values.map((value, i) => (
                        <td key={i} className={cn('px-2.5 py-2 text-right', unique && row.worse?.[i] === max && 'font-bold text-[#C62D1E]')}>
                          {value}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-navy/55">{t('report.cmp.tableNote')}</p>
        </Section>

        {group && along ? (
          <Section icon={Route} number="04" eyebrow="" title={t('report.cmp.alongTitle')}>
            <p className="mb-4 text-[13.5px] leading-6 text-navy/70">
              {t('report.cmp.alongIntro', {ref: runName(group.ref.runId), km: (along.lengthM / 1000).toFixed(1), piece: along.pieceM})}
            </p>
            <div className="mb-2 flex flex-wrap gap-4 text-xs text-navy/70">
              {along.series.map((s) => {
                const v = views.find((x) => x.data.runId === s.runId);
                return v ? (
                  <span key={s.runId} className="inline-flex items-center gap-1.5">
                    <span className="h-1 w-5 rounded" style={{background: v.color}} />
                    {v.run.name}
                  </span>
                ) : null;
              })}
            </div>
            <div className="max-w-4xl">
              <ReportLineChart
                series={along.series.map((s) => ({
                  color: views.find((x) => x.data.runId === s.runId)?.color ?? '#011343',
                  points: s.values.map((value, i) => [((i + 0.5) * along.pieceM) / 1000, value] as [number, number | null]),
                }))}
                xMax={along.lengthM / 1000}
                xTicks={kmTicks(along.lengthM / 1000)}
                lines={[{y: WHO_PM25_24H, color: '#C62D1E', dash: '3 3'}]}
                width={760}
                height={220}
                label={t('report.cmp.alongTitle')}
              />
            </div>
          </Section>
        ) : (
          <Section icon={Route} number="04" eyebrow="" title={t('report.cmp.alongHidden')} muted>
            <p className="max-w-3xl text-[14px] leading-7 text-navy/60">{t('report.cmp.alongHiddenBody')}</p>
          </Section>
        )}

        <Section icon={Flame} number="05" eyebrow="" title={t('report.cmp.hotspotsTitle')} highlight>
          <p className="mb-4 max-w-4xl text-[14.5px] leading-7 text-navy/70">
            {t('report.cmp.hotspotsIntro', {ratio: HOTSPOT_SETTINGS.ratio, floor: HOTSPOT_SETTINGS.floor})}
          </p>
          <div className={colsClass} style={colsStyle}>
            {views.map((v) => (
              <HotspotColumn key={v.run.id} view={v} names={names[v.data.runId]} repeats={repeats} runName={runName} />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <HotspotLegend routeBy="grey" />
            <p className="max-w-xl rounded-xl bg-navy/[0.035] px-4 py-3 text-[13px] leading-5 text-navy/75">
              <b className="text-navy">{t('report.cmp.repeatsTitle')}</b>{' '}
              {group
                ? repeats.size
                  ? t('report.cmp.repeatsSome', {count: repeats.size})
                  : t('report.cmp.repeatsNone')
                : t('report.cmp.repeatsNoOverlap')}
            </p>
          </div>
        </Section>

        <Section icon={Camera} number="06" eyebrow="" title={t('report.cmp.observationsTitle')}>
          <div className={colsClass} style={colsStyle}>
            {views.map((v) => {
              const pair = sharedObs.find((p) => p.a === v.data.runId || p.b === v.data.runId);
              const other = pair ? runName(pair.a === v.data.runId ? pair.b : pair.a) : null;
              return (
                <ObservationColumn
                  key={v.run.id}
                  view={v}
                  warning={pair && other ? t('report.cmp.sharedObsWarning', {count: pair.count, other}) : null}
                />
              );
            })}
          </div>
        </Section>

        <Section icon={Lightbulb} number="07" eyebrow="" title={t('report.summaryTitle')}>
          <p className="mb-4 text-xs text-navy/55">{t('report.cmp.draftNote')}</p>
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-navy/45">{t('report.findingsTitle')}</h3>
              {editing ? (
                <textarea
                  value={form.findings}
                  onChange={(event) => setForm({...form, findings: event.target.value})}
                  className="mt-3 min-h-40 w-full rounded-xl border border-orange/30 bg-orange-50/40 px-4 py-3 text-sm leading-7 text-navy outline-none"
                />
              ) : (
                <ol className="mt-3 space-y-3">
                  {shown.findings.map((line, i) => (
                    <li key={i} className="flex gap-3 text-sm leading-7 text-navy/75">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white">
                        {i + 1}
                      </span>
                      {line}
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-navy/45">{t('report.recommendationsTitle')}</h3>
              {editing ? (
                <textarea
                  value={form.recommendations}
                  onChange={(event) => setForm({...form, recommendations: event.target.value})}
                  className="mt-3 min-h-40 w-full rounded-xl border border-orange/30 bg-orange-50/40 px-4 py-3 text-sm leading-7 text-navy outline-none"
                />
              ) : (
                <ul className="mt-3 space-y-3">
                  {shown.recommendations.map((line, i) => (
                    <li key={i} className="flex gap-3 text-sm leading-7 text-navy/75">
                      <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-cyan" />
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {editing || shown.ask ? (
            <div className="mt-6 rounded-2xl bg-gradient-to-br from-orange to-orange-600 p-5 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70">{t('report.ask')}</p>
              {editing ? (
                <textarea
                  value={form.ask}
                  onChange={(event) => setForm({...form, ask: event.target.value})}
                  className="mt-2 min-h-20 w-full rounded-xl bg-white px-4 py-3 text-sm text-navy outline-none"
                />
              ) : (
                <p className="mt-1.5 text-lg font-medium leading-8">{shown.ask}</p>
              )}
            </div>
          ) : null}
        </Section>

        <Section icon={Microscope} number="08" eyebrow="" title={t('report.cmp.analystsTitle')}>
          <DataChecksBox title={t('report.checks.title', {count: checks.length})} checks={checks} />
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-navy/10 text-[10.5px] uppercase tracking-[0.06em] text-navy/55">
                  <th className="px-2.5 py-2 text-left font-semibold">{t('report.run')}</th>
                  <th className="px-2.5 py-2 text-left font-semibold">{t('report.sensor')}</th>
                  <th className="px-2.5 py-2 text-right font-semibold">{t('report.analysts.recorded')}</th>
                  <th className="px-2.5 py-2 text-right font-semibold">{t('report.analysts.readings')}</th>
                  <th className="px-2.5 py-2 text-right font-semibold">{t('report.stat.mean')}</th>
                  <th className="px-2.5 py-2 text-right font-semibold">{t('report.stat.median')}</th>
                  <th className="px-2.5 py-2 text-right font-semibold">{t('report.stat.max')}</th>
                </tr>
              </thead>
              <tbody>
                {views.flatMap((v) => {
                  const backbone = backboneSensor(v.data);
                  return v.data.sensors.map((sensor, i) => {
                    const s = sensorSummary(sensor);
                    const first = sensor.points[0];
                    const last = sensor.points[sensor.points.length - 1];
                    return (
                      <tr key={`${v.run.id}:${sensor.key}`} className="border-b border-navy/5">
                        <td className="px-2.5 py-2 text-left">
                          {i === 0 ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-navy">
                              <RunDot color={v.color} />
                              {v.run.name}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2.5 py-2 text-left">
                          {sensor.name}
                          {sensor === backbone && v.data.sensors.length > 1 ? (
                            <span className="ml-1.5 text-[11px] text-navy/55">{t('report.analysts.backbone')}</span>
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
                        <td className="px-2.5 py-2 text-right">{fmt0(s?.max)}</td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="space-y-1.5 text-[13px] leading-6 text-navy/75">
              <p className="font-semibold text-navy">{t('report.analysts.methods')}</p>
              <p>{t('report.analysts.methodBands')}</p>
              <p>
                {t('report.analysts.methodHotspots', {
                  piece: HOTSPOT_SETTINGS.pieceM,
                  local: HOTSPOT_SETTINGS.localM / 1000,
                  ratio: HOTSPOT_SETTINGS.ratio,
                  floor: HOTSPOT_SETTINGS.floor,
                  max: HOTSPOT_SETTINGS.maxLengthM / 1000,
                  warmup: HOTSPOT_SETTINGS.warmupMs / 60_000,
                })}
              </p>
              <p>{t('report.cmp.methodShared')}</p>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-navy">{t('report.analysts.downloads')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={downloadTable} className={DOWNLOAD_CHIP}>
                  <Download size={13} aria-hidden /> {t('report.cmp.tableCsv')}
                </button>
                {views.some((v) => v.data.hotspots?.hotspots.length) ? (
                  <button type="button" onClick={downloadHotspots} className={DOWNLOAD_CHIP}>
                    <Download size={13} aria-hidden /> {t('report.analysts.hotspotsCsv')}
                  </button>
                ) : null}
              </div>
              <p className="mt-2 text-xs leading-5 text-navy/55">{t('report.cmp.downloadHint')}</p>
            </div>
          </div>
        </Section>
      </div>
    </article>
  );
}
