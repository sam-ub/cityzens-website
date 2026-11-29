'use client';

/* The data portal's Scoping view (Precision Advocacy step 1): open, fixed
   sensors from OpenAQ and AirQo show where the air is consistently poor, so a
   hub can choose where (and on which day) to activate next. The sidebar part
   (ScopingFilters) and the main part (ScopingView) share one state hook. */

import {useCallback, useEffect, useMemo, useState} from 'react';
import {Link} from '@/i18n/navigation';
import {PM25_BANDS, pm25Band} from '@/lib/aqi';
import {cn} from '@/lib/utils';
import {OBSERVATION_COLORS} from '@/lib/observation-icons';
import {
  fetchHourOfDay,
  fetchScopingCity,
  fetchScopingObservations,
  hourWindow,
  matchObservations,
  type ObservationGroup,
  type ScopingFeature,
  type ScopingObservations,
  monthCalendar,
  monthlyAverages,
  NETWORK_LABEL,
  PERIODS,
  rankForActivation,
  runsNear,
  SCOPING_CITIES,
  sensorStats,
  type ActivationRank,
  WEEKDAYS,
  weekdayAverages as weekdayAveragesImpl,
  WHO_DAILY_PM25,
  type ScopingCityData,
  type ScopingNetworkKey,
  type SensorStats,
} from '@/lib/scoping';
import {ObservationPanel} from './ObservationPanel';
import {ScopingMap} from './ScopingMap';

const LABEL = 'mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45';
const SELECT =
  'w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40';
const H2 = "font-['Space_Grotesk',sans-serif] text-[12.5px] font-semibold text-navy";

type Load = {status: 'loading'} | {status: 'error'; message: string} | {status: 'ready'; data: ScopingCityData};
type ObservationLoad = {status: 'loading'} | {status: 'error'} | {status: 'ready'; data: ScopingObservations};
type Ticked = Record<ObservationGroup, ReadonlySet<string>>;

const NONE_TICKED: Ticked = {positive: new Set(), negative: new Set()};

/** `enabled`: nothing is fetched until the Scoping view is first opened. */
export function useScoping(enabled: boolean, initialCity = 'lagos') {
  const [cityKey, setCityKey] = useState(initialCity);
  const [periodDays, setPeriodDays] = useState(30);
  const [networks, setNetworks] = useState<Record<ScopingNetworkKey, boolean>>({airqo: true, openaq: true});
  const [showRuns, setShowRuns] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rankBy, setRankBy] = useState<ActivationRank>('over');
  const [load, setLoad] = useState<Load>({status: 'loading'});
  // Cityzens app observations: every feature starts unticked, so the map
  // shows none until someone picks what to see. The ticks carry across cities.
  const [observationLoad, setObservationLoad] = useState<ObservationLoad>({status: 'loading'});
  const [ticked, setTicked] = useState<Ticked>(NONE_TICKED);
  // An observation picked on the map takes over the right-hand panel until a
  // sensor is picked again (or the city changes).
  const [selectedObservationId, setSelectedObservationId] = useState<number | null>(null);
  const selectSensor = useCallback((id: string) => {
    setSelectedId(id);
    setSelectedObservationId(null);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    setObservationLoad({status: 'loading'});
    fetchScopingObservations(cityKey, abort.signal)
      .then((data) => setObservationLoad({status: 'ready', data}))
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        console.error('[scoping] could not load observations', cityKey, error);
        setObservationLoad({status: 'error'});
      });
    return () => abort.abort();
  }, [cityKey, enabled]);

  const observations = useMemo(
    () => (observationLoad.status === 'ready' ? matchObservations(observationLoad.data.observations, ticked) : []),
    [observationLoad, ticked],
  );

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    setLoad({status: 'loading'});
    setSelectedId(null);
    setSelectedObservationId(null);
    fetchScopingCity(cityKey, abort.signal)
      .then((data) => setLoad({status: 'ready', data}))
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        console.error('[scoping] could not load city', cityKey, error);
        setLoad({status: 'error', message: 'The open sensor networks could not be loaded. Try again in a minute.'});
      });
    return () => abort.abort();
  }, [cityKey, enabled]);

  const data = load.status === 'ready' ? load.data : null;
  const stats = useMemo<SensorStats[]>(() => {
    if (!data) return [];
    return data.sensors
      .filter((sensor) => networks[sensor.network])
      .map((sensor) => sensorStats(sensor, periodDays, data.runs));
  }, [data, networks, periodDays]);
  const ranked = useMemo(() => rankForActivation(stats, rankBy), [stats, rankBy]);

  // Open the top-ranked sensor once data arrives.
  useEffect(() => {
    if (!selectedId && ranked.length) setSelectedId(ranked[0].sensor.id);
  }, [ranked, selectedId]);

  return {
    cityKey, setCityKey, periodDays, setPeriodDays, networks, setNetworks,
    showRuns, setShowRuns, selectedId, setSelectedId, rankBy, setRankBy, load, data, stats, ranked,
    observationLoad, ticked, setTicked, observations,
    selectSensor, selectedObservationId, setSelectedObservationId,
  };
}

