'use client';

import {useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ChevronDown,
  Database,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
} from 'lucide-react';
import {Link, useRouter} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {TourLauncher} from '@/components/tour/TourLauncher';
import {apiFetch, isApiError, PROJECTS, RUNS} from '@/lib/api';
import type {AircastSessionOut, Project, RunOut, SessionCityOut} from '@/lib/api';
import {pm25Band} from '@/lib/aqi';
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
import {fetchRunOverviews, type RunOverview} from '@/lib/runs/run-overview';
import {
  fetchSessionCities,
  PORTAL_SESSIONS_ENABLED,
  type SessionQuery,
} from '@/lib/sessions/aircast-sessions';
import {
  buildPortalCatalogue,
  firstYearWithRuns,
  runsForFilters,
  type PortalCatalogue,
  type PortalRunOption,
} from '@/data/portal-runs';
import type {AgentCard} from '@/lib/ai/data-agent';
import {DataPortal} from './DataPortal';
import {CompareView} from './CompareView';
import {ScopingFilters, ScopingView, useScoping} from './scoping/Scoping';
import {PortalAgent, useAgentChat} from './PortalAgent';
import {PortalOverview, type OverviewItem} from './PortalOverview';
import {RunHeader, type DownloadKind} from './RunHeader';
import {
  defaultSessionQuery,
  fetchPortalSession,
  SessionFilters,
  sessionSensor,
  sessionToItem,
  toPortalSession,
  useSessionList,
  type PortalSession,
} from './PortalSessions';

type CatalogueState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'ready'; catalogue: PortalCatalogue};

type Mode = 'scoping' | 'runs' | 'sessions' | 'agent';

/** Up to this many runs (or sessions) can be ticked for a comparison. */
const MAX_SELECTED = 4;
// Stable objects: the overview map redraws when its props change.
const RUN_NOUN = {one: 'run', many: 'runs'};
const SESSION_NOUN = {one: 'session', many: 'sessions'};

/* The desktop rail is resizable. Defaults match the old fixed w-72 / w-96. */
type RailWidths = {filters: number; agent: number};
const RAIL_DEFAULT: RailWidths = {filters: 288, agent: 384};
const RAIL_MIN = 240;
const RAIL_MAX = 640;
const RAIL_STEP = 16;
const RAIL_STORAGE_KEY = 'cityzens.portal.railWidth';
const clampRail = (width: number) => Math.round(Math.min(RAIL_MAX, Math.max(RAIL_MIN, width)));

const LABEL = 'mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45';
const SELECT =
  'w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40 disabled:cursor-not-allowed disabled:bg-navy/[0.03] disabled:text-navy/40';

/** Keeps `?run=` / `?session=` / `?compare=` in step with what is on screen, so links can be shared. */
function setViewInUrl(view: {
  run?: number | null;
  session?: number | null;
  compare?: number[] | null;
  compareSessions?: number[] | null;
  hotspot?: number | null;
}) {
  const url = new URL(window.location.href);
  for (const key of ['run', 'session', 'compare', 'compare_sessions', 'hotspot']) url.searchParams.delete(key);
  const single = view.run ?? view.session;
  if (view.run != null) url.searchParams.set('run', String(view.run));
  if (view.session != null) url.searchParams.set('session', String(view.session));
  if (single != null && view.hotspot != null) url.searchParams.set('hotspot', String(view.hotspot));
  if (view.compare?.length) url.searchParams.set('compare', view.compare.join(','));
  if (view.compareSessions?.length) url.searchParams.set('compare_sessions', view.compareSessions.join(','));
  window.history.replaceState(window.history.state, '', url);
}

function AvgPill({avg, loading, hasData}: {avg: number | null; loading: boolean; hasData: boolean}) {
  if (loading) return <span className="h-5 w-10 shrink-0 animate-pulse rounded-full bg-navy/10" aria-hidden />;
  if (avg == null) {
    return (
      <span className="shrink-0 rounded-full bg-navy/[0.06] px-2 py-0.5 text-[11px] font-medium text-navy/45">
        {hasData ? '–' : 'No data'}
      </span>
    );
  }
  const band = pm25Band(avg);
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums"
      style={{background: band.tint, color: band.text}}
      title={`${band.label} · µg/m³`}
    >
      {avg.toFixed(1)}
    </span>
  );
}

type PickItem = {
  id: number;
  name: string;
  sub: string;
  avg: number | null;
  loading: boolean;
  hasData: boolean;
};

