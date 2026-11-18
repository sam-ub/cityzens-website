'use client';

import {useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode} from 'react';
import {Check, ChevronDown, Copy, Download, FileText, Loader2, Plus, Share2, X} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {pm25Band, pm25Legend, PM25_BANDS} from '@/lib/aqi';
import {
  DEFAULT_TEMPERATURE_RANGE,
  HUMIDITY_RANGE,
  HUMIDITY_STOPS,
  rampColor,
  rampGradient,
  TEMPERATURE_STOPS,
} from '@/lib/heat-scale';
import {
  loadCompareRun,
  WHO_PM25_24H,
  type CompareKind,
  type CompareRunData,
  type SensorTrack,
} from '@/lib/runs/compare-data';
import {
  downloadTextFile,
  fetchAllRunObservations,
  fetchAllRunReadings,
  fetchAllSessionReadings,
  fetchRunHeat,
  heatToCsv,
  observationsToCsv,
  readingsToCsv,
} from '@/lib/runs/run-data';
import type {PortalRunOption} from '@/data/portal-runs';
import {findRepeatHotspots, HEAT_HOTSPOT_SETTINGS, HOTSPOT_SETTINGS, type Hotspot, type HotspotRepeat, type RunHotspots} from '@/lib/runs/hotspots';
import {HEAT_BANDS, HEAT_INDEX_NOTE, heatBand, heatIndexC} from '@/lib/heat-index';
import {reversePlaceName} from '@/lib/maps/reverse-geocode';
import {CompareMap, type ColoredPoint, type MapHotspot} from './CompareMap';

export type CompareMetric = 'pm' | 'temp' | 'hum' | 'hi';

/** Column colours, in the order runs were picked. */
const RUN_COLORS = [
  {accent: '#011343', line: '#011343'},
  {accent: '#25A9E0', line: '#1B87B5'},
  {accent: '#F3722E', line: '#C2410C'},
  {accent: '#2EA35B', line: '#1E7A45'},
];
const BIN_MS = 2 * 60_000;
const CHART_W = 380;
const CHART_H = 120;

const METRIC_LABEL: Record<CompareMetric, string> = {pm: 'PM2.5', temp: 'Temperature', hum: 'Humidity', hi: 'Heat index'};

/** Air hotspots for PM2.5, heat hotspots for Heat index; none for temperature or humidity alone. */
function hotspotsOf(data: CompareRunData | null | undefined, metric: CompareMetric): RunHotspots | null {
  if (!data) return null;
  if (metric === 'hi') return data.heatHotspots;
  return data.hotspots;
}

const hasHotspotView = (metric: CompareMetric) => metric === 'pm' || metric === 'hi';
/** Small maps: only the worst few hotspots per run get a number. */
const HOTSPOT_PINS = 5;
/** Hotspots listed under each column (the run page lists them all). */
const HOTSPOT_LIST = 3;
const ROUTE_GREY = '#a3aec0';
const KIND_LABEL: Record<Hotspot['kind'], string> = {spot: 'Spot', stretch: 'Stretch', slowed: 'Group slowed'};

type RepeatMap = Map<string, HotspotRepeat[]>;
/** Place names per run; heat hotspots are keyed `h<runId>`. */
type NameMap = Record<string, Array<string | null>>;
const nameKey = (runId: number, metric: CompareMetric) => (metric === 'hi' ? `h${runId}` : String(runId));

const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
/** Compare data parses wall-clock times as UTC, so read them back the same way. */
const clock = (t: number) => (Number.isFinite(t) ? new Date(t).toISOString().slice(11, 16) : '');
const windowText = (h: Hotspot) => {
  const from = clock(h.windowStart);
  const to = clock(h.windowEnd);
  return from && to && from !== to ? `${from}–${to}` : from;
};

function hotspotName(h: Hotspot, names: Array<string | null> | undefined) {
  return names?.[h.rank - 1] || `Hotspot ${h.rank} · ${km(h.startM)} in`;
}

type LoadState = {status: 'loading'} | {status: 'error'} | {status: 'ready'; data: CompareRunData};

function formatLongDate(date: string | null): string | null {
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'});
}