export type ScopingState = ReturnType<typeof useScoping>;

function NetworkMark({network, size = 12, color = '#5f7ea6'}: {network: ScopingNetworkKey; size?: number; color?: string}) {
  return network === 'openaq' ? (
    <span aria-hidden className="inline-block shrink-0 rotate-45 rounded-[2px]" style={{width: size * 0.78, height: size * 0.78, margin: `0 ${size * 0.11}px`, background: color}} />
  ) : (
    <span aria-hidden className="inline-block shrink-0 rounded-full" style={{width: size, height: size, background: color}} />
  );
}

// ---------------------------------------------------------------- sidebar

const GROUP_TITLE: Record<ObservationGroup, string> = {positive: 'Positive features', negative: 'Negative features'};

function FeatureGroup({
  group,
  features,
  ticked,
  onChange,
}: {
  group: ObservationGroup;
  features: ScopingFeature[];
  ticked: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
}) {
  const color = OBSERVATION_COLORS[group];
  const toggle = (key: string) => {
    const next = new Set(ticked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  };
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background: color}} />
        <span className="flex-1 text-[12px] font-semibold text-navy">{GROUP_TITLE[group]}</span>
        {features.length ? (
          <span className="flex gap-2 text-[11px] font-semibold">
            <button type="button" onClick={() => onChange(new Set(features.map((f) => f.key)))} className="text-navy/55 hover:text-navy">
              All
            </button>
            <button type="button" onClick={() => onChange(new Set())} disabled={!ticked.size} className="text-navy/55 hover:text-navy disabled:opacity-40">
              None
            </button>
          </span>
        ) : null}
      </div>
      {features.length ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={GROUP_TITLE[group]}>
          {features.map((feature) => {
            const on = ticked.has(feature.key);
            return (
              <label
                key={feature.key}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-1 text-[11.5px] text-navy transition',
                  on ? 'bg-white' : 'border-navy/12 bg-white/60 text-navy/75',
                )}
                style={on ? {borderColor: color} : undefined}
              >
                <input type="checkbox" checked={on} onChange={() => toggle(feature.key)} className="h-3.5 w-3.5" style={{accentColor: color}} />
                {feature.label}
                <span className="text-[10.5px] font-semibold text-navy/45">{feature.count}</span>
              </label>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-navy/50">None tagged here.</p>
      )}
    </div>
  );
}