function PickList({
  items,
  selected,
  onToggle,
  empty,
}: {
  items: PickItem[];
  selected: number[];
  onToggle: (id: number) => void;
  empty: string;
}) {
  if (!items.length) return <p className="px-1 py-2 text-xs leading-relaxed text-navy/45">{empty}</p>;
  return (
    <ul className="-mx-1.5 flex flex-col gap-0.5">
      {items.map((item) => {
        const on = selected.includes(item.id);
        const disabled = !on && selected.length >= MAX_SELECTED;
        return (
          <li key={item.id}>
            <label
              className={cn(
                'flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-[13px] transition hover:bg-[#f4f7fb]',
                on && 'bg-[#eef7fc] hover:bg-[#e6f3fa]',
                disabled && 'cursor-not-allowed opacity-45 hover:bg-transparent',
              )}
            >
              <input
                type="checkbox"
                checked={on}
                disabled={disabled}
                onChange={() => onToggle(item.id)}
                className="h-4 w-4 shrink-0 accent-navy"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-navy" title={item.name}>
                  {item.name}
                </span>
                <span className="block truncate text-[12px] text-navy/50">{item.sub}</span>
              </span>
              <AvgPill avg={item.avg} loading={item.loading} hasData={item.hasData} />
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The run / session list as a dropdown, so a long list doesn't push Submit
 * and Compare out of view. Stays open while ticking; closes on an outside
 * click or Escape.
 */
function PickDropdown({
  label,
  noun,
  loading,
  error,
  items,
  selected,
  selectedNames,
  onToggle,
  empty,
}: {
  label: string;
  noun: {one: string; many: string};
  loading: boolean;
  error: string | null;
  items: PickItem[];
  selected: number[];
  /** Names of the ticked items, which needn't be in the current list. */
  selectedNames: Array<string | undefined>;
  onToggle: (id: number) => void;
  empty: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (error) {
    return (
      <div>
        <span className={LABEL}>{label}</span>
        <p role="alert" className="text-xs leading-relaxed text-red-700">
          {error}
        </p>
      </div>
    );
  }

  const summary = loading
    ? `Loading ${noun.many}…`
    : selected.length === 0
      ? `Choose ${noun.many}`
      : selected.length === 1
        ? selectedNames[0] ?? `1 ${noun.one} selected`
        : `${selected.length} ${noun.many} selected`;

  return (
    <div ref={rootRef}>
      <span className={LABEL}>{label}</span>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={loading}
        aria-expanded={open}
        className={cn(SELECT, 'flex items-center gap-2 text-left')}
      >
        <span className={cn('min-w-0 flex-1 truncate', !selected.length && 'text-navy/50')}>{summary}</span>
        <ChevronDown
          size={16}
          aria-hidden
          className={cn('shrink-0 text-navy/45 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <div className="mt-1.5 rounded-xl border border-navy/12 bg-white p-1.5 shadow-sm">
          <span className="mb-1 flex justify-between px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
            <span>Tick up to {MAX_SELECTED}</span>
            <span className="normal-case tracking-normal">avg PM2.5</span>
          </span>
          <div className="max-h-56 overflow-y-auto px-1.5">
            <PickList items={items} selected={selected} onToggle={onToggle} empty={empty} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SelectionBox({
  count,
  noun,
  canOpen,
  openHint,
  onOpen,
  onCompare,
  onClear,
  canClear,
}: {
  count: number;
  noun: {one: string; many: string};
  canOpen: boolean;
  openHint: string | null;
  onOpen: () => void;
  onCompare: () => void;
  onClear: () => void;
  /** Whether there's anything to clear: ticks, or a run / session / comparison on screen. */
  canClear: boolean;
}) {
  const comparing = count >= 2;
  return (
    <div className="space-y-2.5 rounded-2xl bg-[#f4f7fb] p-3">
      <p className="text-[13px] text-navy">
        <b>
          {count === 0
            ? `No ${noun.one} selected`
            : count === 1
              ? `1 ${noun.one} selected`
              : `${count} of ${MAX_SELECTED} selected`}
        </b>
        {count === 1 ? <span className="text-navy/50"> · tick more to compare</span> : null}
      </p>
      <button
        type="button"
        onClick={comparing ? onCompare : onOpen}
        disabled={comparing ? false : !canOpen}
        className="w-full rounded-xl bg-orange px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-orange/90 disabled:cursor-not-allowed disabled:bg-navy/12 disabled:text-navy/40"
      >
        {comparing ? `Compare ${count} ${noun.many}` : 'Submit'}
      </button>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-navy/45">{openHint ?? `Pick 1 to open, or up to ${MAX_SELECTED} to compare`}</span>
        {canClear ? (
          <button type="button" onClick={onClear} className="font-semibold text-navy/60 hover:text-orange">
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function DataPortalShell({
  initialRunId = null,
  initialHotspot = null,
  initialCompareIds = null,
  initialSessionId = null,
  initialCompareSessionIds = null,
  canDownload = false,
  canReport = false,
  canStoryMap = false,
  canUseAgent = false,
  initialScope = null,
}: {
  /** Run to open on load (from `/data?run=<id>`); ignored when it isn't in the catalogue. */
  initialRunId?: number | null;
  /** Hotspot rank to select on that run (from `&hotspot=<rank>`). */
  initialHotspot?: number | null;
  /** Runs to compare on load (from `/data?compare=<id>,<id>`). */
  initialCompareIds?: number[] | null;
  /** Session to open on load (from `/data?session=<id>`). */
  initialSessionId?: number | null;
  /** Sessions to compare on load (from `/data?compare_sessions=<id>,<id>`). */
  initialCompareSessionIds?: number[] | null;
  /**
   * Whether the visitor is signed in (decided server-side by the page). The
   * raw CSV download is only offered — and only runs — when this is true.
   */
  canDownload?: boolean;
  /** Whether the visitor may open the Generate Report page (run leaders and staff). */
  canReport?: boolean;
  /** Whether the visitor sees the Story map button (run leaders and staff). */
  canStoryMap?: boolean;
  /** City to open the Scoping view on (from `/data?scope=<city>`); null opens the runs. */
  initialScope?: string | null;
  /** Whether the visitor may use the data agent (run leaders and staff). */
  canUseAgent?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<CatalogueState>({status: 'loading'});
  const [mode, setMode] = useState<Mode>(initialScope ? 'scoping' : 'runs');
  const scopingOn = mode === 'scoping';
  const scoping = useScoping(scopingOn, initialScope ?? 'lagos');
  const [hubId, setHubId] = useState('');
  const [year, setYear] = useState('');
  // Ticked runs survive hub / year changes, so runs from different hubs can
  // be compared. Nothing loads until Submit opens the single ticked run.
  const [selected, setSelected] = useState<number[]>([]);
  const [activeRun, setActiveRun] = useState<PortalRunOption | null>(null);
  // A single AirCasting session open on the dashboard (instead of a run).
  const [activeSession, setActiveSession] = useState<PortalSession | null>(null);
  const [compareIds, setCompareIds] = useState<number[] | null>(null);
  // Sessions being compared, kept whole: they needn't be in the current list.
  const [compareSessions, setCompareSessions] = useState<PortalSession[] | null>(null);
  // A hotspot to select once the run or session is open (from the compare page
  // or a link), keyed like the dashboard's target ("run:29", "session:1972731").
  const [focusHotspot, setFocusHotspot] = useState<{key: string; rank: number} | null>(null);
  const [sessionCities, setSessionCities] = useState<SessionCityOut[]>([]);
  // Session rows seen in any list, so ticked sessions survive a filter change.
  const knownSessions = useRef(new Map<number, AircastSessionOut>());
  const [overviews, setOverviews] = useState<Record<number, RunOverview>>({});
  // Read inside the fetch effect without making every result restart it.
  const overviewsRef = useRef(overviews);
  overviewsRef.current = overviews;
  const [projects, setProjects] = useState<Record<number, string>>({});
  const [downloading, setDownloading] = useState<DownloadKind | null>(null);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(true);
  const [sessionQuery, setSessionQuery] = useState<SessionQuery>(() => defaultSessionQuery(''));
  const [selectedSessions, setSelectedSessions] = useState<number[]>([]);
  const agentOn = canUseAgent && mode === 'agent';
  // Kept here, not in the panel: the rail renders twice (desktop and mobile).
  const agentChat = useAgentChat(agentOn);
  // The desktop rail's width, dragged by its right edge. Filters and the agent
  // conversation each keep their own width, remembered in this browser.
  const [railWidths, setRailWidths] = useState<RailWidths>(RAIL_DEFAULT);
  const [resizing, setResizing] = useState(false);
  const railKind: keyof RailWidths = agentOn ? 'agent' : 'filters';
  const railWidth = railWidths[railKind];

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(RAIL_STORAGE_KEY) ?? 'null');
      if (stored && typeof stored === 'object') {
        setRailWidths({
          filters: clampRail(Number(stored.filters) || RAIL_DEFAULT.filters),
          agent: clampRail(Number(stored.agent) || RAIL_DEFAULT.agent),
        });
      }
    } catch {
      // No storage (private window, blocked site data): keep the defaults.
    }
  }, []);

  const setRailWidth = useCallback(
    (width: number) => {
      setRailWidths((current) => {
        const next = {...current, [railKind]: clampRail(width)};
        try {
          window.localStorage.setItem(RAIL_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Width just won't be remembered.
        }
        return next;
      });
    },
    [railKind]
  );

  // The portal's Leaflet maps re-measure on window resize only, so tell them
  // once the rail has settled (after the width transition, or the drag ends).
  useEffect(() => {
    if (resizing) return;
    const timer = setTimeout(() => window.dispatchEvent(new Event('resize')), 320);
    return () => clearTimeout(timer);
  }, [railWidth, collapsed, resizing]);

  function startRailResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = railWidth;
    setResizing(true);
    const onMove = (move: PointerEvent) => setRailWidth(startWidth + move.clientX - startX);
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.removeProperty('cursor');
      document.body.style.removeProperty('user-select');
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  useEffect(() => {
    const abort = new AbortController();

    void (async () => {
      try {
        // upcoming=false returns every published run. The catalogue then
        // drops anything dated after today (UTC). A run is archive data
        // from 00:00 UTC on its own date, so that day stays in the filters.
        const runs = await apiFetch<RunOut[]>(`${RUNS.list}?upcoming=false`, {
          signal: abort.signal,
        });
        if (abort.signal.aborted) return;
        const catalogue = buildPortalCatalogue(runs);
        setState({status: 'ready', catalogue});
        // Session links are opened by their own effect below.
        if (initialSessionId != null || initialCompareSessionIds?.length) {
          const firstHub = catalogue.hubs[0]?.id ?? '';
          setHubId(firstHub);
          setYear(firstHub ? firstYearWithRuns(catalogue, firstHub) : '');
          return;
        }

        // Deep link to a comparison: tick the runs and open it.
        const compared = (initialCompareIds ?? [])
          .map((id) => catalogue.runs.find((option) => option.id === id))
          .filter((option): option is PortalRunOption => Boolean(option))
          .slice(0, MAX_SELECTED);
        if (compared.length >= 2) {
          setHubId(compared[0].hubId);
          setYear(compared[0].year);
          setSelected(compared.map((option) => option.id));
          setCompareIds(compared.map((option) => option.id));
          setCollapsed(true);
          setMobileFiltersOpen(false);
          return;
        }

        // Deep link: land on the requested run with its filters pre-set.
        const preselected =
          initialRunId != null
            ? catalogue.runs.find((option) => option.id === initialRunId)
            : undefined;
        if (preselected) {
          setHubId(preselected.hubId);
          setYear(preselected.year);
          setSelected([preselected.id]);
          setActiveRun(preselected);
          setFocusHotspot(initialHotspot != null ? {key: `run:${preselected.id}`, rank: initialHotspot} : null);
          setCollapsed(true);
          setMobileFiltersOpen(false);
          return;
        }

        const firstHub = catalogue.hubs[0]?.id ?? '';
        setHubId(firstHub);
        setYear(firstHub ? firstYearWithRuns(catalogue, firstHub) : '');
      } catch (error) {
        if (abort.signal.aborted) return;
        console.error('[data-portal] failed to load runs', error);
        setState({
          status: 'error',
          message: isApiError(error)
            ? error.message
            : 'Runs could not be loaded.',
        });
      }
    })();

    return () => abort.abort();
    // The ids array is rebuilt on every render; its contents are what matter.
  }, [initialRunId, initialCompareIds?.join(',')]);

  // Project names for the run header ("Lagos Cityzens Hub · C4CA III").
  useEffect(() => {
    const abort = new AbortController();
    apiFetch<Project[]>(PROJECTS.list, {signal: abort.signal})
      .then((list) => {
        if (abort.signal.aborted) return;
        setProjects(Object.fromEntries(list.map((project) => [project.id, project.name])));
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);

  // Cities with public sessions (busiest first). Sessions reach cities that
  // have no organised runs, so this list comes from the sessions themselves.
  useEffect(() => {
    if (!PORTAL_SESSIONS_ENABLED) return;
    const abort = new AbortController();
    fetchSessionCities({signal: abort.signal})
      .then((list) => {
        if (abort.signal.aborted) return;
        setSessionCities(list);
        setSessionQuery((query) => (query.city ? query : {...query, city: list[0]?.key ?? ''}));
      })
      .catch((error) => {
        if (!abort.signal.aborted) console.error('[data-portal] session cities failed', error);
      });
    return () => abort.abort();
  }, []);

  // Deep links: `?session=<id>` opens one session, `?compare_sessions=` compares them.
  useEffect(() => {
    const ids = initialCompareSessionIds?.length
      ? initialCompareSessionIds
      : initialSessionId != null
        ? [initialSessionId]
        : [];
    if (!ids.length) return;
    const abort = new AbortController();
    void Promise.all(ids.map((id) => fetchPortalSession(id, abort.signal).catch(() => null))).then((found) => {
      if (abort.signal.aborted) return;
      const sessions = found.filter((session): session is PortalSession => Boolean(session));
      if (!sessions.length) return;
      if (PORTAL_SESSIONS_ENABLED) setMode('sessions');
      setCollapsed(true);
      setMobileFiltersOpen(false);
      if (initialCompareSessionIds?.length && sessions.length >= 2) {
        setSelectedSessions(sessions.map((session) => session.option.id));
        setCompareSessions(sessions);
        return;
      }
      const [session] = sessions;
      setSelectedSessions([session.option.id]);
      setActiveSession(session);
      setFocusHotspot(
        initialHotspot != null ? {key: `session:${session.option.id}`, rank: initialHotspot} : null,
      );
    });
    return () => abort.abort();
    // The ids array is rebuilt on every render; its contents are what matter.
  }, [initialSessionId, initialCompareSessionIds?.join(',')]);

  const catalogue = state.status === 'ready' ? state.catalogue : null;

  const runOptions = useMemo(
    () => (catalogue ? runsForFilters(catalogue, hubId, year) : []),
    [catalogue, hubId, year],
  );

  // Averages and locations for the runs on screen (and anything ticked).
  useEffect(() => {
    if (!catalogue) return;
    const wanted = new Set<number>(runOptions.map((run) => run.id));
    for (const id of selected) wanted.add(id);
    if (activeRun) wanted.add(activeRun.id);
    const missing = [...wanted].filter((id) => !(id in overviewsRef.current));
    if (!missing.length) return;
    const abort = new AbortController();
    void fetchRunOverviews(
      missing,
      (overview) => setOverviews((current) => ({...current, [overview.runId]: overview})),
      {signal: abort.signal},
    );
    return () => abort.abort();
  }, [catalogue, runOptions, selected, activeRun]);

  // The run header changes the map's height; Leaflet only re-measures on resize.
  useEffect(() => {
    const timer = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    return () => window.clearTimeout(timer);
  }, [activeRun?.id, activeSession?.option.id]);

  // Same key as the dashboard's target, to match a pending hotspot focus.
  const viewKey = activeRun ? `run:${activeRun.id}` : activeSession ? `session:${activeSession.option.id}` : null;

  const compareRuns = (compareIds ?? [])
    .map((id) => catalogue?.runs.find((run) => run.id === id))
    .filter((run): run is PortalRunOption => Boolean(run));

  const hubLabel = (id: string) => catalogue?.hubs.find((hub) => hub.id === id)?.label ?? '';

  function goBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
      return;
    }
    router.push('/');
  }

  function handleHubChange(nextHub: string) {
    setHubId(nextHub);
    if (catalogue) setYear(firstYearWithRuns(catalogue, nextHub));
  }

  const toggleRun = useCallback((id: number) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < MAX_SELECTED
          ? [...current, id]
          : current,
    );
  }, []);

  const toggleSession = useCallback((id: number) => {
    setSelectedSessions((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < MAX_SELECTED
          ? [...current, id]
          : current,
    );
  }, []);

  /** Whatever was open (run, session or comparison) gives way to the next view. */
  function clearViews() {
    setActiveRun(null);
    setActiveSession(null);
    setCompareIds(null);
    setCompareSessions(null);
    setDownloadMessage(null);
  }

  function showView() {
    setCollapsed(true);
    setMobileFiltersOpen(false);
  }

  function openRun(option: PortalRunOption, hotspotRank?: number) {
    clearViews();
    setActiveRun(option);
    setFocusHotspot(hotspotRank != null ? {key: `run:${option.id}`, rank: hotspotRank} : null);
    showView();
    setViewInUrl({run: option.id, hotspot: hotspotRank ?? null});
  }

  function openSession(session: PortalSession, hotspotRank?: number) {
    clearViews();
    setActiveSession(session);
    setFocusHotspot(hotspotRank != null ? {key: `session:${session.option.id}`, rank: hotspotRank} : null);
    showView();
    setViewInUrl({session: session.option.id, hotspot: hotspotRank ?? null});
  }

  function openCompare() {
    if (selected.length < 2 || selected.length > MAX_SELECTED) return;
    const ids = [...selected];
    clearViews();
    setCompareIds(ids);
    showView();
    setViewInUrl({compare: ids});
  }

  function openCompareSessions() {
    const picked = selectedSessions
      .map((id) => knownSessions.current.get(id))
      .filter((session): session is AircastSessionOut => Boolean(session))
      .map((session) => toPortalSession(session, session.run_id));
    if (picked.length < 2) return;
    clearViews();
    setCompareSessions(picked);
    showView();
    setViewInUrl({compareSessions: picked.map((session) => session.option.id)});
  }

  function closeCompare() {
    clearViews();
    setCollapsed(false);
    setMobileFiltersOpen(true);
    setViewInUrl({});
  }

  function removeFromCompare(id: number) {
    if (compareSessions) {
      if (compareSessions.length <= 2) return;
      const remaining = compareSessions.filter((session) => session.option.id !== id);
      setCompareSessions(remaining);
      setSelectedSessions((current) => current.filter((value) => value !== id));
      setViewInUrl({compareSessions: remaining.map((session) => session.option.id)});
      return;
    }
    if (!compareIds || compareIds.length <= 2) return;
    const ids = compareIds.filter((value) => value !== id);
    setCompareIds(ids);
    setSelected((current) => current.filter((value) => value !== id));
    setViewInUrl({compare: ids});
  }

  function submitRun() {
    if (selected.length !== 1 || !catalogue) return;
    const option = catalogue.runs.find((run) => run.id === selected[0]);
    if (option) openRun(option);
  }

  function closeRun() {
    clearViews();
    setCollapsed(false);
    setMobileFiltersOpen(true);
    setViewInUrl({});
  }

  /** Clear: untick everything and go back to the summary map, keeping the hub / year / city filters. */
  function clearAll() {
    setSelected([]);
    setSelectedSessions([]);
    setFocusHotspot(null);
    closeRun();
  }

  /**
   * Opens one of the agent's result cards in the usual views. Returns false
   * when the portal can't show it (e.g. a run that isn't in the archive).
   * The conversation stays open beside the result on desktop.
   */
  async function openAgentCard(card: AgentCard): Promise<boolean> {
    if (card.kind === 'run' || card.kind === 'compare_runs') {
      const options = card.ids
        .map((id) => catalogue?.runs.find((run) => run.id === id))
        .filter((option): option is PortalRunOption => Boolean(option));
      if (card.kind === 'run') {
        if (!options[0]) return false;
        openRun(options[0]);
      } else {
        const ids = options.map((option) => option.id).slice(0, MAX_SELECTED);
        if (ids.length < 2) return false;
        clearViews();
        setSelected(ids);
        setCompareIds(ids);
        showView();
        setViewInUrl({compare: ids});
      }
    } else {
      const found = await Promise.all(card.ids.map((id) => fetchPortalSession(id).catch(() => null)));
      const portalSessions = found.filter((session): session is PortalSession => Boolean(session));
      if (card.kind === 'session') {
        if (!portalSessions[0]) return false;
        openSession(portalSessions[0]);
      } else {
        const picked = portalSessions.slice(0, MAX_SELECTED);
        if (picked.length < 2) return false;
        clearViews();
        setSelectedSessions(picked.map((session) => session.option.id));
        setCompareSessions(picked);
        showView();
        setViewInUrl({compareSessions: picked.map((session) => session.option.id)});
      }
    }
    setCollapsed(false);
    return true;
  }

  const viewOpen = Boolean(activeRun || activeSession || compareIds || compareSessions);

  const downloadSessionData = useCallback(async () => {
    if (!canDownload || !activeSession || downloading) return;
    setDownloading('readings');
    setDownloadMessage(null);
    const id = activeSession.option.id;
    try {
      const readings = await fetchAllSessionReadings(id);
      downloadTextFile(`session-${id}-airbeam-readings.csv`, readingsToCsv(readings));
    } catch (error) {
      console.error('[data-portal] session download failed', id, error);
      setDownloadMessage(isApiError(error) ? error.message : 'The data could not be downloaded.');
    } finally {
      setDownloading(null);
    }
  }, [canDownload, activeSession, downloading]);

  const downloadRunData = useCallback(
    async (kind: DownloadKind) => {
      // Guarded twice on purpose: the menu is only rendered when signed in,
      // and the handler refuses as well so nothing else can trigger it.
      if (!canDownload || !activeRun || downloading) return;
      setDownloading(kind);
      setDownloadMessage(null);
      const prefix = `run-${activeRun.id}`;
      try {
        if (kind === 'readings' || kind === 'all') {
          const readings = await fetchAllRunReadings(activeRun.id);
          downloadTextFile(`${prefix}-airbeam-readings.csv`, readingsToCsv(readings));
        }
        if (kind === 'observations' || kind === 'all') {
          const observations = await fetchAllRunObservations(activeRun.id);
          downloadTextFile(`${prefix}-observations.csv`, observationsToCsv(observations));
        }
        if (kind === 'heat' || kind === 'all') {
          const heat = await fetchRunHeat(activeRun.id);
          if (heat.summary.has_data && heat.points.length) {
            downloadTextFile(`${prefix}-heat.csv`, heatToCsv(heat));
          } else if (kind === 'heat') {
            setDownloadMessage('Heat was not measured on this run, so there is no heat file.');
          }
        }
      } catch (error) {
        console.error('[data-portal] download failed', activeRun.id, error);
        setDownloadMessage(isApiError(error) ? error.message : 'The data could not be downloaded.');
      } finally {
        setDownloading(null);
      }
    },
    [canDownload, activeRun, downloading],
  );

  // ---- Runs mode: list, overview items, stats ----
  const runPickItems: PickItem[] = runOptions.map((run) => {
    const overview = overviews[run.id];
    return {
      id: run.id,
      name: run.name,
      sub: run.dateLabel,
      avg: overview?.avgPm25 ?? null,
      loading: !overview,
      hasData: overview?.hasData ?? false,
    };
  });
  // Runs with data first so the list leads with something to open.
  const runPickSorted = [...runPickItems].sort((a, b) => {
    if (a.loading !== b.loading) return a.loading ? 1 : -1;
    if (a.avg == null && b.avg != null) return 1;
    if (a.avg != null && b.avg == null) return -1;
    return 0;
  });

  const runItems: OverviewItem[] = runOptions.map((run) => {
    const overview = overviews[run.id];
    return {
      id: run.id,
      name: run.name,
      date: run.date,
      dateLabel: run.dateLabel,
      avg: overview?.avgPm25 ?? null,
      lat: overview?.lat ?? null,
      lon: overview?.lon ?? null,
      hasData: overview?.hasData ?? false,
      loading: !overview,
    };
  });
  const withData = runItems.filter((item) => item.avg != null);
  const runStats = [
    {value: String(runOptions.length), label: runOptions.length === 1 ? 'run' : 'runs'},
    {value: runItems.some((item) => item.loading) ? '…' : String(withData.length), label: 'with sensor data'},
    {
      value: runOptions.reduce((sum, run) => sum + (run.participants ?? 0), 0).toLocaleString('en-GB'),
      label: 'Cityzens',
    },
    {
      value: withData.length
        ? (withData.reduce((sum, item) => sum + (item.avg ?? 0), 0) / withData.length).toFixed(1)
        : '–',
      label: 'avg PM2.5 µg/m³',
    },
  ];
  const yearLabel = year === 'undated' ? 'undated' : year;

  // ---- Sessions mode ----
  const sessionsOn = PORTAL_SESSIONS_ENABLED && mode === 'sessions';
  const sessionList = useSessionList(sessionQuery, sessionsOn);
  const sessions = sessionList.status === 'ready' ? sessionList.sessions : [];
  const sessionItems = sessions.map(sessionToItem);
  const sessionPickItems: PickItem[] = sessions.map((session) => {
    const item = sessionToItem(session);
    return {
      id: session.id,
      name: item.name,
      sub: `${item.dateLabel}${session.start_time_local ? ` · ${session.start_time_local.slice(11, 16)}` : ''} · ${sessionSensor(session)}`,
      avg: item.avg,
      loading: false,
      hasData: item.hasData,
    };
  });
  const sessionWithData = sessionItems.filter((item) => item.avg != null);
  const sessionStats = [
    {value: sessionList.status === 'ready' ? sessionList.total.toLocaleString('en-GB') : '…', label: 'sessions'},
    {
      value: sessions.reduce((sum, s) => sum + (s.measurements_count ?? 0), 0).toLocaleString('en-GB'),
      label: 'readings',
    },
    {
      value: sessionWithData.length
        ? (sessionWithData.reduce((sum, item) => sum + (item.avg ?? 0), 0) / sessionWithData.length).toFixed(1)
        : '–',
      label: 'avg PM2.5 µg/m³',
    },
  ];
  useEffect(() => {
    if (sessionList.status !== 'ready') return;
    for (const session of sessionList.sessions) knownSessions.current.set(session.id, session);
  }, [sessionList]);
  const singleSession =
    selectedSessions.length === 1
      ? sessions.find((s) => s.id === selectedSessions[0]) ?? knownSessions.current.get(selectedSessions[0])
      : undefined;
  // A session recorded on an organised run opens that run: all its sensors,
  // observations and heat. A personal recording opens on its own.
  const sessionRunOption =
    singleSession?.run_id != null ? catalogue?.runs.find((run) => run.id === singleSession.run_id) : undefined;
  const cityOptions = sessionCities.map((city) => ({id: city.key, label: `${city.label} · ${city.sessions}`}));
  const sessionCityName = sessionCities.find((city) => city.key === sessionQuery.city)?.label ?? 'All';

  function openSelectedSession() {
    if (sessionRunOption) openRun(sessionRunOption);
    else if (singleSession) openSession(toPortalSession(singleSession, singleSession.run_id));
  }

  function switchMode(next: Mode) {
    setMode(next);
    // Start the sessions list on the hub picked for runs, when it has sessions.
    if (next === 'sessions' && sessionCities.some((city) => city.key === hubId)) {
      setSessionQuery((query) => ({...query, city: hubId}));
    }
  }

  // The two ways to filter share the toggle; the agent (asking instead of
  // filtering) gets its own row, so neither is squeezed.
  const filterModes: Array<{id: Mode; label: string}> = [
    // Precision Advocacy order: scope with open sensors, then activate.
    {id: 'scoping', label: 'Scoping'},
    {id: 'runs', label: 'Organised runs'},
    ...(PORTAL_SESSIONS_ENABLED ? [{id: 'sessions' as const, label: 'All sensor data'}] : []),
  ];

  const filterFields = (
    <div className="space-y-4">
      {filterModes.length > 1 || canUseAgent ? (
        <div className="space-y-2">
          <div className="flex gap-1 rounded-xl bg-[#eef2f7] p-1" role="group" aria-label="What to explore" data-tour="portal-mode">
            {filterModes.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={mode === option.id}
                onClick={() => switchMode(option.id)}
                className={cn(
                  'min-h-9 flex-1 rounded-lg px-1 py-1 text-[12.5px] font-semibold leading-tight text-navy/55 transition',
                  mode === option.id && 'bg-white text-navy shadow-sm',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          {canUseAgent ? (
            <button
              type="button"
              data-tour="portal-agent"
              aria-pressed={agentOn}
              onClick={() => switchMode('agent')}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition',
                agentOn
                  ? 'border-orange/40 bg-orange-50'
                  : 'border-navy/12 hover:border-orange/30 hover:bg-orange-50',
              )}
            >
              <Sparkles size={16} className="shrink-0 text-orange" aria-hidden />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-navy">Ask CityzensAI</span>
                <span className="block text-[11px] text-navy/50">Not sure what you&apos;re looking for?</span>
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {agentOn ? (
        <PortalAgent chat={agentChat} onOpen={openAgentCard} />
      ) : scopingOn ? (
        <ScopingFilters state={scoping} />
      ) : mode === 'runs' || !PORTAL_SESSIONS_ENABLED ? (
        <>
          <div className="grid grid-cols-[1.4fr_1fr] gap-2.5" data-tour="portal-filters">
            <label className="block">
              <span className={LABEL}>Hub</span>
              <select
                value={hubId}
                onChange={(event) => handleHubChange(event.target.value)}
                disabled={!catalogue}
                className={SELECT}
              >
                {catalogue?.hubs.length ? (
                  catalogue.hubs.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.label}
                    </option>
                  ))
                ) : (
                  <option value="">—</option>
                )}
              </select>
            </label>
            <label className="block">
              <span className={LABEL}>Year</span>
              <select
                value={year}
                onChange={(event) => setYear(event.target.value)}
                disabled={!catalogue}
                className={SELECT}
              >
                {catalogue?.years.length ? (
                  catalogue.years.map((option) => (
                    <option key={option} value={option}>
                      {option === 'undated' ? 'No date' : option}
                    </option>
                  ))
                ) : (
                  <option value="">—</option>
                )}
              </select>
            </label>
          </div>

          <div className="space-y-4" data-tour="portal-runs">
            <PickDropdown
              label={`Runs · ${runOptions.length}`}
              noun={RUN_NOUN}
              loading={state.status === 'loading'}
              error={state.status === 'error' ? state.message : null}
              items={runPickSorted}
              selected={selected}
              selectedNames={selected.map((id) => catalogue?.runs.find((run) => run.id === id)?.name)}
              onToggle={toggleRun}
              empty="No runs recorded for this hub and year."
            />

            <SelectionBox
              count={selected.length}
              noun={RUN_NOUN}
              canOpen={selected.length === 1 && selected[0] !== activeRun?.id}
              openHint={selected.length === 1 && selected[0] === activeRun?.id ? 'This run is open' : null}
              onOpen={submitRun}
              onCompare={openCompare}
              onClear={clearAll}
              canClear={selected.length > 0 || selectedSessions.length > 0 || viewOpen}
            />
          </div>
        </>
      ) : (
        <>
          <SessionFilters
            cities={cityOptions}
            query={sessionQuery}
            onChange={(next) => {
              setSessionQuery(next);
            }}
          />
          <PickDropdown
            label={`Sessions${sessionList.status === 'ready' ? ` · ${sessionList.total.toLocaleString('en-GB')}` : ''}`}
            noun={SESSION_NOUN}
            loading={sessionList.status === 'loading'}
            error={sessionList.status === 'error' ? sessionList.message : null}
            items={sessionPickItems}
            selected={selectedSessions}
            selectedNames={selectedSessions.map((id) => {
              const session = knownSessions.current.get(id);
              return session ? sessionToItem(session).name : undefined;
            })}
            onToggle={toggleSession}
            empty="No sessions for this city and period."
          />
          <SelectionBox
            count={selectedSessions.length}
            noun={SESSION_NOUN}
            canOpen={Boolean(singleSession) && singleSession?.id !== activeSession?.option.id}
            openHint={
              selectedSessions.length === 1 && singleSession?.id === activeSession?.option.id
                ? 'This session is open'
                : sessionRunOption
                  ? 'Opens the run this session belongs to'
                  : null
            }
            onOpen={openSelectedSession}
            onCompare={openCompareSessions}
            onClear={clearAll}
            canClear={selected.length > 0 || selectedSessions.length > 0 || viewOpen}
          />
        </>
      )}

      {activeRun || activeSession ? (
        <button
          type="button"
          onClick={closeRun}
          className="w-full rounded-xl border border-navy/12 px-3 py-2.5 text-sm font-medium text-navy/70 transition hover:border-orange/30 hover:bg-orange-50 hover:text-navy"
        >
          Close {activeRun ? 'run' : 'session'} · back to the map
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="flex h-dvh bg-[#e8edf4]">
      {/* Desktop filter rail */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r border-navy/10 bg-white py-5 md:flex',
          // No easing while dragging, or the edge lags behind the pointer.
          !resizing && 'transition-[width] duration-300 ease-out'
        )}
        style={{width: collapsed ? 76 : railWidth}}
      >
        {collapsed ? null : (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize panel"
            aria-valuenow={railWidth}
            aria-valuemin={RAIL_MIN}
            aria-valuemax={RAIL_MAX}
            tabIndex={0}
            title="Drag to resize · double-click to reset"
            onPointerDown={startRailResize}
            onDoubleClick={() => setRailWidth(RAIL_DEFAULT[railKind])}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                setRailWidth(railWidth + (event.key === 'ArrowRight' ? RAIL_STEP : -RAIL_STEP));
              }
            }}
            className={cn(
              'absolute inset-y-0 right-0 z-10 w-1.5 cursor-col-resize touch-none outline-none transition-colors hover:bg-orange/30 focus-visible:bg-orange/40',
              resizing && 'bg-orange/40'
            )}
          />
        )}
        <div
          className={cn(
            'mb-6 flex h-10 shrink-0 items-center',
            collapsed ? 'justify-center px-2' : 'justify-between gap-3 px-5'
          )}
        >
          <Link
            href="/"
            className={cn('min-w-0', collapsed && 'sr-only')}
            tabIndex={collapsed ? -1 : undefined}
          >
            <Image
              src="/logos/cityzens_logo.png"
              alt="Cityzens"
              width={988}
              height={414}
              className="h-auto w-28"
              priority
            />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-navy/10 text-navy/55 transition hover:border-orange/30 hover:bg-orange-50 hover:text-orange"
            aria-label={collapsed ? 'Expand filters' : 'Collapse filters'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand filters' : 'Collapse filters'}
          >
            {collapsed ? (
              <PanelLeftOpen size={17} aria-hidden />
            ) : (
              <PanelLeftClose size={17} aria-hidden />
            )}
          </button>
        </div>

        {collapsed ? (
          <div className="flex flex-1 flex-col items-center gap-3 px-2">
            <button
              type="button"
              onClick={goBack}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-navy/10 text-navy/55 transition hover:border-orange/30 hover:bg-orange-50 hover:text-orange"
              aria-label="Back"
              title="Back"
            >
              <ArrowLeft size={17} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange text-white transition hover:bg-orange/90"
              aria-label="Expand filters"
              title="Filters"
            >
              <Database size={18} aria-hidden />
            </button>
            {activeRun || activeSession ? (
              <button
                type="button"
                onClick={closeRun}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-orange/25 bg-orange-50 text-orange transition hover:bg-orange/10"
                title={`${(activeRun ?? activeSession?.option)?.name} · back to the map`}
                aria-label={`Close ${activeRun ? 'run' : 'session'} and go back to the map`}
              >
                <MapPin size={16} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col px-5">
            <button
              type="button"
              onClick={goBack}
              className="mb-4 inline-flex items-center gap-1.5 self-start text-sm font-medium text-navy/60 transition hover:text-orange"
            >
              <ArrowLeft size={15} aria-hidden />
              Back
            </button>
            <div className="mb-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/40">
                Data portal
              </p>
              <h1 className="mt-1 text-lg font-semibold tracking-tight text-navy">
                {agentOn ? 'Ask about the data' : scopingOn ? 'Scope a city' : 'Filter data'}
              </h1>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
              {filterFields}
            </div>
          </div>
        )}
      </aside>

      {/* Main canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile filter bar */}
        <div className="flex items-center justify-between gap-3 border-b border-navy/10 bg-white px-4 py-3 md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-navy/60"
              aria-label="Back"
            >
              <ArrowLeft size={15} aria-hidden />
              Back
            </button>
            <Link href="/" className="min-w-0">
              <Image
                src="/logos/cityzens_logo.png"
                alt="Cityzens"
                width={988}
                height={414}
                className="h-auto w-24"
                priority
              />
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((value) => !value)}
            className="flex h-9 items-center gap-2 rounded-xl border border-navy/10 px-3 text-sm text-navy/70"
            aria-expanded={mobileFiltersOpen}
          >
            {mobileFiltersOpen ? (
              <PanelLeftClose size={16} aria-hidden />
            ) : (
              <PanelLeftOpen size={16} aria-hidden />
            )}
            Filters
          </button>
        </div>

        {mobileFiltersOpen ? (
          <div className="max-h-[60dvh] overflow-y-auto border-b border-navy/10 bg-white px-4 py-4 md:hidden">
            {filterFields}
          </div>
        ) : null}

        {scopingOn ? null : activeRun ? (
          <RunHeader
            run={activeRun}
            hubLabel={activeRun.hubName ?? hubLabel(activeRun.hubId)}
            projectName={activeRun.projectId != null ? projects[activeRun.projectId] ?? null : null}
            overview={overviews[activeRun.id] ?? null}
            canReport={canReport}
            canStoryMap={canStoryMap}
            canDownload={canDownload}
            downloading={downloading}
            downloadMessage={downloadMessage}
            onDownload={(kind) => void downloadRunData(kind)}
          />
        ) : activeSession ? (
          <RunHeader
            kind="session"
            run={activeSession.option}
            hubLabel={[
              activeSession.option.city ?? 'Unknown city',
              activeSession.runId != null ? 'Run session' : 'Personal recording',
              activeSession.sensor,
            ].join(' · ')}
            projectName={null}
            overview={activeSession.overview}
            canReport={false}
            canDownload={canDownload}
            downloading={downloading}
            downloadMessage={downloadMessage}
            onDownload={() => void downloadSessionData()}
          />
        ) : null}

        <main className="relative min-h-0 flex-1 overflow-hidden">
          <DataPortal
            target={
              activeRun
                ? {kind: 'run', id: activeRun.id}
                : activeSession
                  ? {kind: 'session', id: activeSession.option.id}
                  : null
            }
            canDownload={canDownload}
            focusHotspot={focusHotspot && focusHotspot.key === viewKey ? focusHotspot.rank : null}
          />
          {scopingOn ? (
            <div className="absolute inset-0 z-[1200]">
              <ScopingView state={scoping} />
            </div>
          ) : compareRuns.length >= 2 || (compareSessions?.length ?? 0) >= 2 ? (
            <div className="absolute inset-0 z-[1200]">
              <CompareView
                kind={compareSessions ? 'session' : 'run'}
                runs={compareSessions ? compareSessions.map((session) => session.option) : compareRuns}
                canReport={canReport}
                canDownload={canDownload}
                onRemove={removeFromCompare}
                onAdd={() => {
                  clearViews();
                  setCollapsed(false);
                  setMobileFiltersOpen(true);
                  setViewInUrl({});
                }}
                onOpenRun={(option, rank) => {
                  const session = compareSessions?.find((item) => item.option.id === option.id);
                  if (session) openSession(session, rank);
                  else openRun(option, rank);
                }}
                onClose={closeCompare}
              />
            </div>
          ) : !activeRun && !activeSession ? (
            <div className="absolute inset-0 z-[1200]">
              {sessionsOn ? (
                <PortalOverview
                  heading={`${sessionCityName} · sessions`}
                  stats={sessionStats}
                  items={sessionItems}
                  selected={selectedSessions}
                  maxSelected={MAX_SELECTED}
                  onToggle={toggleSession}
                  stripLabel="Sessions by date"
                  year={
                    sessionQuery.from.slice(0, 4) === sessionQuery.to.slice(0, 4)
                      ? sessionQuery.from.slice(0, 4)
                      : null
                  }
                  noun={SESSION_NOUN}
                  emptyText={
                    sessionList.status === 'loading'
                      ? 'Loading sessions…'
                      : sessionList.status === 'error'
                        ? sessionList.message
                        : 'No sessions for this city and period.'
                  }
                />
              ) : (
                <PortalOverview
                  heading={`${hubLabel(hubId) || 'Runs'}${yearLabel ? ` · ${yearLabel} runs` : ''}`}
                  stats={runStats}
                  items={runItems}
                  selected={selected}
                  maxSelected={MAX_SELECTED}
                  onToggle={toggleRun}
                  stripLabel={`${yearLabel || 'Runs'} by date`}
                  year={/^\d{4}$/.test(year) ? year : null}
                  noun={RUN_NOUN}
                  emptyText={
                    state.status === 'loading'
                      ? 'Loading runs…'
                      : state.status === 'error'
                        ? state.message
                        : 'No runs recorded for this hub and year.'
                  }
                />
              )}
            </div>
          ) : null}
        </main>
      </div>
      <TourLauncher tourId="data-portal" />
    </div>
  );
}
