'use client';

import {useMemo, useState} from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
} from 'lucide-react';
import {Link, useRouter} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {
  DEFAULT_PORTAL_HUB,
  DEFAULT_PORTAL_YEAR,
  PORTAL_HUBS,
  PORTAL_YEARS,
  getPortalRun,
  runsForFilters,
  type PortalRunOption,
} from '@/data/portal-runs';
import {DataPortal} from './DataPortal';

export function DataPortalShell() {
  const router = useRouter();
  const [hubId, setHubId] = useState(DEFAULT_PORTAL_HUB);
  const [year, setYear] = useState<string>(DEFAULT_PORTAL_YEAR);
  const [runId, setRunId] = useState('');
  const [activeRun, setActiveRun] = useState<PortalRunOption | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(true);

  const runOptions = useMemo(() => runsForFilters(hubId, year), [hubId, year]);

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
    setActiveRun(null);
    setCollapsed(false);
  }

  function handleYearChange(nextYear: string) {
    setYear(nextYear);
    setRunId('');
    setActiveRun(null);
    setCollapsed(false);
  }

  function handleRunSelect(nextRunId: string) {
    setRunId(nextRunId);
    const run = getPortalRun(nextRunId);
    if (!run) return;
    setActiveRun(run);
    setCollapsed(true);
    setMobileFiltersOpen(false);
  }

  function clearSelection() {
    setActiveRun(null);
    setRunId('');
    setCollapsed(false);
    setMobileFiltersOpen(true);
  }

  const filterFields = (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          Hub
        </span>
        <select
          value={hubId}
          onChange={(event) => handleHubChange(event.target.value)}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40"
        >
          {PORTAL_HUBS.map((hub) => (
            <option key={hub.id} value={hub.id}>
              {hub.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          Year
        </span>
        <select
          value={year}
          onChange={(event) => handleYearChange(event.target.value)}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40"
        >
          {PORTAL_YEARS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          Run
        </span>
        <select
          value={runId}
          onChange={(event) => handleRunSelect(event.target.value)}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40"
        >
          <option value="" disabled>
            Select a run…
          </option>
          {runOptions.length === 0 ? (
            <option value="" disabled>
              No runs for this filter
            </option>
          ) : (
            runOptions.map((run) => (
              <option key={run.id} value={run.id}>
                {run.label}
              </option>
            ))
          )}
        </select>
      </label>

      {runOptions.length === 0 ? (
        <p className="text-xs leading-relaxed text-navy/45">
          No packaged runs for this hub and year yet. Try Pretoria · 2026.
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-navy/45">
          Demo catalogue — every selection currently opens the Pretoria summary
          dataset.
        </p>
      )}

      {activeRun ? (
        <button
          type="button"
          onClick={clearSelection}
          className="w-full rounded-xl border border-navy/12 px-3 py-2.5 text-sm font-medium text-navy/70 transition hover:border-orange/30 hover:bg-orange-50 hover:text-navy"
        >
          Clear selection
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="flex h-dvh bg-[#f7f8fb]">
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
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-navy/10 text-navy/60 transition hover:border-orange/30 hover:bg-orange-50 hover:text-orange"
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
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-white"
                title={activeRun.label}
                aria-label={activeRun.label}
              >
                <MapPin size={16} aria-hidden />
              </div>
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
          {activeRun ? (
            <DataPortal key={activeRun.id} />
          ) : (
            <EmptyState />
          )}
        </main>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full min-h-[50vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-navy/10 bg-white text-navy/45 shadow-sm">
        <Database size={24} aria-hidden />
      </div>
      <h2 className="text-xl font-semibold tracking-tight text-navy md:text-2xl">
        Select a run to view data summary
      </h2>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-navy/55">
        Use the filters on the left to choose a hub, year, and run. The air
        quality and livability summary will appear here.
      </p>
    </div>
  );
}