function ObservationFilters({state}: {state: ScopingState}) {
  const {observationLoad, ticked, setTicked, observations} = state;
  const since =
    observationLoad.status === 'ready'
      ? new Date(`${observationLoad.data.since}T00:00:00`).toLocaleDateString('en-GB', {month: 'short', year: 'numeric'})
      : null;
  const anyTicked = ticked.positive.size + ticked.negative.size > 0;
  return (
    <div className="space-y-3 border-t border-navy/10 pt-4">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={cn(H2, 'text-[13px]')}>Cityzens app observations</h2>
          {anyTicked ? <span className="text-[11px] font-semibold text-navy/60">{observations.length} on the map</span> : null}
        </div>
        <p className="mt-0.5 text-[11px] leading-snug text-navy/55">
          Spotted by Cityzens in the app, last 24 months{since ? ` (since ${since})` : ''}. Tick a feature to show it on the map.
        </p>
      </div>
      {observationLoad.status === 'loading' ? (
        <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">Reading the observations…</p>
      ) : observationLoad.status === 'error' ? (
        <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">The observations could not be loaded. Try again in a minute.</p>
      ) : observationLoad.data.observations.length === 0 ? (
        <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">No observations around this city in the last 24 months.</p>
      ) : (
        <>
          <FeatureGroup
            group="positive"
            features={observationLoad.data.positive_features}
            ticked={ticked.positive}
            onChange={(next) => setTicked((cur) => ({...cur, positive: next}))}
          />
          <FeatureGroup
            group="negative"
            features={observationLoad.data.negative_features}
            ticked={ticked.negative}
            onChange={(next) => setTicked((cur) => ({...cur, negative: next}))}
          />
        </>
      )}
    </div>
  );
}

