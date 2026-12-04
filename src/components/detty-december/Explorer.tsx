'use client';

import {useCallback, useEffect, useMemo, useRef, useState, type CSSProperties} from 'react';
import {ArrowLeft, Hexagon, MapPin, Pause, Play, Search, Square} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {LanguageSwitcher} from '@/components/ui/Chrome';
import {isApiError} from '@/lib/api';
import {pm25Legend} from '@/lib/aqi';
import {OBSERVATION_COLORS} from '@/lib/observation-icons';
import {matchObservations, type ObservationGroup, type ScopingFeature, type ScopingObservations} from '@/lib/scoping';
import {cn} from '@/lib/utils';
import {anton} from '@/lib/fonts';
import {
  areaToParams,
  fetchInsight,
  fetchLayers,
  fetchLgas,
  fetchObservations,
  fetchOverview,
  fetchReport,
  rangeFor,
  searchAreas,
  type AreaQuery,
  type ChatAction,
  type ColourScale,
  type GeoJsonGeometry,
  type Layer,
  type LayerImages,
  type LgaCollection,
  type Overview,
  type SearchResult,
} from '@/lib/detty-december';
import {ExplorerMap, type DrawMode} from './ExplorerMap';
import {ScaleBar} from './AreaAnimation';
import {PanelEdge, usePanelLayout} from './PanelEdge';
import {ChatPanel} from './ChatPanel';
import {ReportPanel, type InsightLoad, type ReportLoad} from './ReportPanel';

type Load<T> = {status: 'loading'} | {status: 'error'} | {status: 'ready'; data: T};
type Ticked = Record<ObservationGroup, ReadonlySet<string>>;
type AreaTab = 'lga' | 'search' | 'draw';

const NONE_TICKED: Ticked = {positive: new Set(), negative: new Set()};
const RADII = [500, 1000, 2000, 5000];
const FRAME_MS = 1300;
const H2 = 'text-[12px] font-bold uppercase tracking-[0.1em] text-navy/55';

function useLoad<T>(fetcher: (signal: AbortSignal) => Promise<T>): Load<T> {
  const [load, setLoad] = useState<Load<T>>({status: 'loading'});
  useEffect(() => {
    const controller = new AbortController();
    fetcher(controller.signal)
      .then((data) => setLoad({status: 'ready', data}))
      .catch(() => {
        if (!controller.signal.aborted) setLoad({status: 'error'});
      });
    return () => controller.abort();
  }, [fetcher]);
  return load;
}

function errorMessage(error: unknown, fallback: string): string {
  if (isApiError(error) && error.status >= 400 && error.status < 500 && error.message) return error.message;
  return fallback;
}

