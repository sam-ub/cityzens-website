'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  Database,
  Download,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
} from 'lucide-react';
import {Link, useRouter} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {apiFetch, RUNS, isApiError} from '@/lib/api';
import type {RunOut} from '@/lib/api';
import {
  downloadTextFile,
  fetchAllRunObservations,
  fetchAllRunReadings,
  fetchRunHeat,
  heatToCsv,
  observationsToCsv,
  readingsToCsv,
} from '@/lib/runs/run-data';
import {
  buildPortalCatalogue,
  firstYearWithRuns,
  runsForFilters,
  type PortalCatalogue,
  type PortalRunOption,
} from '@/data/portal-runs';
import {DataPortal} from './DataPortal';

type CatalogueState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'ready'; catalogue: PortalCatalogue};

type DownloadState =
  | {status: 'idle'}
  | {status: 'busy'}
  | {status: 'error'; message: string};

export function DataPortalShell({
  initialRunId = null,
  canDownload = false,
}: {
  /** Run to open on load (from `/data?run=<id>`); ignored when it isn't in the catalogue. */
  initialRunId?: number | null;
  /**
   * Whether the visitor is signed in (decided server-side by the page). The
   * raw CSV download is only offered — and only runs — when this is true.
   */
  canDownload?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<CatalogueState>({status: 'loading'});
  const [download, setDownload] = useState<DownloadState>({status: 'idle'});
  // Draft filter values. Nothing loads until Submit copies the chosen run
  // into `activeRun` — changing a dropdown must not throw away the summary
  // the user is currently reading.
  const [hubId, setHubId] = useState('');
  const [year, setYear] = useState('');
  const [runId, setRunId] = useState('');
  const [activeRun, setActiveRun] = useState<PortalRunOption | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(true);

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

        // Deep link: land on the requested run with its filters pre-set.
        const preselected =
          initialRunId != null
            ? catalogue.runs.find((option) => option.id === initialRunId)
            : undefined;
        if (preselected) {
          setHubId(preselected.hubId);
          setYear(preselected.year);
          setRunId(String(preselected.id));
          setActiveRun(preselected);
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
  }, [initialRunId]);

  const catalogue = state.status === 'ready' ? state.catalogue : null;

  const runOptions = useMemo(
    () => (catalogue ? runsForFilters(catalogue, hubId, year) : []),
    [catalogue, hubId, year],
  );

  function goBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
      return;
    }
    router.push('/');
  }

  function handleHubChange(nextHub: string) {
    setHubId(nextHub);
    setRunId('');
    if (catalogue) setYear(firstYearWithRuns(catalogue, nextHub));
  }

  function handleYearChange(nextYear: string) {
    setYear(nextYear);
    setRunId('');
  }

  const submit = useCallback(() => {
    const run = runOptions.find((option) => String(option.id) === runId);
    if (!run) return;
    setActiveRun(run);
    setDownload({status: 'idle'});
    setCollapsed(true);
    setMobileFiltersOpen(false);
  }, [runOptions, runId]);

  function clearSelection() {
    setActiveRun(null);
    setRunId('');
    setDownload({status: 'idle'});
    setCollapsed(false);
    setMobileFiltersOpen(true);
  }

  const downloadRunData = useCallback(async () => {
    // Guarded twice on purpose: the button is only rendered when signed in,
    // and the handler refuses as well so nothing else can trigger it.
    if (!canDownload || !activeRun || download.status === 'busy') return;
    setDownload({status: 'busy'});
    try {
      const [readings, observations, heat] = await Promise.all([
        fetchAllRunReadings(activeRun.id),
        fetchAllRunObservations(activeRun.id),
        fetchRunHeat(activeRun.id),
      ]);
      const prefix = `run-${activeRun.id}`;
      downloadTextFile(`${prefix}-airbeam-readings.csv`, readingsToCsv(readings));
      downloadTextFile(`${prefix}-observations.csv`, observationsToCsv(observations));
      if (heat.summary.has_data && heat.points.length) {
        downloadTextFile(`${prefix}-heat.csv`, heatToCsv(heat));
      }
      setDownload({status: 'idle'});
    } catch (error) {
      console.error('[data-portal] download failed', activeRun.id, error);
      setDownload({
        status: 'error',
        message: isApiError(error) ? error.message : 'The data could not be downloaded.',
      });
    }
  }, [canDownload, activeRun, download.status]);

  const canSubmit = Boolean(runId) && String(activeRun?.id ?? '') !== runId;
  const showDownload = canDownload && activeRun !== null;

  const filterFields = (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          Hub
        </span>
        <select
          value={hubId}
          onChange={(event) => handleHubChange(event.target.value)}
          disabled={!catalogue}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40 disabled:cursor-not-allowed disabled:bg-navy/[0.03] disabled:text-navy/40"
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
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          Year
        </span>
        <select
          value={year}
          onChange={(event) => handleYearChange(event.target.value)}
          disabled={!catalogue}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40 disabled:cursor-not-allowed disabled:bg-navy/[0.03] disabled:text-navy/40"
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

      <label className="block">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          Run
        </span>
        <select
          value={runId}
          onChange={(event) => setRunId(event.target.value)}
          disabled={!runOptions.length}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40 disabled:cursor-not-allowed disabled:bg-navy/[0.03] disabled:text-navy/40"
        >
          <option value="" disabled>
            {runOptions.length ? 'Select a run…' : 'No runs for this filter'}
          </option>
          {runOptions.map((run) => (
            <option key={run.id} value={run.id}>
              {run.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="submit"
        disabled={!canSubmit}
        className="w-full rounded-xl bg-orange px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-orange/90 disabled:cursor-not-allowed disabled:bg-navy/12 disabled:text-navy/40"
      >
        Submit
      </button>

      {state.status === 'loading' ? (
        <p className="text-xs leading-relaxed text-navy/45">Loading runs…</p>
      ) : state.status === 'error' ? (
        <p role="alert" className="text-xs leading-relaxed text-red-700">
          {state.message}
        </p>
      ) : runOptions.length === 0 ? (
        <p className="text-xs leading-relaxed text-navy/45">
          No runs recorded for this hub and year.
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-navy/45">
          Choose a run, then submit to load its air quality and observation
          summary.
        </p>
      )}

      {showDownload ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void downloadRunData()}
            disabled={download.status === 'busy'}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm font-semibold text-navy transition hover:border-orange/30 hover:bg-orange-50 disabled:cursor-wait disabled:text-navy/50"
          >
            {download.status === 'busy' ? (
              <Loader2 size={15} className="animate-spin" aria-hidden />
            ) : (
              <Download size={15} aria-hidden />
            )}
            {download.status === 'busy' ? 'Preparing CSVs…' : 'Download data'}
          </button>
          {download.status === 'error' ? (
            <p role="alert" className="text-xs leading-relaxed text-red-700">
              {download.message}
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-navy/45">
              Two CSV files: every AirBeam reading, and every observation.
            </p>
          )}
        </div>
      ) : null}

      {activeRun ? (
        <button
          type="button"
          onClick={clearSelection}
          className="w-full rounded-xl border border-navy/12 px-3 py-2.5 text-sm font-medium text-navy/70 transition hover:border-orange/30 hover:bg-orange-50 hover:text-navy"
        >
          Clear selection
        </button>
      ) : null}
    </form>
  );

  return (
    <div className="flex h-dvh bg-[#e8edf4]">
      {/* Desktop filter rail */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r border-navy/10 bg-white py-5 transition-[width] duration-300 ease-out md:flex',
          collapsed ? 'w-[76px]' : 'w-64'
        )}
      >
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
            {activeRun ? (
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-orange/25 bg-orange-50 text-orange"
                title={activeRun.label}
                aria-label={activeRun.label}
              >
                <MapPin size={16} aria-hidden />
              </div>
            ) : null}
            {showDownload ? (
              <button
                type="button"
                onClick={() => void downloadRunData()}
                disabled={download.status === 'busy'}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-navy/10 text-navy/55 transition hover:border-orange/30 hover:bg-orange-50 hover:text-orange disabled:cursor-wait"
                aria-label={download.status === 'busy' ? 'Preparing CSVs' : 'Download data'}
                title={download.status === 'busy' ? 'Preparing CSVs…' : 'Download data'}
              >
                {download.status === 'busy' ? (
                  <Loader2 size={17} className="animate-spin" aria-hidden />
                ) : (
                  <Download size={17} aria-hidden />
                )}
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
                Filter runs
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
          <div className="border-b border-navy/10 bg-white px-4 py-4 md:hidden">
            {filterFields}
          </div>
        ) : null}

        <main className="relative min-h-0 flex-1 overflow-hidden">
          <DataPortal runId={activeRun?.id ?? null} />
        </main>
      </div>
    </div>
  );
}