export function ScopingFilters({state}: {state: ScopingState}) {
  const {data, ranked, selectedId, selectSensor} = state;
  const sensorPanelOpen = state.selectedObservationId == null;
  const counts = useMemo(() => {
    const out: Record<ScopingNetworkKey, number> = {airqo: 0, openaq: 0};
    for (const s of data?.sensors ?? []) out[s.network] += 1;
    return out;
  }, [data]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[1.2fr_1fr] gap-2.5">
        <label className="block">
          <span className={LABEL}>City</span>
          <select value={state.cityKey} onChange={(e) => state.setCityKey(e.target.value)} className={SELECT}>
            {SCOPING_CITIES.map((city) => <option key={city.key} value={city.key}>{city.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>Period</span>
          <select value={state.periodDays} onChange={(e) => state.setPeriodDays(Number(e.target.value))} className={SELECT}>
            {PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}
          </select>
        </label>
      </div>

      <div className="space-y-2">
        <span className={LABEL}>Sensor networks</span>
        {(['airqo', 'openaq'] as const).map((key) => {
          const note = data?.networks.find((n) => n.key === key)?.note;
          return (
            <label key={key} className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-navy/12 px-3 py-2.5">
              <input
                type="checkbox"
                checked={state.networks[key]}
                onChange={() => state.setNetworks((cur) => ({...cur, [key]: !cur[key]}))}
                className="mt-0.5 h-4 w-4 accent-navy"
              />
              <span className="mt-0.5"><NetworkMark network={key} size={14} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-navy">{NETWORK_LABEL[key].name}</span>
                <span className="block text-[11px] text-navy/55">{NETWORK_LABEL[key].desc}</span>
                {note ? <span className="mt-1 block text-[11px] leading-snug text-[#9C4E0C]">{note}</span> : null}
              </span>
              <span className="font-['Space_Grotesk',sans-serif] text-sm font-bold text-navy">{data ? counts[key] : '…'}</span>
            </label>
          );
        })}
        <label className="flex cursor-pointer items-center gap-2 pt-1 text-[12px] font-semibold text-navy">
          <input type="checkbox" checked={state.showRuns} onChange={() => state.setShowRuns((v) => !v)} className="h-4 w-4 accent-orange" />
          Show Cityzens run routes
        </label>
      </div>

      <ObservationFilters state={state} />

      <div className="space-y-2 border-t border-navy/10 pt-4">
        <h2 className={cn(H2, 'text-[13px]')}>Activation suggestions</h2>
        <div className="flex gap-1 rounded-xl bg-[#eef2f7] p-1" role="group" aria-label="Rank suggestions by">
          {([
            {id: 'over', label: 'Days over WHO'},
            {id: 'avg', label: 'Avg PM2.5'},
          ] as const).map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={state.rankBy === option.id}
              onClick={() => state.setRankBy(option.id)}
              className={cn(
                'h-8 flex-1 rounded-lg text-[12px] font-semibold text-navy/60 transition',
                state.rankBy === option.id && 'bg-white text-navy shadow-sm',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {state.load.status === 'loading' ? (
          <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">Reading the open sensors…</p>
        ) : ranked.length === 0 ? (
          <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">No open sensor with data in this period.</p>
        ) : (
          <ol className="space-y-1.5">
            {ranked.slice(0, 10).map((s, index) => {
              const band = pm25Band(s.avg ?? 0);
              const on = sensorPanelOpen && s.sensor.id === selectedId;
              return (
                <li key={s.sensor.id} className={cn('rounded-xl border bg-white', on ? 'border-orange shadow-[0_0_0_1px_#f3722e]' : 'border-navy/10')}>
                  <button type="button" onClick={() => selectSensor(s.sensor.id)} aria-pressed={on} className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-[#f7f9fc]">
                    <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{background: band.color, color: (s.avg ?? 0) > 12 && (s.avg ?? 0) <= 55.4 ? '#011343' : '#fff'}}>{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-navy">{s.sensor.name}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-navy/55">
                        <NetworkMark network={s.sensor.network} size={9} />
                        {NETWORK_LABEL[s.sensor.network].name} · {s.runsNearby ? `${s.runsNearby} run${s.runsNearby > 1 ? 's' : ''} nearby` : 'Never activated'}
                      </span>
                    </span>
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style={{background: band.tint, color: band.text}}
                      title={state.rankBy === 'avg' ? 'Average PM2.5, µg/m³' : 'Days over the WHO limit / days with data'}
                    >
                      {state.rankBy === 'avg' ? (s.avg ?? '–') : `${s.daysOver}/${s.daysWithData}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- main view

function Kpi({value, label, warn}: {value: string; label: string; warn?: boolean}) {
  return (
    <div>
      <p className={cn('text-lg font-bold leading-tight', warn ? 'text-[#C62D1E]' : 'text-navy')}>{value}</p>
      <p className="text-[11px] text-navy/55">{label}</p>
    </div>
  );
}

function SensorPanel({state, stats}: {state: ScopingState; stats: SensorStats}) {
  const {sensor} = stats;
  const [hours, setHours] = useState<Array<number | null> | null>(null);
  useEffect(() => {
    setHours(null);
    if (sensor.network !== 'openaq') return;
    const abort = new AbortController();
    fetchHourOfDay(sensor.id, abort.signal)
      .then((out) => setHours(out.hours))
      .catch(() => undefined);
    return () => abort.abort();
  }, [sensor.id, sensor.network]);

  const band = stats.avg == null ? null : pm25Band(stats.avg);
  const cal = useMemo(() => monthCalendar(sensor), [sensor]);
  const weekdays = useMemo(() => weekdayAveragesFor(sensor, state.periodDays), [sensor, state.periodDays]);
  const known = weekdays.filter((v): v is number => v != null);
  const best = known.length ? weekdays.indexOf(Math.min(...known)) : -1;
  const worst = known.length ? weekdays.indexOf(Math.max(...known)) : -1;
  const max = known.length ? Math.max(...known) : 1;
  const runs = state.data ? runsNear(sensor, state.data.runs) : [];
  const credit = sensor.network === 'openaq' ? `${sensor.provider} via OpenAQ` : 'AirQo';
  const maxHour = Math.max(1, ...(hours ?? []).filter((v): v is number => v != null));

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
      <div className="border-b border-[#dfe5ee] px-3.5 py-3">
        <div className="flex items-center gap-1.5">
          <NetworkMark network={sensor.network} size={11} color={band?.color ?? '#aab6c6'} />
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/50">{NETWORK_LABEL[sensor.network].name}</span>
        </div>
        <h2 className="mt-1.5 font-['Space_Grotesk',sans-serif] text-lg font-bold leading-tight text-navy">{sensor.name}</h2>
        <p className="mt-0.5 text-[11px] text-navy/55">
          {sensor.kind === 'reference' ? 'Reference / government monitor' : 'Low-cost sensor'} · {sensor.provider}
          {sensor.last_seen ? ` · last day ${sensor.last_seen}` : ''}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-px border-b border-[#dfe5ee] bg-[#dfe5ee]">
        {[
          {label: 'Avg', value: stats.avg == null ? '–' : String(stats.avg), unit: 'µg/m³', color: band?.text},
          {label: 'Over WHO', value: String(stats.daysOver), unit: `/${stats.daysWithData} d`},
          {label: 'Peak day', value: stats.peak == null ? '–' : String(Math.round(stats.peak)), unit: ''},
        ].map((k) => (
          <div key={k.label} className="bg-white px-3 py-2.5">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.06em] text-navy/50">{k.label}</p>
            <p className="mt-1 font-['Space_Grotesk',sans-serif] text-[23px] font-bold leading-none" style={{color: k.color ?? '#011343'}}>
              {k.value}<span className="ml-1 text-[11px] font-medium text-navy/50">{k.unit}</span>
            </p>
          </div>
        ))}
      </div>

      <div className="border-b border-[#dfe5ee] px-3.5 py-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className={H2}>Every day, last 12 months</h3>
          <span className="text-[10px] text-navy/50">1 square = 1 day</span>
        </div>
        {/* One row per month, one column per day of the month (1–31). */}
        <div className="grid grid-cols-[26px_repeat(31,minmax(0,1fr))] gap-[2px] text-[9px] leading-none text-navy/50">
          <span />
          {Array.from({length: 31}, (_, i) => (
            <span key={i} className="text-center">{[1, 10, 20, 31].includes(i + 1) ? i + 1 : ''}</span>
          ))}
          {cal.map((month) => [
            <span key={month.key} className="flex items-center font-semibold">{month.label}</span>,
            ...Array.from({length: 31}, (_, i) => {
              const cell = month.days[i];
              if (!cell) return <span key={`${month.key}-${i}`} />;
              return (
                <span
                  key={cell.date}
                  title={cell.future ? '' : `${cell.date}: ${cell.value == null ? 'no data' : `${cell.value} µg/m³`}`}
                  className="block aspect-square rounded-[2px]"
                  style={{background: cell.future ? 'transparent' : cell.value == null ? '#eef2f7' : pm25Band(cell.value).color}}
                />
              );
            }),
          ])}
        </div>
        <div className="mt-1.5 flex items-center justify-end gap-1 text-[9.5px] text-navy/50">
          Cleaner {PM25_BANDS.slice(0, 5).map((b) => <span key={b.label} className="h-2.5 w-2.5 rounded-[2px]" style={{background: b.color}} />)} Worse
          <span className="ml-1 h-2.5 w-2.5 rounded-[2px] bg-[#eef2f7]" /> no data
        </div>
      </div>

      <div className="border-b border-[#dfe5ee] px-3.5 py-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className={H2}>Day of the week</h3>
          <span className="text-[10px] text-navy/50">average PM2.5, {PERIODS.find((p) => p.days === Math.max(state.periodDays, 90))?.label.toLowerCase()}</span>
        </div>
        {known.length ? (
          <div className="space-y-1">
            {weekdays.map((value, i) => (
              <div key={WEEKDAYS[i]} className="flex items-center gap-2 text-[11px]">
                <span className="w-8 font-semibold text-navy/60">{WEEKDAYS[i].slice(0, 3)}</span>
                <span className="h-3 flex-1 overflow-hidden rounded-md bg-[#eef2f7]">
                  {value != null ? <span className="block h-full rounded-md" style={{width: `${(value / max) * 100}%`, background: pm25Band(value).color}} /> : null}
                </span>
                <span className="w-8 text-right font-bold text-navy">{value ?? '–'}</span>
                <span className={cn('w-10 text-[10px] font-bold', i === best ? 'text-[#1E7A45]' : 'text-[#C62D1E]')}>{i === best ? 'Best' : i === worst ? 'Worst' : ''}</span>
              </div>
            ))}
            {best >= 0 && worst >= 0 && best !== worst ? (
              <p className="mt-2 rounded-[10px] bg-[rgba(46,163,91,0.14)] px-2.5 py-2 text-[11.5px] leading-snug text-navy">
                <strong>{WEEKDAYS[best]}s are cleanest here</strong> ({weekdays[best]} vs {weekdays[worst]} µg/m³ on {WEEKDAYS[worst]}s). Run on a {WEEKDAYS[worst]} to show the worst exposure; hold events on a {WEEKDAYS[best]}.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-[11px] text-navy/55">Not enough days in this period.</p>
        )}
      </div>

      {sensor.network === 'openaq' ? (
        <div className="border-b border-[#dfe5ee] px-3.5 py-3">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className={H2}>Time of day</h3>
            <span className="text-[10px] text-navy/50">{hours ? (hourWindow(hours, false) ? `worst ${hourWindow(hours, false)}` : 'last 90 days') : 'loading…'}</span>
          </div>
          <div className="flex h-[54px] items-end gap-[2px]">
            {(hours ?? Array(24).fill(null)).map((v, h) => (
              <span key={h} title={v == null ? `${h}:00 no data` : `${h}:00 ${v} µg/m³`} className="flex-1 rounded-t-[2px]" style={{height: v == null ? 2 : Math.max(3, (v / maxHour) * 54), background: v == null ? '#eef2f7' : pm25Band(v).color}} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[9.5px] text-navy/50"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
        </div>
      ) : null}

      <div className="space-y-2 px-3.5 py-3">
        <p className="rounded-[10px] bg-[#f4f7fb] px-3 py-2.5 text-xs leading-snug text-navy">
          <strong>{runs.length ? `${runs.length} Cityzens run${runs.length > 1 ? 's' : ''} nearby.` : 'No Cityzens run here yet.'}</strong>{' '}
          A run here would show what is behind the readings: traffic, generators, burning or industry.
        </p>
        <Link href="/dashboard/runs" className="flex h-10 items-center justify-center rounded-xl bg-orange text-sm font-semibold text-white transition hover:bg-orange/90">
          Plan a run here
        </Link>
        <p className="text-[10px] text-navy/50">Data: {credit}. Open data, used with credit.</p>
      </div>
    </section>
  );
}

function weekdayAveragesFor(sensor: SensorStats['sensor'], periodDays: number) {
  // Weekday patterns need several weeks: use at least 90 days.
  return weekdayAveragesImpl(sensor, Math.max(periodDays, 90));
}

export function ScopingView({state}: {state: ScopingState}) {
  const {load, data, stats, selectedId, selectSensor, selectedObservationId, setSelectedObservationId} = state;
  const selected = stats.find((s) => s.sensor.id === selectedId) ?? null;
  const visibleSensors = useMemo(() => stats.map((s) => s.sensor), [stats]);
  // The monthly chart follows the picked sensor; "All sensors" shows the city.
  const [monthScope, setMonthScope] = useState<'sensor' | 'city'>('sensor');
  const monthSensors = useMemo(
    () => (monthScope === 'sensor' && selected ? [selected.sensor] : visibleSensors),
    [monthScope, selected, visibleSensors],
  );
  const months = useMemo(() => monthlyAverages(monthSensors), [monthSensors]);
  const monthsForSensor = monthScope === 'sensor' && selected != null;
  const withData = stats.filter((s) => s.avg != null);
  const cityAvg = withData.length ? Math.round((withData.reduce((a, s) => a + (s.avg ?? 0), 0) / withData.length) * 10) / 10 : null;
  const activated = withData.filter((s) => s.runsNearby > 0).length;
  const knownMonths = months.filter((m) => m.value != null);
  const cleanest = knownMonths.length ? knownMonths.reduce((a, b) => ((a.value ?? 0) <= (b.value ?? 0) ? a : b)) : null;
  const worst = knownMonths.length ? knownMonths.reduce((a, b) => ((a.value ?? 0) >= (b.value ?? 0) ? a : b)) : null;
  const maxMonth = Math.max(WHO_DAILY_PM25 * 1.5, ...knownMonths.map((m) => m.value ?? 0));
  const cityName = data?.city.name ?? SCOPING_CITIES.find((c) => c.key === state.cityKey)?.name ?? '';
  const periodLabel = PERIODS.find((p) => p.days === state.periodDays)?.label.toLowerCase();

  return (
    // On wide screens the view fits the screen like the runs view: the map takes
    // the spare height and the sensor panel scrolls inside itself. Narrower
    // screens stack everything and scroll the page.
    <div className="flex h-full flex-col gap-3 overflow-y-auto bg-[#e8edf4] px-4 pb-4 pt-3.5 lg:overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3.5 px-1">
        <div className="flex flex-wrap items-end gap-7">
          <div>
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-navy/50">Showing</p>
            <p className="text-xl font-bold text-navy">Scoping · {cityName}</p>
          </div>
          <Kpi value={data ? String(stats.length) : '…'} label="open sensors" />
          <Kpi value={data ? String(new Set(stats.map((s) => s.sensor.network)).size) : '…'} label="networks" />
          <Kpi value={cityAvg == null ? '–' : String(cityAvg)} label="avg PM2.5 µg/m³" />
          <Kpi value={data ? `${activated} of ${withData.length}` : '…'} label="activated (run within 5 km)" />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-navy">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/50">Avg PM2.5 µg/m³</span>
          {PM25_BANDS.slice(0, 5).map((b, i) => (
            <span key={b.label} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{background: b.color}} />
              {i === 0 ? '0' : Math.round(PM25_BANDS[i - 1].max)}–{Math.round(b.max)}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-stretch gap-3 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(360px,440px)] xl:grid-cols-[minmax(0,1fr)_minmax(420px,520px)] lg:grid-rows-[minmax(0,1fr)]">
        <section className="relative flex min-h-[520px] min-w-0 flex-[999_1_520px] flex-col overflow-hidden rounded-2xl bg-white lg:min-h-0">
          <div className="flex items-baseline justify-between gap-2 border-b border-[#dfe5ee] px-3.5 pb-2 pt-2.5">
            <h2 className={H2}>Open sensors · average PM2.5, {periodLabel}</h2>
            <span className="text-[10px] text-navy/50">bigger = more days over WHO</span>
          </div>
          <div className="relative min-h-[480px] flex-1 lg:min-h-0">
            {data ? (
              <ScopingMap
                city={data.city}
                stats={stats}
                runs={data.runs}
                showRuns={state.showRuns}
                observations={state.observations}
                selectedId={selectedObservationId == null ? selectedId : null}
                onSelect={selectSensor}
                selectedObservationId={selectedObservationId}
                onSelectObservation={setSelectedObservationId}
              />
            ) : null}
            {load.status !== 'ready' ? (
              <div className="absolute inset-0 z-[500] flex items-center justify-center bg-[rgba(232,237,244,0.72)] p-6">
                <div className="max-w-sm rounded-2xl bg-white px-5 py-4 text-center text-sm text-navy shadow-lg">
                  {load.status === 'loading'
                    ? `Reading the open sensors around ${cityName}… The first load of a city can take up to a minute.`
                    : load.message}
                </div>
              </div>
            ) : null}
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[450] flex flex-col gap-1.5 rounded-[10px] bg-white/95 px-3 py-2 text-[11px] text-navy shadow">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-navy/50">Marker shape = network</span>
              <span className="flex items-center gap-2"><NetworkMark network="airqo" size={12} />AirQo · low-cost</span>
              <span className="flex items-center gap-2"><NetworkMark network="openaq" size={12} />OpenAQ · reference / government</span>
              <span className="flex items-center gap-2"><span className="w-4 border-t-[3px] border-dotted border-navy" />Cityzens run route</span>
              {state.ticked.positive.size ? (
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{background: OBSERVATION_COLORS.positive, margin: '0 3px'}} />
                  Positive observation (icon = feature)
                </span>
              ) : null}
              {state.ticked.negative.size ? (
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{background: OBSERVATION_COLORS.negative, margin: '0 3px'}} />
                  Negative observation (icon = feature)
                </span>
              ) : null}
            </div>
          </div>
        </section>
        <div className="flex min-w-[280px] max-w-[480px] flex-[1_1_380px] flex-col lg:min-h-0 lg:min-w-0 lg:max-w-none">
          {selectedObservationId != null ? (
            <ObservationPanel
              key={selectedObservationId}
              observationId={selectedObservationId}
              stats={stats}
              periodLabel={periodLabel}
              backTo={selected?.sensor.name ?? null}
              onBack={() => setSelectedObservationId(null)}
              onSelectSensor={selectSensor}
            />
          ) : selected ? (
            <SensorPanel state={state} stats={selected} />
          ) : (
            <section className="rounded-2xl bg-white p-4 text-sm text-navy/60 lg:flex-1">Pick a sensor on the map or in the list.</section>
          )}
        </div>
      </div>

      <section className="flex shrink-0 flex-wrap items-stretch gap-5 rounded-2xl bg-white pb-3.5 pt-3" style={{paddingLeft: 18, paddingRight: 18}}>
        <div className="min-w-0 flex-[3_1_520px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/50">
              When is the air cleanest? · monthly average, last 12 months ·{' '}
              <span className="normal-case tracking-normal text-navy">
                {monthsForSensor ? selected.sensor.name : `all ${visibleSensors.length} ${cityName} sensors`}
              </span>
            </h2>
            <div className="flex gap-1 rounded-lg bg-[#eef2f7] p-0.5" role="group" aria-label="Monthly chart shows">
              {([
                {id: 'sensor', label: 'Selected sensor'},
                {id: 'city', label: 'All sensors'},
              ] as const).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={monthScope === option.id}
                  disabled={option.id === 'sensor' && !selected}
                  onClick={() => setMonthScope(option.id)}
                  className={cn(
                    'h-6 rounded-md px-2.5 text-[11px] font-semibold text-navy/60 transition disabled:opacity-40',
                    monthScope === option.id && 'bg-white text-navy shadow-sm',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="relative mt-2.5 grid h-[120px] grid-cols-12 items-end gap-2">
            <div aria-hidden className="absolute inset-x-0 border-t-[1.5px] border-dashed border-navy/50" style={{bottom: 22 + (WHO_DAILY_PM25 / maxMonth) * 80}} />
            {months.map((m) => (
              <div key={m.key} className="flex flex-col items-center gap-0.5">
                <span className="text-[10px] font-semibold text-navy/50">{m.value == null ? '' : Math.round(m.value)}</span>
                <div className="w-full rounded-t-[5px]" style={{height: m.value == null ? 2 : Math.max(3, (m.value / maxMonth) * 80), background: m.value == null ? '#eef2f7' : pm25Band(m.value).color}} />
                <span className="text-[10.5px] text-navy/50">{m.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-[1_1_220px] flex-col justify-center gap-2 text-[13px]">
          <div className="flex justify-between gap-2 rounded-[10px] bg-[rgba(46,163,91,0.14)] px-3 py-2"><span className="font-semibold text-[#1E7A45]">Cleanest month</span><strong>{cleanest ? `${cleanest.label} (${Math.round(cleanest.value ?? 0)})` : '–'}</strong></div>
          <div className="flex justify-between gap-2 rounded-[10px] bg-[rgba(220,59,42,0.16)] px-3 py-2"><span className="font-semibold text-[#C62D1E]">Worst month</span><strong>{worst ? `${worst.label} (${Math.round(worst.value ?? 0)})` : '–'}</strong></div>
          <p className="text-[11px] leading-snug text-navy/55">Dashed line: WHO daily guideline, {WHO_DAILY_PM25} µg/m³. Months without data are left blank.</p>
        </div>
      </section>
      <p className="shrink-0 px-1 text-[10.5px] text-navy/50">
        Sources: OpenAQ and AirQo open data{data ? `, read ${new Date(data.generated_at).toLocaleString('en-GB', {dateStyle: 'medium', timeStyle: 'short'})}` : ''}. Low-cost sensors are calibrated by their network; treat them as indicative.
      </p>
    </div>
  );
}