function hhmm(value: string | null | undefined): string | null {
  const match = value?.match(/(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : null;
}

function fmt(value: number | null | undefined, digits = 1): string {
  return value == null || !Number.isFinite(value) ? '—' : value.toFixed(digits);
}

function place(run: PortalRunOption): string | null {
  const parts = [run.startingAddress, run.city]
    .flatMap((p) => (p ? p.split(',') : []))
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const unique = parts.filter((p) => (seen.has(p.toLowerCase()) ? false : (seen.add(p.toLowerCase()), true)));
  return unique.length ? unique.join(', ') : null;
}

function heatValue(point: {temp: number; hum: number}, metric: CompareMetric): number {
  if (metric === 'hi') return heatIndexC(point.temp, point.hum);
  return metric === 'temp' ? point.temp : point.hum;
}

/** Two-minute averages of one sensor's values, as [minutes from start, value]. */
function bins(points: Array<{t: number; v: number}>, t0: number): Array<[number, number]> {
  const groups = new Map<number, {sum: number; n: number}>();
  for (const p of points) {
    const bin = Math.floor((p.t - t0) / BIN_MS);
    if (bin < 0) continue;
    const g = groups.get(bin) ?? {sum: 0, n: 0};
    g.sum += p.v;
    g.n += 1;
    groups.set(bin, g);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([bin, g]) => [(bin * BIN_MS) / 60_000, g.sum / g.n]);
}

function seriesFor(sensor: SensorTrack, metric: CompareMetric, t0: number) {
  const points =
    metric === 'pm'
      ? sensor.points.map((p) => ({t: p.t, v: p.pm}))
      : sensor.heat.map((p) => ({t: p.t, v: heatValue(p, metric)}));
  return bins(points, t0);
}

function lastMinute(data: CompareRunData): number {
  if (data.t0 == null) return 0;
  let last = data.t0;
  for (const sensor of data.sensors) {
    const p = sensor.points[sensor.points.length - 1];
    if (p && p.t > last) last = p.t;
    const h = sensor.heat[sensor.heat.length - 1];
    if (h && h.t > last) last = h.t;
  }
  return (last - data.t0) / 60_000;
}

type Props = {
  /** Organised runs, or single AirCasting sessions (shown in the same run shape). */
  kind?: CompareKind;
  runs: PortalRunOption[];
  canReport: boolean;
  canDownload: boolean;
  onRemove: (id: number) => void;
  onAdd: () => void;
  /** Opens the run (or session) page; with a rank, that hotspot is selected there. */
  onOpenRun: (run: PortalRunOption, hotspotRank?: number) => void;
  onClose: () => void;
};

export function CompareView({kind = 'run', runs, canReport, canDownload, onRemove, onAdd, onOpenRun, onClose}: Props) {
  // "run" / "session" in every label below.
  const noun = kind;
  const [metric, setMetric] = useState<CompareMetric>('pm');
  const [hotspotsOn, setHotspotsOn] = useState(false);
  const [names, setNames] = useState<NameMap>({});
  const showHotspots = hotspotsOn && hasHotspotView(metric);
  const heatView = metric === 'hi';
  const [loads, setLoads] = useState<Record<number, LoadState>>({});
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const ids = runs.map((run) => run.id).join(',');
  const runsRef = useRef(runs);
  runsRef.current = runs;
  // Re-runs only when the set of runs changes, not on every render.
  useEffect(() => {
    let cancelled = false;
    for (const run of runsRef.current) {
      setLoads((current) => (current[run.id] ? current : {...current, [run.id]: {status: 'loading'}}));
      loadCompareRun(run.id, kind)
        .then((data) => {
          if (!cancelled) setLoads((current) => ({...current, [run.id]: {status: 'ready', data}}));
        })
        .catch((error) => {
          console.error('[data-portal] compare load failed', run.id, error);
          if (!cancelled) setLoads((current) => ({...current, [run.id]: {status: 'error'}}));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [ids, kind]);

  const ready = runs
    .map((run) => loads[run.id])
    .filter((s): s is {status: 'ready'; data: CompareRunData} => s?.status === 'ready')
    .map((s) => s.data);

  // Hotspots that come back on another run in this comparison.
  const readyKey = ready.map((d) => d.runId).join(',');
  const repeats = useMemo<RepeatMap>(
    () =>
      findRepeatHotspots(
        ready
          .filter((d) => hotspotsOf(d, metric)?.hotspots.length)
          .map((d) => ({runId: d.runId, hotspots: hotspotsOf(d, metric)!.hotspots})),
      ),
    // `ready` is rebuilt every render; the loaded run ids and the measure are what matter.
    [readyKey, metric],
  );

  // Street names for the worst few hotspots per run, one request at a time.
  const readyRef = useRef(ready);
  readyRef.current = ready;
  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      const named = hasHotspotView(metric) ? metric : 'pm';
      for (const data of readyRef.current) {
        const list = hotspotsOf(data, named)?.hotspots.slice(0, HOTSPOT_LIST) ?? [];
        const key = nameKey(data.runId, named);
        for (const h of list) {
          const name = await reversePlaceName(h.pin[0], h.pin[1], abort.signal);
          if (abort.signal.aborted) return;
          setNames((current) => {
            const next = [...(current[key] ?? [])];
            next[h.rank - 1] = name;
            return {...current, [key]: next};
          });
        }
      }
    })();
    return () => abort.abort();
  }, [readyKey, metric]);

  function chooseMetric(m: CompareMetric) {
    // The hotspots switch follows: air hotspots for PM2.5, heat hotspots for
    // Heat index, greyed out for temperature or humidity.
    setMetric(m);
  }

  function toggleHotspots() {
    if (!hasHotspotView(metric)) return;
    setHotspotsOn(!showHotspots);
  }

  // Temperature, humidity and heat index come from heat loggers only.
  const allLoaded = runs.every((run) => loads[run.id] && loads[run.id].status !== 'loading');
  const anyHeat = ready.some((d) => d.heat.has_data);

  const runName = (id: number) =>
    runs.find((run) => run.id === id)?.name ?? `${noun === 'run' ? 'Run' : 'Session'} ${id}`;
  const runColor = (id: number) => RUN_COLORS[runs.findIndex((run) => run.id === id)]?.accent ?? '#011343';

  // Places that come back: hotspots linked across runs, grouped into one entry
  // per place, the ones high on the most runs first.
  const repeatPlaces = useMemo(() => {
    const parent = new Map<string, string>();
    const find = (key: string): string => {
      const up = parent.get(key) ?? key;
      if (up === key) return key;
      const root = find(up);
      parent.set(key, root);
      return root;
    };
    repeats.forEach((others, key) => {
      if (!parent.has(key)) parent.set(key, key);
      for (const other of others) {
        const otherKey = `${other.runId}:${other.rank}`;
        if (!parent.has(otherKey)) parent.set(otherKey, otherKey);
        parent.set(find(otherKey), find(key));
      }
    });
    const groups = new Map<string, Array<{runId: number; rank: number}>>();
    parent.forEach((_, key) => {
      const root = find(key);
      const [runId, rank] = key.split(':').map(Number);
      groups.set(root, [...(groups.get(root) ?? []), {runId, rank}]);
    });
    const order = (id: number) => runs.findIndex((run) => run.id === id);
    return [...groups.values()]
      .map((members) => {
        members.sort((a, b) => order(a.runId) - order(b.runId) || a.rank - b.rank);
        const runCount = new Set(members.map((m) => m.runId)).size;
        const named = members.find((m) => names[nameKey(m.runId, metric)]?.[m.rank - 1]);
        return {
          key: members.map((m) => `${m.runId}:${m.rank}`).join('|'),
          name: named ? names[nameKey(named.runId, metric)]![named.rank - 1]! : null,
          runCount,
          bestRank: Math.min(...members.map((m) => m.rank)),
          members,
        };
      })
      .sort((a, b) => b.runCount - a.runCount || a.bestRank - b.bestRank);
  }, [repeats, names, ids, metric]);

  // One temperature colour scale for every map. Each chart sets its own axes.
  const tempRange = useMemo<[number, number]>(() => {
    let [lo, hi] = DEFAULT_TEMPERATURE_RANGE;
    for (const data of ready) {
      for (const sensor of data.sensors) {
        for (const p of sensor.heat) {
          if (p.temp < lo) lo = Math.floor(p.temp);
          if (p.temp > hi) hi = Math.ceil(p.temp);
        }
      }
    }
    return [lo, hi];
  }, [ready]);

  const [shareUrl, setShareUrl] = useState('');
  useEffect(() => {
    const param = kind === 'run' ? 'compare' : 'compare_sessions';
    setShareUrl(`${window.location.origin}${window.location.pathname}?${param}=${ids}`);
  }, [ids, kind]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function downloadAll() {
    if (!canDownload || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      for (const run of runs) {
        const prefix = `${kind}-${run.id}`;
        if (kind === 'session') {
          // A single session has readings only.
          downloadTextFile(`${prefix}-airbeam-readings.csv`, readingsToCsv(await fetchAllSessionReadings(run.id)));
          continue;
        }
        const [readings, observations, heat] = await Promise.all([
          fetchAllRunReadings(run.id),
          fetchAllRunObservations(run.id),
          fetchRunHeat(run.id),
        ]);
        downloadTextFile(`${prefix}-airbeam-readings.csv`, readingsToCsv(readings));
        downloadTextFile(`${prefix}-observations.csv`, observationsToCsv(observations));
        if (heat.summary.has_data && heat.points.length) downloadTextFile(`${prefix}-heat.csv`, heatToCsv(heat));
      }
    } catch (error) {
      console.error('[data-portal] compare download failed', error);
      setDownloadError('The data could not be downloaded.');
    } finally {
      setDownloading(false);
    }
  }

  const cols = {'--cols': `repeat(${runs.length}, minmax(0, 1fr))`} as CSSProperties;
  const tableCols = {'--cols': `200px repeat(${runs.length}, minmax(0, 1fr))`} as CSSProperties;
  const BUTTON =
    'inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-navy/12 bg-white px-3.5 text-sm font-semibold text-navy transition hover:border-orange/30 hover:bg-orange-50';

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#e8edf4]">
      {/* Header */}
      <header className="flex flex-col gap-3 border-b border-navy/10 bg-white px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
              Comparing {runs.length} {noun}s · same map colours · each chart on its own time and scale
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {runs.map((run, index) => (
                <span
                  key={run.id}
                  className="inline-flex h-8 items-center gap-2 rounded-full border border-navy/12 bg-white pl-3 pr-1.5 text-[13px] font-semibold text-navy"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{background: RUN_COLORS[index].accent}} />
                  {run.name}
                  <button
                    type="button"
                    onClick={() => onRemove(run.id)}
                    disabled={runs.length <= 2}
                    aria-label={`Remove ${run.name} from the comparison`}
                    title={runs.length <= 2 ? `A comparison needs at least two ${noun}s` : 'Remove'}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-navy/[0.06] text-navy/55 transition hover:bg-orange/15 hover:text-orange disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <X size={12} aria-hidden />
                  </button>
                </span>
              ))}
              {runs.length < 4 ? (
                <button
                  type="button"
                  onClick={onAdd}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-navy/25 px-3 text-[13px] font-semibold text-navy/70 transition hover:border-orange/40 hover:text-orange"
                >
                  <Plus size={13} aria-hidden />
                  Add a {noun}
                </button>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {canReport && kind === 'run' ? (
              <Link
                href={{pathname: '/dashboard/report', query: {compare: runs.map((run) => run.id).join(',')}}}
                className={BUTTON}
                data-tour="portal-compare-report"
              >
                <FileText size={16} aria-hidden />
                Report
              </Link>
            ) : null}
            <div className="relative">
              <button type="button" className={BUTTON} aria-expanded={shareOpen} onClick={() => setShareOpen((v) => !v)}>
                <Share2 size={16} aria-hidden />
                Share
              </button>
              {shareOpen ? (
                <div className="absolute right-0 top-12 z-[1100] flex w-[min(320px,calc(100vw-2rem))] flex-col gap-2.5 rounded-2xl bg-white p-3.5 shadow-[0_16px_40px_rgba(1,19,67,0.2)]">
                  <span className="text-xs font-semibold text-navy/55">Link to this comparison</span>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={shareUrl}
                      aria-label="Comparison link"
                      onFocus={(event) => event.currentTarget.select()}
                      className="h-10 min-w-0 flex-1 rounded-xl border border-navy/12 px-3 text-[13px] text-navy outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void copyLink()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-orange px-3 text-sm font-semibold text-white"
                    >
                      {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
            {canDownload ? (
              <button
                type="button"
                onClick={() => void downloadAll()}
                disabled={downloading}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-orange px-3.5 text-sm font-semibold text-white transition hover:bg-orange/90 disabled:cursor-wait disabled:opacity-80"
              >
                {downloading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />}
                {downloading ? 'Preparing…' : 'Download all'}
              </button>
            ) : (
              <Link href={`/login?next=${encodeURIComponent(`/data?compare=${ids}`)}`} className={BUTTON}>
                <Download size={16} aria-hidden />
                Sign in to download
              </Link>
            )}
            <button type="button" onClick={onClose} className={BUTTON}>
              Close
            </button>
          </div>
        </div>
        {downloadError ? <p className="text-xs text-red-700">{downloadError}</p> : null}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-navy/8 pt-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">Colour every map by</span>
          <div className="flex gap-1 rounded-xl bg-[#eef2f7] p-1" role="group" aria-label="Colour every map by">
            {(['pm', 'temp', 'hum', 'hi'] as CompareMetric[]).map((m) => {
              // Heat options need heat-logger data on at least one of the runs.
              const off = m !== 'pm' && allLoaded && !anyHeat;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={metric === m}
                  disabled={off}
                  title={off ? `None of these ${noun}s has heat logger data` : undefined}
                  onClick={() => chooseMetric(m)}
                  className={cn(
                    'h-8 rounded-lg px-3.5 text-[13px] font-semibold text-navy/55 transition disabled:cursor-not-allowed disabled:opacity-40',
                    metric === m && 'bg-navy text-white',
                  )}
                >
                  {METRIC_LABEL[m]}
                </button>
              );
            })}
          </div>
          <div
            className={cn('flex items-center gap-2.5 rounded-xl bg-orange-50 px-3 py-1.5', !hasHotspotView(metric) && 'opacity-50')}
            title={hasHotspotView(metric) ? undefined : 'Hotspots are shown for PM2.5 and Heat index'}
          >
            <span className="text-[13px] font-bold text-navy">{heatView ? 'Heat hotspots' : 'Air hotspots'}</span>
            <button
              type="button"
              role="switch"
              aria-checked={showHotspots}
              aria-label={`Show ${heatView ? 'heat' : 'air'} hotspots on every map and chart`}
              disabled={!hasHotspotView(metric)}
              onClick={toggleHotspots}
              className={cn(
                'relative h-6 w-10 rounded-full transition disabled:cursor-not-allowed',
                showHotspots ? 'bg-orange' : 'bg-[#c9d1dd]',
              )}
            >
              <span
                className={cn(
                  'absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all',
                  showHotspots ? 'left-[19px]' : 'left-[3px]',
                )}
              />
            </button>
          </div>
          {showHotspots ? (
            <span className="flex flex-wrap items-center gap-3 text-xs text-navy/65">
              <span className="inline-flex items-center gap-1.5"><span className="w-6 border-t-4 border-[#e68a2a]" />Confirmed</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-6 border-t-4 border-dashed border-[#e68a2a]" />{heatView ? 'One logger only' : 'One sensor only'}</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-6 border-t-4 border-[#a3aec0]" />Rest of the route</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f4fb] px-2 py-0.5 font-semibold text-[#14577a]">↻ Also {heatView ? 'hot' : 'high'} on another {noun} here</span>
              <span>Numbers: worst {HOTSPOT_PINS} per {noun}</span>
            </span>
          ) : (
            <MetricLegend metric={metric} tempRange={tempRange} />
          )}
          {!hotspotsOn || hasHotspotView(metric) ? null : (
            <span className="text-xs text-navy/55">Hotspots are shown for PM2.5 and Heat index.</span>
          )}
          {noun === 'run' ? (
            <span className="ml-auto flex items-center gap-3 text-xs text-navy/60">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">Observations</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2ea35b]" />positive</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#dc3b2a]" />negative</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#858b94]" />neutral</span>
            </span>
          ) : null}
        </div>
      </header>

      <div className="flex flex-col gap-4 p-3 md:p-4">
        {showHotspots && repeatPlaces.length ? (
          <div className="flex flex-wrap items-start gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_1px_2px_rgba(1,19,67,0.05)]">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e8f4fb] px-2.5 py-1 text-xs font-semibold text-[#14577a]">
              ↻ {repeatPlaces.length} place{repeatPlaces.length === 1 ? '' : 's'} high on more than one {noun}
            </span>
            <ul className="m-0 flex min-w-0 flex-1 list-none flex-col gap-1.5 p-0 text-[13px] text-navy/80">
              {repeatPlaces.slice(0, 4).map((place) => (
                <li key={place.key} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <b className="text-navy">{place.name ?? 'Same place'}</b>
                  <span>
                    · high on {place.runCount} of {runs.length} {noun}s:
                  </span>
                  {place.members.map((m) => {
                    const index = runs.findIndex((run) => run.id === m.runId);
                    return (
                      <span
                        key={`${m.runId}:${m.rank}`}
                        className="inline-flex items-center gap-1 rounded-full border border-navy/10 px-2 py-px text-xs font-semibold"
                        title={`${runName(m.runId)}, hotspot ${m.rank}`}
                      >
                        <span className="h-2 w-2 rounded-full" style={{background: RUN_COLORS[index]?.accent ?? '#011343'}} />
                        hotspot {m.rank}
                      </span>
                    );
                  })}
                </li>
              ))}
              {repeatPlaces.length > 4 ? (
                <li className="text-navy/55">
                  and {repeatPlaces.length - 4} more · the ↻ marks on the maps and lists show them all
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-4 md:[grid-template-columns:var(--cols)]" style={cols}>
          {runs.map((run, index) => (
            <CompareColumn
              key={run.id}
              noun={noun}
              run={run}
              color={RUN_COLORS[index]}
              state={loads[run.id] ?? {status: 'loading'}}
              metric={metric}
              chosen={chosen[run.id]}
              onChoose={(key) => setChosen((current) => ({...current, [run.id]: key}))}
              tempRange={tempRange}
              canReport={canReport && kind === 'run'}
              onOpen={(rank) => onOpenRun(run, rank)}
              showHotspots={showHotspots}
              names={names[nameKey(run.id, metric)]}
              repeats={repeats}
              runName={runName}
              runColor={runColor}
            />
          ))}
        </div>

        <SideBySide noun={noun} runs={runs} loads={loads} tableCols={tableCols} names={names} repeats={repeats} runName={runName} metric={metric} />
      </div>
    </div>
  );
}

function MetricLegend({metric, tempRange}: {metric: CompareMetric; tempRange: [number, number]}) {
  if (metric === 'hi') {
    return (
      <span className="flex flex-wrap items-center gap-3 text-xs text-navy/60" title={HEAT_INDEX_NOTE}>
        {HEAT_BANDS.map((band) => (
          <span key={band.label} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{background: band.color}} />
            {band.label}
          </span>
        ))}
        <span>feels like</span>
      </span>
    );
  }
  if (metric === 'pm') {
    return (
      <span className="flex flex-wrap items-center gap-3 text-xs text-navy/60">
        {pm25Legend()
          .slice(0, 5)
          .map((band) => (
            <span key={band.label} className="inline-flex items-center gap-1.5" title={band.label}>
              <span className="h-2.5 w-2.5 rounded-full" style={{background: band.color}} />
              {band.to == null ? `${band.from}+` : `${Math.round(band.from)}–${Math.round(band.to)}`}
            </span>
          ))}
        <span>µg/m³</span>
      </span>
    );
  }
  const [lo, hi] = metric === 'temp' ? tempRange : HUMIDITY_RANGE;
  const unit = metric === 'temp' ? ' °C' : '%';
  return (
    <span className="flex items-center gap-2 text-xs text-navy/60">
      {lo}
      {unit}
      <span
        className="h-2.5 w-40 rounded-full"
        style={{background: rampGradient(metric === 'temp' ? TEMPERATURE_STOPS : HUMIDITY_STOPS)}}
      />
      {hi}
      {unit}
    </span>
  );
}

function CompareColumn({
  noun,
  run,
  color,
  state,
  metric,
  chosen,
  onChoose,
  tempRange,
  canReport,
  onOpen,
  showHotspots,
  names,
  repeats,
  runName,
  runColor,
}: {
  noun: CompareKind;
  run: PortalRunOption;
  color: (typeof RUN_COLORS)[number];
  state: LoadState;
  metric: CompareMetric;
  chosen: string | undefined;
  onChoose: (key: string) => void;
  tempRange: [number, number];
  canReport: boolean;
  onOpen: (hotspotRank?: number) => void;
  showHotspots: boolean;
  names: Array<string | null> | undefined;
  repeats: RepeatMap;
  runName: (id: number) => string;
  runColor: (id: number) => string;
}) {
  const data = state.status === 'ready' ? state.data : null;
  const heat = metric === 'hi';
  // PM2.5 shows air hotspots, Heat index shows heat hotspots.
  const hotspots = hotspotsOf(data, metric === 'hi' ? 'hi' : 'pm');
  const sensor = data?.sensors.find((s) => s.key === chosen) ?? data?.sensors[0] ?? null;
  // Hotspot view: the map shows the route the hotspots were measured along;
  // the sensor buttons then only pick the chart's bold line.
  const routeSensor =
    showHotspots && hotspots ? data?.sensors.find((s) => s.key === hotspots.backboneKey) ?? sensor : sensor;

  const meta = [
    formatLongDate(run.date),
    hhmm(run.startingTime),
    place(run),
    run.distanceKm ? `${run.distanceKm.toFixed(1)} km` : null,
    run.participants != null ? `${run.participants} Cityzens` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // Frame the sensor data; a run without any falls back to its observations.
  const frame = useMemo<Array<[number, number]>>(() => {
    if (!data) return [];
    const sensorPoints = data.sensors.flatMap((s) =>
      s.points.filter((p) => p.lat != null && p.lon != null).map((p) => [p.lat!, p.lon!] as [number, number]),
    );
    return sensorPoints.length
      ? sensorPoints
      : data.observations.points.map((o) => [o.lat, o.lon] as [number, number]);
  }, [data]);

  const hasMetric = metric === 'pm' ? Boolean(sensor?.points.length) : Boolean(sensor?.heat.length);
  const route = useMemo<ColoredPoint[]>(() => {
    if (!routeSensor) return [];
    if (metric === 'pm' || !routeSensor.heat.length) {
      return routeSensor.points
        .filter((p) => p.lat != null && p.lon != null)
        .map((p) => ({
          lat: p.lat!,
          lon: p.lon!,
          // Hotspot view: the route steps back so the hotspots carry the colour.
          // No heat for this sensor: show where it went, in grey.
          color: metric === 'pm' ? (showHotspots ? ROUTE_GREY : pm25Band(p.pm).color) : '#a9b4c3',
        }));
    }
    if (metric === 'hi') {
      return routeSensor.heat.map((p) => ({
        lat: p.lat,
        lon: p.lon,
        color: showHotspots ? ROUTE_GREY : heatBand(heatIndexC(p.temp, p.hum)).color,
      }));
    }
    const range = metric === 'temp' ? tempRange : HUMIDITY_RANGE;
    const stops = metric === 'temp' ? TEMPERATURE_STOPS : HUMIDITY_STOPS;
    return routeSensor.heat.map((p) => ({lat: p.lat, lon: p.lon, color: rampColor(heatValue(p, metric), range, stops)}));
  }, [routeSensor, metric, tempRange, showHotspots]);

  const mapHotspots = useMemo<MapHotspot[]>(() => {
    if (!showHotspots || !hotspots) return [];
    return hotspots.hotspots.map((h) => ({
      rank: h.rank,
      line: h.line,
      pin: h.pin,
      color: heat ? heatBand(h.mean).color : pm25Band(h.mean).color,
      confirmed: h.confirmed,
      repeat: repeats.has(`${run.id}:${h.rank}`),
      numbered: h.rank <= HOTSPOT_PINS,
      tooltip: heat
        ? `Heat hotspot ${h.rank} · +${h.ratio.toFixed(1)} °C · felt like ${h.mean.toFixed(1)} °C (${heatBand(h.mean).label}) · ${km(h.lengthM)}`
        : `Hotspot ${h.rank} · ${h.ratio.toFixed(1)}× typical · peak ${Math.round(h.peak)} µg/m³ · ${km(h.lengthM)}`,
    }));
  }, [showHotspots, hotspots, repeats, run.id, heat]);

  const obsOnMap = useMemo(() => {
    if (!data || !frame.length) return 0;
    const lats = frame.map((p) => p[0]);
    const lons = frame.map((p) => p[1]);
    const pad = 0.004;
    const [s, n, w, e] = [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lons) - pad, Math.max(...lons) + pad];
    return data.observations.points.filter((o) => o.lat >= s && o.lat <= n && o.lon >= w && o.lon <= e).length;
  }, [data, frame]);

  const kpis = data ? kpisFor(data, metric) : [];

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(1,19,67,0.05)]">
      <div className="flex flex-col gap-1 border-t-4 px-4 pb-3 pt-3.5" style={{borderTopColor: color.accent}}>
        <h2 className="truncate font-['Space_Grotesk',sans-serif] text-[17px] font-semibold tracking-tight text-navy" title={run.name}>
          {run.name}
        </h2>
        <p className="text-xs text-navy/55">{meta}</p>
        <p className="mt-0.5 flex gap-4 text-xs font-semibold">
          <button type="button" onClick={() => onOpen()} className="text-orange hover:text-navy">
            Open {noun} →
          </button>
          {canReport ? (
            <Link href={{pathname: '/dashboard/report', query: {run: String(run.id)}}} className="text-orange hover:text-navy">
              View report →
            </Link>
          ) : null}
        </p>
      </div>

      {state.status === 'loading' ? (
        <div className="flex h-[560px] items-center justify-center gap-2 border-t border-navy/8 text-sm text-navy/50">
          <Loader2 size={16} className="animate-spin" aria-hidden />
          Loading {noun} data…
        </div>
      ) : state.status === 'error' || !data ? (
        <div className="flex h-[200px] items-center justify-center border-t border-navy/8 px-6 text-center text-sm text-red-700">
          This {noun} could not be loaded.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2">
            {kpis.map((kpi, i) => (
              <div key={kpi.label} className={cn('flex flex-col gap-0.5 border-t border-navy/8 px-4 py-3', i % 2 && 'border-l')}>
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">{kpi.label}</span>
                <span className="font-['Space_Grotesk',sans-serif] text-2xl font-semibold leading-tight text-navy">
                  {kpi.value}
                  {kpi.unit ? <small className="ml-1 font-sans text-xs font-medium text-navy/50">{kpi.unit}</small> : null}
                </span>
                <span className="text-xs text-navy/50" style={kpi.subColor ? {color: kpi.subColor, fontWeight: 600} : undefined}>
                  {kpi.sub}
                </span>
              </div>
            ))}
          </div>

          {hasHotspotView(metric) && hotspots ? (
            <div className="flex items-center gap-3.5 border-t border-navy/8 bg-orange-50 px-4 py-3 shadow-[inset_3px_0_0_#F3722E]">
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9C4E0C]">{heat ? 'Heat hotspots' : 'Air hotspots'}</span>
                <span className="font-['Space_Grotesk',sans-serif] text-2xl font-semibold leading-tight text-navy">
                  {hotspots.hotspots.length}
                </span>
              </div>
              <span className="text-xs leading-snug text-navy/60">{hotspotSummary(hotspots.hotspots, hotspots.typical, hotspots.sensors.length, noun, heat)}</span>
            </div>
          ) : null}

          {sensor ? (
            <div className="flex items-center gap-2.5 border-t border-navy/8 px-4 py-2.5">
              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
                {data.sensors.length > 1 ? `${data.sensors.length} sensors` : 'Sensor'}
              </span>
              {data.sensors.length > 1 ? (
                <div className="relative min-w-0 flex-1">
                  <select
                    value={sensor.key}
                    onChange={(event) => onChoose(event.target.value)}
                    aria-label={`Sensor shown on the ${showHotspots ? 'chart' : 'map'}`}
                    className="h-8 w-full cursor-pointer appearance-none truncate rounded-lg border border-navy/12 bg-white pl-2.5 pr-7 text-xs font-semibold text-navy outline-none transition hover:border-navy/30 focus:border-orange/40"
                  >
                    {data.sensors.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-navy/45" />
                </div>
              ) : (
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-navy">{sensor.name}</span>
              )}
              <span className="shrink-0 text-[11px] text-navy/45">
                {sensor.readings.toLocaleString('en-GB')} readings
                {hhmm(sensor.start) && hhmm(sensor.end) ? ` · ${hhmm(sensor.start)}–${hhmm(sensor.end)}` : ''}
              </span>
            </div>
          ) : null}

          <CompareMap
            route={route}
            frame={frame}
            observations={data.observations.points}
            hotspots={mapHotspots}
            label={`${run.name} map`}
          >
            {/* The dropdown names the sensor; the map only needs a label when it
                shows a different one (the hotspot route). */}
            {sensor && showHotspots ? (
              <span className="pointer-events-none absolute left-2.5 top-2.5 z-[500] flex items-center gap-1.5 rounded-lg bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-navy shadow">
                <span className="h-2.5 w-2.5 rounded-full" style={{background: color.accent}} />
                {`${routeSensor?.name ?? sensor.name} route · ${heat ? 'heat ' : ''}hotspots from ${hotspots?.sensors.length ?? data.sensors.length} ${heat ? 'logger' : 'sensor'}${(hotspots?.sensors.length ?? data.sensors.length) === 1 ? '' : 's'}`}
              </span>
            ) : null}
            {!hasMetric ? (
              <span className="pointer-events-none absolute inset-x-6 top-1/2 z-[500] mx-auto max-w-[260px] -translate-y-1/2 rounded-xl bg-white/95 px-4 py-3 text-center text-[13px] leading-snug text-navy/70 shadow">
                {metric === 'pm'
                  ? `No sensor data was uploaded for this ${noun}.`
                  : `${METRIC_LABEL[metric]} was not measured ${data.heat.has_data ? 'with this sensor' : `on this ${noun} (no heat loggers)`}.`}
              </span>
            ) : null}
            {/* Observations are logged per run; a single session has none. */}
            {noun === 'run' ? (
              <span className="pointer-events-none absolute bottom-2 left-2.5 z-[500] rounded-md bg-white/90 px-2 py-0.5 text-[11px] text-navy/65">
                {obsOnMap} of {data.observations.total} observations on this map
              </span>
            ) : null}
          </CompareMap>

          <MiniChart
            noun={noun}
            data={data}
            sensor={sensor}
            metric={metric}
            lineColor={color.line}
            hotspots={showHotspots ? hotspots?.hotspots ?? [] : []}
            typical={showHotspots ? hotspots?.typical ?? null : null}
          />

          {showHotspots && hotspots ? (
            <div className="flex flex-col border-t border-navy/8 px-4 pb-3.5 pt-2.5">
              <div className="flex items-baseline justify-between gap-2 pb-1">
                <span className="font-['Space_Grotesk',sans-serif] text-[12.5px] font-semibold text-navy">
                  {heat ? 'Heat hotspots' : 'Air hotspots'} on this {noun}
                </span>
                {hotspots.hotspots.length ? (
                  <button type="button" onClick={() => onOpen(1)} className="text-[11px] font-semibold text-orange hover:text-navy">
                    All on the {noun} page →
                  </button>
                ) : null}
              </div>
              {!hotspots.hotspots.length ? (
                <p className="m-0 border-t border-navy/8 pt-2 text-xs leading-snug text-navy/60">
                  {heat
                    ? `No spot stood out. The heat was fairly even along the route (typical feels-like ${hotspots.typical.toFixed(1)} °C).`
                    : `No spot stood out. The air was fairly even along the route (typical ${hotspots.typical.toFixed(0)} µg/m³).`}
                </p>
              ) : (
                <ol className="m-0 list-none p-0">
                  {hotspots.hotspots.slice(0, HOTSPOT_LIST).map((h) => {
                    const again = repeats.get(`${run.id}:${h.rank}`) ?? [];
                    return (
                      <li key={h.rank} className="border-t border-navy/8">
                        <button
                          type="button"
                          onClick={() => onOpen(h.rank)}
                          className="flex w-full gap-2.5 py-2 text-left hover:bg-navy/[0.02]"
                          title={`Open this hotspot on the ${noun} page`}
                        >
                          <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-navy text-[11px] font-bold text-white">
                            {h.rank}
                          </span>
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                              <span className="text-[12.5px] font-semibold text-navy">{hotspotName(h, names)}</span>
                              <span className="rounded-full bg-navy/[0.06] px-1.5 text-[10px] font-semibold text-navy">{KIND_LABEL[h.kind]}</span>
                              <span
                                className={cn(
                                  'rounded-full px-1.5 text-[10px] font-semibold',
                                  h.confirmed ? 'bg-[#e7f5ec] text-[#1e7a45]' : 'border border-dashed border-[#a3aec0] text-navy/60',
                                )}
                              >
                                {h.confirmed ? 'Confirmed' : heat ? '1 logger' : '1 sensor'}
                              </span>
                            </span>
                            <span className="text-[11.5px] text-navy/65">
                              {heat ? (
                                <>
                                  <b className="text-[#c62d1e]">+{h.ratio.toFixed(1)} °C</b> · felt like {h.mean.toFixed(1)} °C ({heatBand(h.mean).label}) ·{' '}
                                  {km(h.lengthM)}
                                </>
                              ) : (
                                <>
                                  <b className="text-[#c62d1e]">{h.ratio.toFixed(1)}×</b> · peak {Math.round(h.peak)} µg/m³ · {km(h.lengthM)}
                                </>
                              )}
                              {windowText(h) ? ` · ${windowText(h)}` : ''}
                            </span>
                            {h.observations.length ? (
                              <span className="text-[11px] text-[#a8281b]">
                                ● {h.observations.map((o) => (o.tags.length ? o.tags.join(', ') : 'Untagged')).slice(0, 3).join(' · ')}
                              </span>
                            ) : null}
                            {again.length ? (
                              <span className="flex flex-wrap items-center gap-1 text-[11px] font-semibold text-[#14577a]">
                                <span className="rounded-full bg-[#e8f4fb] px-2 py-0.5">↻ Also high on</span>
                                {again.map((o) => (
                                  <span
                                    key={`${o.runId}:${o.rank}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-navy/10 px-1.5 py-px text-navy/75"
                                    title={`${runName(o.runId)}, hotspot ${o.rank} (${Math.round(o.distanceM)} m away)`}
                                  >
                                    <span className="h-2 w-2 rounded-full" style={{background: runColor(o.runId)}} />
                                    hotspot {o.rank}
                                  </span>
                                ))}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function hotspotSummary(list: Hotspot[], typical: number, sensorCount: number, noun: CompareKind, heat = false): string {
  if (heat) {
    if (!list.length) return `None stood out · typical feels-like ${typical.toFixed(1)} °C`;
    const confirmed = list.filter((h) => h.confirmed).length;
    const split =
      sensorCount === 1 ? `one heat logger on this ${noun}` : `${confirmed} confirmed · ${list.length - confirmed} one logger`;
    return `${split} · hottest +${list[0].ratio.toFixed(1)} °C · ${noun} typical ${typical.toFixed(1)} °C feels-like`;
  }
  if (!list.length) return `None stood out · typical ${typical.toFixed(0)} µg/m³`;
  const confirmed = list.filter((h) => h.confirmed).length;
  const split =
    sensorCount === 1
      ? `one sensor on this ${noun}`
      : `${confirmed} confirmed · ${list.length - confirmed} one sensor`;
  return `${split} · worst ${list[0].ratio.toFixed(1)}× typical · ${noun} typical ${typical.toFixed(0)} µg/m³`;
}

type Kpi = {label: string; value: string; unit: string; sub: string; subColor?: string};

function kpisFor(data: CompareRunData, metric: CompareMetric): Kpi[] {
  if (metric === 'pm') {
    if (!data.pm) {
      return [
        {label: 'Avg PM2.5', value: '—', unit: '', sub: 'No sensor data'},
        {label: 'Peak PM2.5', value: '—', unit: '', sub: ''},
        {label: 'Min PM2.5', value: '—', unit: '', sub: ''},
        {label: 'Readings', value: '0', unit: '', sub: ''},
      ];
    }
    const band = pm25Band(data.pm.mean);
    const readings = data.sensors.reduce((sum, s) => sum + s.readings, 0);
    return [
      {label: 'Avg PM2.5', value: fmt(data.pm.mean), unit: 'µg/m³', sub: band.label, subColor: band.text},
      {label: 'Peak PM2.5', value: fmt(data.pm.max), unit: 'µg/m³', sub: 'highest reading'},
      {label: 'Min PM2.5', value: fmt(data.pm.min), unit: 'µg/m³', sub: 'cleanest moment'},
      {
        label: 'Readings',
        value: readings.toLocaleString('en-GB'),
        unit: '',
        sub: `${data.sensors.length} sensor${data.sensors.length === 1 ? '' : 's'}`,
      },
    ];
  }
  if (metric === 'hi') {
    const hi = data.heatIndex;
    if (!hi) {
      return [
        {label: 'Typical feels-like', value: '—', unit: '', sub: 'No heat loggers'},
        {label: 'Hottest', value: '—', unit: '', sub: ''},
        {label: 'Extreme caution+', value: '—', unit: '', sub: ''},
        {label: 'Points', value: '—', unit: '', sub: ''},
      ];
    }
    const band = heatBand(hi.typical);
    const top = heatBand(hi.max);
    const hot = hi.minutes.slice(2).reduce((sum, m) => sum + m, 0);
    return [
      {label: 'Typical feels-like', value: fmt(hi.typical), unit: '°C', sub: band.label, subColor: band.text},
      {label: 'Hottest', value: fmt(hi.max), unit: '°C', sub: top.label, subColor: top.text},
      {label: 'Extreme caution+', value: hot >= 0.5 ? String(Math.round(hot)) : '0', unit: 'min', sub: hot >= 0.5 ? 'at 32 °C or more' : 'none'},
      {label: 'Points', value: hi.readings.toLocaleString('en-GB'), unit: '', sub: `${hi.loggers} heat logger${hi.loggers === 1 ? '' : 's'}`},
    ];
  }
  const h = data.heat;
  const temp = metric === 'temp';
  const unit = temp ? '°C' : '%';
  const digits = temp ? 1 : 0;
  if (!h.has_data) {
    return [
      {label: temp ? 'Mean temp' : 'Mean humidity', value: '—', unit: '', sub: 'Not measured'},
      {label: temp ? 'Max temp' : 'Max humidity', value: '—', unit: '', sub: ''},
      {label: temp ? 'Min temp' : 'Min humidity', value: '—', unit: '', sub: ''},
      {label: 'Points', value: '—', unit: '', sub: ''},
    ];
  }
  return [
    {label: temp ? 'Mean temp' : 'Mean humidity', value: fmt(temp ? h.mean_temperature : h.mean_humidity, digits), unit, sub: `${h.sensor_count} heat logger${h.sensor_count === 1 ? '' : 's'}`},
    {label: temp ? 'Max temp' : 'Max humidity', value: fmt(temp ? h.max_temperature : h.max_humidity, digits), unit, sub: ''},
    {label: temp ? 'Min temp' : 'Min humidity', value: fmt(temp ? h.min_temperature : h.min_humidity, digits), unit, sub: ''},
    {label: 'Points', value: h.readings_count.toLocaleString('en-GB'), unit: '', sub: ''},
  ];
}

/** Wall-clock HH:MM (compare-data stores local times as if they were UTC). */
const clockAt = (t: number) => new Date(t).toISOString().slice(11, 16);

/**
 * One run's own value scale: everything it plots fits, plus the reference
 * line it draws (WHO for PM2.5, or 1.5× typical in the hotspot view).
 */
function chartRange(data: CompareRunData, metric: CompareMetric, typical: number | null): [number, number] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  if (data.t0 != null) {
    for (const sensor of data.sensors) {
      for (const [, v] of seriesFor(sensor, metric, data.t0)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
  }
  if (metric === 'pm') {
    let top = Math.max(WHO_PM25_24H, Number.isFinite(max) ? max : 0);
    if (typical != null) top = Math.max(top, typical * HOTSPOT_SETTINGS.ratio);
    const step = top > 200 ? 50 : top > 100 ? 20 : top > 40 ? 10 : 5;
    return [0, Math.ceil((top * 1.05) / step) * step];
  }
  if (metric === 'hi' && typical != null) {
    min = Math.min(min, typical);
    max = Math.max(max, typical + HEAT_HOTSPOT_SETTINGS.ratio);
  }
  if (!Number.isFinite(min)) return metric === 'hum' ? HUMIDITY_RANGE : DEFAULT_TEMPERATURE_RANGE;
  const step = metric === 'hum' ? 10 : 2;
  const lo = Math.floor(min / step) * step;
  const hi = Math.max(Math.ceil(max / step) * step, lo + step);
  return metric === 'hum' ? [Math.max(0, lo), Math.min(100, hi)] : [lo, hi];
}

function MiniChart({
  noun,
  data,
  sensor,
  metric,
  lineColor,
  hotspots = [],
  typical = null,
}: {
  noun: CompareKind;
  data: CompareRunData;
  sensor: SensorTrack | null;
  metric: CompareMetric;
  lineColor: string;
  /** Shaded behind the lines when the hotspot view is on. */
  hotspots?: Hotspot[];
  typical?: number | null;
}) {
  // Each run on its own axes: its own start to end, its own value range.
  const [lo, hi] = useMemo(() => chartRange(data, metric, typical), [data, metric, typical]);
  const xMax = Math.max(lastMinute(data), 2);
  const x = (minutes: number) => (minutes / xMax) * CHART_W;
  const y = (value: number) => CHART_H - ((Math.min(Math.max(value, lo), hi) - lo) / (hi - lo)) * CHART_H;

  const lines =
    data.t0 == null
      ? []
      : data.sensors
          .map((s) => {
            const series = seriesFor(s, metric, data.t0!);
            if (series.length < 2) return null;
            return {
              key: s.key,
              d: `M${series.map(([m, v]) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' L')}`,
              active: s.key === sensor?.key,
            };
          })
          .filter((line): line is {key: string; d: string; active: boolean} => line !== null);

  const bands =
    metric === 'pm'
      ? PM25_BANDS.map((band, i) => {
          const from = i === 0 ? 0 : PM25_BANDS[i - 1].max;
          if (from >= hi) return null;
          const to = Math.min(band.max, hi);
          return {y: y(to), h: y(from) - y(to), fill: band.tint};
        }).filter((b): b is {y: number; h: number; fill: string} => b !== null)
      : metric === 'hi'
        ? HEAT_BANDS.map((band, i) => {
            const from = Math.max(i === 0 ? lo : HEAT_BANDS[i - 1].below, lo);
            const to = Math.min(band.below, hi);
            if (from >= hi || to <= lo) return null;
            return {y: y(to), h: y(from) - y(to), fill: band.tint};
          }).filter((b): b is {y: number; h: number; fill: string} => b !== null)
        : [{y: 0, h: CHART_H, fill: metric === 'temp' ? '#FFF7EC' : '#F1F6FC'}];

  const unit = metric === 'pm' ? 'µg/m³' : metric === 'hum' ? '%' : '°C';
  // The hotspot line: 1.5× typical for PM2.5, typical + 2 °C for heat.
  const hotLine = typical == null ? null : metric === 'hi' ? typical + HEAT_HOTSPOT_SETTINGS.ratio : typical * HOTSPOT_SETTINGS.ratio;
  const ticks = data.t0 == null ? [] : [0, 0.25, 0.5, 0.75, 1].map((f) => clockAt(data.t0! + f * xMax * 60_000));

  // Hotspot windows in chart units, at least 6 wide so a short spot still shows.
  const windows =
    data.t0 == null
      ? []
      : hotspots
          .filter((h) => Number.isFinite(h.windowStart))
          .map((h) => {
            const x0 = x((h.windowStart - data.t0!) / 60_000);
            const x1 = x((h.windowEnd - data.t0!) / 60_000);
            const width = Math.max(6, x1 - x0);
            return {rank: h.rank, x: x0 - (width - (x1 - x0)) / 2, width};
          });
  const badges: Array<{rank: number; left: number; top: number}> = [];
  for (const w of windows) {
    if (w.rank > HOTSPOT_PINS) continue;
    const left = ((w.x + w.width / 2) / CHART_W) * 100;
    let top = 3;
    while (badges.some((b) => Math.abs(b.left - left) < 5 && b.top === top)) top += 17;
    badges.push({rank: w.rank, left, top});
  }

  return (
    <div className="flex flex-col gap-1.5 border-t border-navy/8 px-4 pb-3 pt-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-['Space_Grotesk',sans-serif] text-[12.5px] font-semibold text-navy">
          {METRIC_LABEL[metric]} along the route
        </span>
        <span className="text-[11px] text-navy/45">
          {lo}–{hi} {unit}
          {ticks.length ? ` · ${ticks[0]}–${ticks[ticks.length - 1]}` : ''}
        </span>
      </div>
      <div className="relative">
      <svg
        width="100%"
        height={CHART_H}
        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${METRIC_LABEL[metric]} over time for each sensor${windows.length ? `, with ${windows.length} hotspot${windows.length === 1 ? '' : 's'} shaded` : ''}`}
        className="block"
      >
        {bands.map((band, i) => (
          <rect key={i} x={0} y={band.y} width={CHART_W} height={band.h} fill={band.fill} />
        ))}
        {windows.map((w) => (
          <rect key={w.rank} x={w.x} y={0} width={w.width} height={CHART_H} fill="rgba(1,19,67,0.12)" />
        ))}
        {typical != null ? (
          <>
            <path d={`M0 ${y(typical)}H${CHART_W}`} stroke="#011343" strokeOpacity={0.7} strokeWidth={1.3} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
            <path d={`M0 ${y(hotLine!)}H${CHART_W}`} stroke="#F3722E" strokeWidth={1.4} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
          </>
        ) : metric === 'pm' ? (
          <path
            d={`M0 ${y(WHO_PM25_24H)}H${CHART_W}`}
            stroke="#C62D1E"
            strokeWidth={1.5}
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {lines
          .sort((a, b) => Number(a.active) - Number(b.active))
          .map((line) => (
            <path
              key={line.key}
              d={line.d}
              fill="none"
              stroke={lineColor}
              strokeOpacity={line.active ? 1 : 0.3}
              strokeWidth={line.active ? 2.4 : 1.6}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
      </svg>
      {/* The scale changes with the data, so the top and middle values are labelled. */}
      {[hi, Math.round((lo + hi) / 2)].map((value) => (
        <span
          key={value}
          className="pointer-events-none absolute left-1 rounded bg-white/75 px-0.5 text-[9.5px] font-semibold leading-none text-navy/55"
          style={{top: y(value) + 2}}
        >
          {value}
        </span>
      ))}
      {badges.map((b) => (
        <span
          key={b.rank}
          className="pointer-events-none absolute flex h-[18px] w-[18px] -translate-x-1/2 items-center justify-center rounded-full border-2 border-white bg-navy text-[9.5px] font-bold text-white"
          style={{left: `${b.left}%`, top: b.top}}
        >
          {b.rank}
        </span>
      ))}
      </div>
      <div className="flex justify-between text-[10px] text-navy/45">
        {ticks.map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
      <span className="text-[11px] text-navy/50">
        {lines.length && typical != null
          ? metric === 'hi'
            ? `Shaded: heat hotspot times · dashed: ${noun} typical (${typical.toFixed(1)} °C) and +${HEAT_HOTSPOT_SETTINGS.ratio} °C line`
            : `Shaded: hotspot times · dashed: ${noun} typical (${Math.round(typical)}) and 1.5× line`
          : !lines.length
          ? metric === 'pm'
            ? `No sensor data was uploaded for this ${noun}.`
            : `${METRIC_LABEL[metric]} was not measured on this ${noun}.`
          : lines.length > 1
            ? 'Bold: the sensor on the map · faint: the other sensors'
            : metric === 'pm'
              ? `Dashed: WHO 24-hour guideline (${WHO_PM25_24H} µg/m³)`
              : ''}
      </span>
    </div>
  );
}

function SideBySide({
  noun,
  runs,
  loads,
  tableCols,
  names,
  repeats,
  runName,
  metric,
}: {
  noun: CompareKind;
  runs: PortalRunOption[];
  loads: Record<number, LoadState>;
  tableCols: CSSProperties;
  names: NameMap;
  repeats: RepeatMap;
  runName: (id: number) => string;
  metric: CompareMetric;
}) {
  // The "come back" row follows the switch: heat hotspots in Heat index, air hotspots otherwise.
  const repeatMeasure: CompareMetric = metric === 'hi' ? 'hi' : 'pm';
  const anyHeatIndex = runs.some((run) => {
    const state = loads[run.id];
    return state?.status === 'ready' && state.data.heatIndex != null;
  });
  const cell = (run: PortalRunOption, render: (data: CompareRunData) => ReactNode) => {
    const state = loads[run.id];
    if (!state || state.status === 'loading') return <span className="text-navy/35">…</span>;
    if (state.status === 'error') return <span className="text-red-700">—</span>;
    return render(state.data);
  };
  const row = (label: string, render: (run: PortalRunOption, index: number) => ReactNode) => (
    <div className="grid min-h-[44px] grid-cols-1 items-center gap-x-4 gap-y-1 border-b border-navy/8 px-5 py-2 text-sm text-navy last:border-b-0 md:[grid-template-columns:var(--cols)]" style={tableCols}>
      <span className="text-xs font-semibold text-navy/50">{label}</span>
      {runs.map((run, index) => (
        <div key={run.id} className="min-w-0">
          {render(run, index)}
        </div>
      ))}
    </div>
  );

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(1,19,67,0.05)]">
      <div className="flex items-baseline justify-between border-b border-navy/8 px-5 py-3.5">
        <span className="font-['Space_Grotesk',sans-serif] text-[15px] font-semibold text-navy">Side by side</span>
        <span className="text-xs text-navy/45">{noun === 'run' ? 'Whole run, all sensors' : 'Whole session'}</span>
      </div>
      {row('', (run, index) => (
        <span className="flex items-center gap-2 text-[13px] font-bold">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background: RUN_COLORS[index].accent}} />
          <span className="truncate">{run.name}</span>
        </span>
      ))}
      {row('Date · start', (run) => [formatLongDate(run.date), hhmm(run.startingTime)].filter(Boolean).join(' · ') || '—')}
      {noun === 'run'
        ? row('Route · Cityzens', (run) =>
            [run.distanceKm ? `${run.distanceKm.toFixed(1)} km` : null, run.participants != null ? `${run.participants} Cityzens` : null]
              .filter(Boolean)
              .join(' · ') || '—',
          )
        : row('City', (run) => run.city ?? '—')}
      {noun === 'run'
        ? row('Sensors with data', (run) =>
            cell(run, (data) => (run.assignedSensors ? `${data.sensors.length} of ${run.assignedSensors}` : String(data.sensors.length))),
          )
        : row('Sensor', (run) => cell(run, (data) => data.sensors[0]?.name ?? '—'))}
      {row('PM2.5 category mix', (run) =>
        cell(run, (data) =>
          data.pm ? (
            <span className="flex flex-col gap-1">
              <span className="flex h-2 max-w-[220px] overflow-hidden rounded bg-navy/[0.06]">
                {data.pm.mix.map((share, i) =>
                  share > 0 ? <span key={i} style={{width: `${share}%`, background: PM25_BANDS[i].color}} /> : null,
                )}
              </span>
              <span className="text-xs text-navy/60">
                {data.pm.mix
                  .map((share, i) => (share >= 0.5 ? `${PM25_BANDS[i].label} ${Math.round(share)}%` : null))
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
          ) : (
            '—'
          ),
        ),
      )}
      {row(`Readings above WHO ${WHO_PM25_24H}`, (run) =>
        cell(run, (data) => (data.pm ? <b>{Math.round(data.pm.aboveWho)}%</b> : '—')),
      )}
      {row(`Typical level for the ${noun}`, (run) =>
        cell(run, (data) =>
          data.hotspots ? (
            <span>
              <b>{data.hotspots.typical.toFixed(1)} µg/m³</b>{' '}
              <span className="text-xs text-navy/55">· context for the hotspot “×” figures</span>
            </span>
          ) : (
            '—'
          ),
        ),
      )}
      {row('Hotspots', (run) =>
        cell(run, (data) => {
          const list = data.hotspots?.hotspots;
          if (!list) return '—';
          if (!list.length) return <span className="text-navy/55">None stood out</span>;
          const confirmed = list.filter((h) => h.confirmed).length;
          return (
            <span>
              <b>{list.length}</b>
              {data.sensors.length === 1
                ? ' · one sensor ran, so all are one sensor only'
                : ` · ${confirmed} confirmed, ${list.length - confirmed} one sensor`}
            </span>
          );
        }),
      )}
      {row('Share of route in hotspots', (run) =>
        cell(run, (data) => {
          const h = data.hotspots;
          if (!h) return '—';
          const length = h.hotspots.reduce((sum, item) => sum + item.lengthM, 0);
          const share = h.routeM > 0 ? (100 * Math.min(length, h.routeM)) / h.routeM : 0;
          return (
            <span className="flex flex-wrap items-center gap-2.5">
              <span className="h-2 w-28 overflow-hidden rounded bg-navy/[0.06]">
                <span className="block h-full bg-orange" style={{width: `${share}%`}} />
              </span>
              <b>{share < 1 && share > 0 ? '<1' : Math.round(share)}%</b>
              <span className="text-xs text-navy/55">
                {km(length)} of {km(h.routeM)}
              </span>
            </span>
          );
        }),
      )}
      {row('Worst hotspot', (run) =>
        cell(run, (data) => {
          const h = data.hotspots?.hotspots[0];
          if (!h) return <span className="text-navy/45">—</span>;
          return (
            <span className="flex flex-col text-[13px]">
              <b>{hotspotName(h, names[nameKey(run.id, 'pm')])}</b>
              <span className="text-navy/60">
                {h.ratio.toFixed(1)}× typical · peak {Math.round(h.peak)} µg/m³ ({pm25Band(h.peak).label}) · {km(h.lengthM)} ·{' '}
                {h.confirmed ? `${h.seenBy.length} sensors` : 'one sensor'}
              </span>
            </span>
          );
        }),
      )}
      {row(repeatMeasure === 'hi' ? `Hot on another ${noun} here too` : `High on another ${noun} here too`, (run) =>
        cell(run, (data) => {
          const list = (hotspotsOf(data, repeatMeasure)?.hotspots ?? []).filter((h) => repeats.has(`${run.id}:${h.rank}`));
          if (!list.length) return <span className="text-navy/45">None</span>;
          return (
            <span className="flex flex-col gap-0.5 text-[13px] font-semibold text-[#14577a]">
              {list.slice(0, 3).map((h) => (
                <span key={h.rank} className="flex flex-wrap items-center gap-1">
                  ↻ {repeatMeasure === 'hi' ? 'Heat hotspot' : 'Hotspot'} {h.rank} · also
                  {(repeats.get(`${run.id}:${h.rank}`) ?? []).map((o) => (
                    <span
                      key={`${o.runId}:${o.rank}`}
                      className="inline-flex items-center gap-1 rounded-full border border-navy/10 px-1.5 py-px text-xs text-navy/75"
                      title={`${runName(o.runId)}, hotspot ${o.rank}`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{background: RUN_COLORS[runs.findIndex((r) => r.id === o.runId)]?.accent ?? '#011343'}}
                      />
                      hotspot {o.rank}
                    </span>
                  ))}
                </span>
              ))}
              {list.length > 3 ? <span className="font-normal text-navy/55">and {list.length - 3} more</span> : null}
            </span>
          );
        }),
      )}
      {/* Observations and heat are logged per run; single sessions have neither. */}
      {noun === 'run' && row('Cityzens App observations', (run) =>
        cell(run, (data) => {
          const o = data.observations;
          if (!o.total) return <span className="text-navy/45">None</span>;
          return (
            <span className="flex flex-col gap-1">
              <span className="flex h-2 max-w-[220px] overflow-hidden rounded">
                <span style={{width: `${(100 * o.positive) / o.total}%`, background: '#2ea35b'}} />
                <span style={{width: `${(100 * o.negative) / o.total}%`, background: '#dc3b2a'}} />
                <span style={{width: `${(100 * o.neutral) / o.total}%`, background: '#858b94'}} />
              </span>
              <span className="text-xs text-navy/60">
                {o.total} · {o.positive} positive · {o.negative} negative · {o.neutral} neutral
              </span>
            </span>
          );
        }),
      )}
      {noun === 'run' && row('Heat', (run) =>
        cell(run, (data) =>
          data.heat.has_data ? (
            <b>
              {fmt(data.heat.mean_temperature)} °C · humidity {fmt(data.heat.mean_humidity, 0)}%
            </b>
          ) : (
            <span className="text-navy/45">Not measured</span>
          ),
        ),
      )}
      {/* Heat index rows only when at least one run has heat-logger data. */}
      {noun === 'run' && anyHeatIndex
        ? row('Heat index (feels like)', (run) =>
            cell(run, (data) => {
              const hi = data.heatIndex;
              if (!hi) return <span className="text-navy/45">No heat loggers</span>;
              const band = heatBand(hi.typical);
              return (
                <span>
                  <b>{fmt(hi.typical)} °C</b> typical · hottest <b>{fmt(hi.max)} °C</b>{' '}
                  <span className="text-xs font-semibold" style={{color: band.text}}>
                    · mostly {band.label}
                  </span>
                </span>
              );
            }),
          )
        : null}
      {noun === 'run' && anyHeatIndex
        ? row('Time per heat level', (run) =>
            cell(run, (data) => {
              const hi = data.heatIndex;
              if (!hi) return <span className="text-navy/45">—</span>;
              const total = hi.minutes.reduce((sum, m) => sum + m, 0);
              if (!total) return <span className="text-navy/45">—</span>;
              const hot = hi.minutes.slice(2).reduce((sum, m) => sum + m, 0);
              return (
                <span className="flex flex-col gap-1">
                  <span className="flex h-2 max-w-[220px] overflow-hidden rounded bg-navy/[0.06]">
                    {hi.minutes.map((m, i) =>
                      m > 0 ? <span key={i} style={{width: `${(100 * m) / total}%`, background: HEAT_BANDS[i].color}} /> : null,
                    )}
                  </span>
                  <span className="text-xs text-navy/60">
                    {hot >= 0.5 ? `${Math.round(hot)} min at Extreme caution or worse` : 'No time at Extreme caution or worse'}
                  </span>
                </span>
              );
            }),
          )
        : null}
      {noun === 'run' && anyHeatIndex
        ? row('Heat hotspots', (run) =>
            cell(run, (data) => {
              const result = data.heatHotspots;
              if (!result) return <span className="text-navy/45">—</span>;
              const list = result.hotspots;
              if (!list.length) return <span className="text-navy/55">None stood out</span>;
              const worst = list[0];
              return (
                <span className="flex flex-col text-[13px]">
                  <span>
                    <b>{list.length}</b> · hottest <b>{hotspotName(worst, names[nameKey(run.id, 'hi')])}</b>
                  </span>
                  <span className="text-navy/60">
                    +{worst.ratio.toFixed(1)} °C above the route · felt like {worst.mean.toFixed(1)} °C ({heatBand(worst.mean).label}) ·{' '}
                    {km(worst.lengthM)}
                  </span>
                </span>
              );
            }),
          )
        : null}
    </section>
  );
}