// ---------------------------------------------------------------- left panel pieces

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{value: T; label: string}>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="flex rounded-xl bg-navy/5 p-1" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-[38px] flex-1 rounded-lg px-2 text-[13px] font-semibold transition',
            value === option.value ? 'bg-white text-navy shadow-sm' : 'text-navy/60 hover:text-navy',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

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
  const t = useTranslations('DettyDecember.observations');
  const color = OBSERVATION_COLORS[group];
  const title = group === 'positive' ? t('positive') : t('negative');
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
        <span className="flex-1 text-[12.5px] font-semibold text-navy">{title}</span>
        {features.length ? (
          <span className="flex gap-2 text-[11.5px] font-semibold">
            <button type="button" onClick={() => onChange(new Set(features.map((f) => f.key)))} className="text-navy/55 hover:text-navy">
              {t('all')}
            </button>
            <button type="button" onClick={() => onChange(new Set())} disabled={!ticked.size} className="text-navy/55 hover:text-navy disabled:opacity-40">
              {t('none')}
            </button>
          </span>
        ) : null}
      </div>
      {features.length ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={title}>
          {features.map((feature) => {
            const on = ticked.has(feature.key);
            return (
              <label
                key={feature.key}
                className={cn(
                  'inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[12px] text-navy transition',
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
        <p className="text-[11.5px] text-navy/50">{t('noneTagged')}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- explorer

export function Explorer({initialArea}: {initialArea: AreaQuery | null}) {
  const t = useTranslations('DettyDecember');
  const locale = useLocale();

  // Data that never changes while the page is open.
  const images = useLoad<LayerImages>(fetchLayers);
  const overview = useLoad<Overview>(fetchOverview);
  const lgas = useLoad<LgaCollection>(fetchLgas);
  const observationLoad = useLoad<ScopingObservations>(fetchObservations);
  const years = images.status === 'ready' ? images.data.years : [];

  // Map controls.
  const [layer, setLayer] = useState<Layer>('lst');
  const [scale, setScale] = useState<ColourScale>('shared');
  const [yearIndex, setYearIndex] = useState(5);
  const [playing, setPlaying] = useState(false);
  const [opacity, setOpacity] = useState(0.9);
  const [showLgas, setShowLgas] = useState(true);
  const [showSites, setShowSites] = useState(true);
  const [ticked, setTicked] = useState<Ticked>(NONE_TICKED);

  useEffect(() => {
    if (years.length) setYearIndex((i) => Math.min(i, years.length - 1));
  }, [years.length]);
  useEffect(() => {
    if (!playing || years.length < 2) return;
    const id = window.setInterval(() => setYearIndex((i) => (i + 1) % years.length), FRAME_MS);
    return () => window.clearInterval(id);
  }, [playing, years.length]);
  const pickYear = useCallback((index: number) => {
    setPlaying(false);
    setYearIndex(index);
  }, []);

  // The chosen area and its report.
  const [query, setQuery] = useState<AreaQuery | null>(initialArea);
  const [queryName, setQueryName] = useState<string | null>(null);
  const [reportLoad, setReportLoad] = useState<ReportLoad>(initialArea ? {status: 'loading', name: null} : {status: 'idle'});
  const [insightLoad, setInsightLoad] = useState<InsightLoad>({status: 'idle'});
  const [reportTry, setReportTry] = useState(0);
  const [insightTry, setInsightTry] = useState(0);
  const reportRef = useRef<HTMLDivElement>(null);

  const panels = usePanelLayout();
  const {setOpen: setPanelOpen} = panels;
  const choose = useCallback((next: AreaQuery | null, name: string | null = null) => {
    setQuery(next);
    setQueryName(name);
    if (next) setPanelOpen('right', true);
    if (next && window.matchMedia('(max-width: 1023px)').matches) {
      window.setTimeout(() => reportRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}), 50);
    }
  }, [setPanelOpen]);

  useEffect(() => {
    if (!query) {
      setReportLoad({status: 'idle'});
      return;
    }
    const controller = new AbortController();
    setReportLoad({status: 'loading', name: queryName});
    fetchReport(query, controller.signal)
      .then((report) => setReportLoad({status: 'ready', report}))
      .catch((error) => {
        if (!controller.signal.aborted) setReportLoad({status: 'error', message: errorMessage(error, t('report.errorGeneric'))});
      });
    return () => controller.abort();
    // queryName is only a label for the loading state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, reportTry, t]);

  const reportReady = reportLoad.status === 'ready';
  useEffect(() => {
    if (!query || !reportReady) {
      setInsightLoad({status: 'idle'});
      return;
    }
    const controller = new AbortController();
    setInsightLoad({status: 'loading'});
    fetchInsight(query, locale, controller.signal)
      .then((insight) => setInsightLoad({status: 'ready', insight}))
      .catch((error) => {
        if (controller.signal.aborted) return;
        const message = isApiError(error) && error.status === 429 ? t('report.insight.busy') : t('report.insight.error');
        setInsightLoad({status: 'error', message});
      });
    return () => controller.abort();
  }, [query, reportReady, locale, insightTry, t]);

  // Keep the address bar shareable (drawn shapes stay out of it).
  const params = query ? areaToParams(query) : null;
  const search = params ? `?${params}` : '';
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.search === search) return;
    url.search = search;
    window.history.replaceState(window.history.state, '', url);
  }, [search]);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin + window.location.pathname), []);
  const shareUrl = params && origin ? `${origin}${search}` : null;

  // Choosing an area.
  const [tab, setTab] = useState<AreaTab>('lga');
  const [radius, setRadius] = useState(1000);
  const [drawMode, setDrawMode] = useState<DrawMode>(null);
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = term.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchAreas(q, controller.signal)
        .then((found) => setResults(found))
        .catch(() => {
          if (!controller.signal.aborted) setResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  const pickResult = (r: SearchResult) => {
    if (r.kind === 'lga' && r.id) choose({lga: r.id}, r.name);
    else if (r.kind === 'place' && r.id) choose({place: r.id, radius_m: radius}, r.name);
    else if (r.kind === 'site' && r.id) choose({site: r.id, radius_m: radius}, r.name);
    else if (r.geometry) choose({geometry: r.geometry, name: r.name.slice(0, 120)}, r.name);
    else choose({point: [Number(r.lat.toFixed(6)), Number(r.lon.toFixed(6))], radius_m: radius, name: r.name.slice(0, 120)}, r.name);
  };

  // Changing the radius redraws the circle around a place, site or pin.
  const changeRadius = (value: number) => {
    setRadius(value);
    setQuery((cur) => (cur && ('place' in cur || 'site' in cur || 'point' in cur) ? {...cur, radius_m: value} : cur));
  };

  const onDrawn = useCallback(
    (geometry: GeoJsonGeometry) => {
      setDrawMode(null);
      choose({geometry, name: t('area.drawnName')}, t('area.drawnName'));
    },
    [choose, t],
  );
  const onPoint = useCallback(
    (lat: number, lon: number) => {
      setDrawMode(null);
      const name = t('area.pinName', {lat: lat.toFixed(4), lon: lon.toFixed(4)});
      choose({point: [Number(lat.toFixed(6)), Number(lon.toFixed(6))], radius_m: radius, name}, name);
    },
    [choose, radius, t],
  );
  const onPickLga = useCallback((id: string) => choose({lga: id}), [choose]);
  const onPickSite = useCallback((id: string) => choose({site: id, radius_m: radius}), [choose, radius]);
  const onChatAction = useCallback(
    (action: ChatAction) => {
      if (action.kind === 'open_lga') choose({lga: action.id}, action.label);
      else if (action.kind === 'open_site') choose({site: action.id, radius_m: radius}, action.label);
      else choose({place: action.id, radius_m: radius}, action.label);
    },
    [choose, radius],
  );

  // Observations on the map.
  const matched = useMemo(
    () => (observationLoad.status === 'ready' ? matchObservations(observationLoad.data.observations, ticked) : []),
    [observationLoad, ticked],
  );

  const area = reportLoad.status === 'ready' ? reportLoad.report.area : null;
  const lgaValue = query && 'lga' in query ? query.lga : '';
  const sortedLgas = overview.status === 'ready' ? overview.data.lgas : [];
  const imageData = images.status === 'ready' ? images.data : null;
  const controls = imageData
    ? {
        images: imageData,
        layer,
        onLayer: setLayer,
        scale,
        yearIndex,
        playing,
        onTogglePlay: () => setPlaying((p) => !p),
        onPickYear: pickYear,
      }
    : null;
  const legendRange = imageData ? rangeFor(imageData, layer, yearIndex, scale) : null;
  const failed = images.status === 'error' || overview.status === 'error';
  const radiusApplies = !query || 'place' in query || 'site' in query || 'point' in query;

  return (
    <div
      className="flex min-h-dvh flex-col bg-[#f6f8fb] lg:h-dvh"
      style={{'--dd-chat-right': `${(panels.layout.rightOpen ? panels.layout.right : 0) + 20}px`} as CSSProperties}
    >
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-navy/10 bg-white px-3 sm:px-5">
        <Link href="/" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[13px] font-semibold text-navy hover:bg-navy/5">
          <ArrowLeft size={16} aria-hidden />
          <span className="hidden sm:inline">{t('header.back')}</span>
        </Link>
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className={cn('truncate text-[22px] leading-none tracking-wide text-navy', anton.className)}>DETTY DECEMBER</span>
          <span className="hidden truncate text-[12.5px] text-navy/55 md:inline">{t('header.tagline')}</span>
        </div>
        <LanguageSwitcher tone="light" />
      </header>

      {failed ? (
        <div role="alert" className="bg-orange-50 px-5 py-2 text-[13px] text-orange-900">
          {t('errors.load')}{' '}
          <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>
            {t('errors.reload')}
          </button>
        </div>
      ) : null}

      <main
        className="flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-cols-[var(--dd-cols)]"
        style={{'--dd-cols': panels.columns} as CSSProperties}
      >
        {/* ---------------------------------------------------------- map */}
        <div className="relative h-[60vh] min-h-[360px] lg:col-start-2 lg:row-start-1 lg:h-auto lg:min-h-0">
          {imageData ? (
            <ExplorerMap
              images={imageData}
              layer={layer}
              scale={scale}
              yearIndex={yearIndex}
              opacity={opacity}
              lgas={lgas.status === 'ready' ? lgas.data : null}
              showLgas={showLgas}
              sites={overview.status === 'ready' ? overview.data.sites : []}
              showSites={showSites}
              observations={matched}
              area={area}
              drawMode={drawMode}
              onDrawn={onDrawn}
              onPoint={onPoint}
              onDrawEnd={() => setDrawMode(null)}
              onPickLga={onPickLga}
              onPickSite={onPickSite}
            />
          ) : (
            <div className="h-full w-full animate-pulse bg-[#dbe4ee]" />
          )}
          {(['left', 'right'] as const).map((side) => {
            const open = side === 'left' ? panels.layout.leftOpen : panels.layout.rightOpen;
            const which = side === 'left' ? 'controls' : 'report';
            return (
              <PanelEdge
                key={side}
                side={side}
                open={open}
                width={panels.layout[side]}
                onResize={(width) => panels.resize(side, width)}
                onReset={() => panels.reset(side)}
                onToggle={() => panels.setOpen(side, !open)}
                resizeLabel={t(`panels.resize.${which}`)}
                hideLabel={t(`panels.hide.${which}`)}
                showLabel={t(`panels.show.${which}`)}
              />
            );
          })}
          {imageData ? (
            <div className="pointer-events-none absolute bottom-3 left-3 z-[600] w-[min(220px,calc(100%-24px))] rounded-xl bg-white/95 p-2.5 shadow-md ring-1 ring-navy/10 sm:w-[280px] sm:p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11.5px] font-semibold leading-tight text-navy sm:text-[12px]">{t(`layers.${layer}.title`)}</span>
                <span className="text-lg font-bold tabular-nums text-navy">{years[yearIndex]}</span>
              </div>
              <ScaleBar stops={imageData.stops} lo={legendRange![0]} hi={legendRange![1]} className="mt-1.5" />
              {scale === 'own' ? (
                <div className="mt-1 text-[10.5px] leading-snug text-navy/55">{t('legend.ownRange', {year: years[yearIndex]})}</div>
              ) : null}
              {showSites ? (
                <div className="mt-2 hidden border-t border-navy/10 pt-2 sm:block">
                  <div className="text-[10.5px] font-semibold text-navy/60">{t('legend.pm25')}</div>
                  <div className="mt-1 flex gap-1">
                    {pm25Legend()
                      .slice(0, 5)
                      .map((band) => (
                        <span key={band.color} className="flex-1" title={band.label}>
                          <span className="block h-2 rounded-full" style={{background: band.color}} />
                          <span className="block text-[9.5px] tabular-nums text-navy/55">{band.from}</span>
                        </span>
                      ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* ---------------------------------------------------------- controls */}
        <aside
          className={cn(
            'space-y-6 border-navy/10 bg-white px-5 py-5 lg:col-start-1 lg:row-start-1 lg:overflow-y-auto lg:border-r',
            !panels.layout.leftOpen && 'lg:hidden',
          )}
          aria-label={t('controls.label')}
        >
          <div>
            <p className="text-[13.5px] leading-relaxed text-navy/75">{t('intro')}</p>
          </div>

          <section className="space-y-3">
            <h2 className={H2}>{t('controls.mapTitle')}</h2>
            <Segmented
              value={layer}
              onChange={setLayer}
              label={t('controls.layer')}
              options={[
                {value: 'lst', label: t('layers.lst.short')},
                {value: 'air', label: t('layers.air.short')},
              ]}
            />
            <p className="text-[12px] leading-snug text-navy/60">{t(`layers.${layer}.about`)}</p>
            <div className="space-y-1.5">
              <div className="text-[12.5px] font-semibold text-navy">{t('controls.scale')}</div>
              <Segmented
                value={scale}
                onChange={setScale}
                label={t('controls.scale')}
                options={[
                  {value: 'shared', label: t('controls.scaleShared')},
                  {value: 'own', label: t('controls.scaleOwn')},
                ]}
              />
              <p className="text-[11.5px] leading-snug text-navy/55">
                {scale === 'shared' ? t('controls.scaleSharedHint') : t('controls.scaleOwnHint')}
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                disabled={years.length < 2}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-orange px-4 text-[13px] font-bold text-white hover:bg-orange-600 disabled:opacity-40"
              >
                {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
                {playing ? t('controls.pause') : t('controls.play')}
              </button>
              <div className="grid grid-cols-6 gap-1" role="group" aria-label={t('controls.year')}>
                {years.map((year, i) => (
                  <button
                    key={year}
                    type="button"
                    aria-pressed={i === yearIndex}
                    onClick={() => pickYear(i)}
                    className={cn(
                      'min-h-[34px] rounded-lg text-[12px] font-semibold tabular-nums',
                      i === yearIndex ? 'bg-navy text-white' : 'bg-navy/5 text-navy/70 hover:bg-navy/10',
                    )}
                  >
                    {year}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-3 text-[12.5px] text-navy/70">
              <span className="w-20 shrink-0">{t('controls.opacity')}</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(event) => setOpacity(Number(event.target.value))}
                className="flex-1 accent-orange"
              />
            </label>
            <div className="space-y-1.5">
              <label className="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-[13px] text-navy">
                <input type="checkbox" checked={showLgas} onChange={() => setShowLgas((v) => !v)} className="h-4 w-4 accent-orange" />
                {t('controls.showLgas')}
              </label>
              <label className="flex min-h-[32px] cursor-pointer items-center gap-2.5 text-[13px] text-navy">
                <input type="checkbox" checked={showSites} onChange={() => setShowSites((v) => !v)} className="h-4 w-4 accent-orange" />
                {t('controls.showSites')}
              </label>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className={H2}>{t('area.title')}</h2>
            <Segmented
              value={tab}
              onChange={(value) => {
                setTab(value);
                if (value !== 'draw') setDrawMode(null);
              }}
              label={t('area.title')}
              options={[
                {value: 'lga', label: t('area.tabLga')},
                {value: 'search', label: t('area.tabSearch')},
                {value: 'draw', label: t('area.tabDraw')},
              ]}
            />
            {tab === 'lga' ? (
              <div className="space-y-2">
                <label className="block text-[12.5px] font-semibold text-navy" htmlFor="dd-lga">
                  {t('area.lgaLabel')}
                </label>
                <select
                  id="dd-lga"
                  value={lgaValue}
                  onChange={(event) => (event.target.value ? choose({lga: event.target.value}) : choose(null))}
                  className="min-h-[44px] w-full rounded-xl border border-navy/15 bg-white px-3 text-[14px] text-navy"
                >
                  <option value="">{t('area.lgaPlaceholder')}</option>
                  {sortedLgas.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11.5px] text-navy/55">{t('area.lgaHint')}</p>
              </div>
            ) : tab === 'search' ? (
              <div className="space-y-2">
                <label className="relative block">
                  <span className="sr-only">{t('area.searchLabel')}</span>
                  <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy/40" />
                  <input
                    type="search"
                    value={term}
                    maxLength={80}
                    onChange={(event) => setTerm(event.target.value)}
                    placeholder={t('area.searchPlaceholder')}
                    className="min-h-[44px] w-full rounded-xl border border-navy/15 bg-white pl-9 pr-3 text-[14px] text-navy outline-none focus:border-cyan"
                  />
                </label>
                {searching ? <p className="text-[12px] text-navy/55">{t('area.searching')}</p> : null}
                {results && !searching ? (
                  results.length ? (
                    <ul className="divide-y divide-navy/5 overflow-hidden rounded-xl border border-navy/10">
                      {results.map((r, i) => (
                        <li key={`${r.kind}-${r.id ?? i}-${r.name}`}>
                          <button
                            type="button"
                            onClick={() => pickResult(r)}
                            className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left hover:bg-navy/5"
                          >
                            <MapPin size={14} aria-hidden className="shrink-0 text-orange" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-semibold text-navy">{r.name}</span>
                              <span className="block truncate text-[11px] text-navy/55">
                                {r.kind === 'osm' ? r.detail : t(`kinds.${r.kind}`)}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[12px] text-navy/55">{t('area.noResults')}</p>
                  )
                ) : null}
                <p className="text-[11px] text-navy/45">{t('area.osmCredit')}</p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['rectangle', Square, t('area.drawRect')],
                      ['polygon', Hexagon, t('area.drawPoly')],
                      ['point', MapPin, t('area.drawPoint')],
                    ] as const
                  ).map(([mode, Icon, label]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={drawMode === mode}
                      onClick={() => setDrawMode((cur) => (cur === mode ? null : mode))}
                      className={cn(
                        'flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border text-[12px] font-semibold',
                        drawMode === mode ? 'border-orange bg-orange-50 text-orange-800' : 'border-navy/15 text-navy hover:bg-navy/5',
                      )}
                    >
                      <Icon size={18} aria-hidden />
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-[11.5px] text-navy/55">{t('area.drawHint')}</p>
              </div>
            )}
            {radiusApplies && tab !== 'lga' ? (
              <label className="flex items-center gap-3 text-[12.5px] text-navy/70">
                <span className="shrink-0">{t('area.radius')}</span>
                <select
                  value={radius}
                  onChange={(event) => changeRadius(Number(event.target.value))}
                  className="min-h-[36px] rounded-lg border border-navy/15 bg-white px-2 text-[13px] text-navy"
                >
                  {RADII.map((r) => (
                    <option key={r} value={r}>
                      {r < 1000 ? `${r} m` : `${r / 1000} km`}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {query ? (
              <button type="button" onClick={() => choose(null)} className="text-[12.5px] font-semibold text-navy/60 underline hover:text-navy">
                {t('area.clear')}
              </button>
            ) : null}
          </section>

          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className={H2}>{t('observations.title')}</h2>
              {ticked.positive.size + ticked.negative.size ? (
                <span className="shrink-0 whitespace-nowrap text-[11.5px] font-semibold text-navy/60">{t('observations.onMap', {count: matched.length})}</span>
              ) : null}
            </div>
            <p className="text-[12px] leading-snug text-navy/60">{t('observations.about')}</p>
            {observationLoad.status === 'loading' ? (
              <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">{t('observations.loading')}</p>
            ) : observationLoad.status === 'error' ? (
              <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">{t('observations.error')}</p>
            ) : observationLoad.data.observations.length === 0 ? (
              <p className="rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">{t('observations.empty')}</p>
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
          </section>

          <p className="border-t border-navy/10 pt-4 text-[11px] leading-snug text-navy/50">
            {t('report.sources')}
          </p>
        </aside>

        {/* ---------------------------------------------------------- report */}
        <div
          ref={reportRef}
          className={cn(
            'scroll-mt-2 border-navy/10 bg-white lg:col-start-3 lg:row-start-1 lg:overflow-y-auto lg:border-l',
            !panels.layout.rightOpen && 'lg:hidden',
          )}
        >
          <ReportPanel
            load={reportLoad}
            insight={insightLoad}
            overview={overview.status === 'ready' ? overview.data : null}
            controls={controls}
            shareUrl={shareUrl}
            onClose={() => choose(null)}
            onRetry={() => setReportTry((n) => n + 1)}
            onRetryInsight={() => setInsightTry((n) => n + 1)}
            onPickLga={onPickLga}
            onShowObservations={(positive, negative) => setTicked({positive: new Set(positive), negative: new Set(negative)})}
          />
        </div>
      </main>

      <ChatPanel
        area={query}
        areaName={area?.name ?? null}
        onAction={onChatAction}
      />
    </div>
  );
}
