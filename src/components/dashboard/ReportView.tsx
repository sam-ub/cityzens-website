'use client';

import {useEffect, useMemo, useState} from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Database,
  Download,
  Edit3,
  FileBarChart,
  Lightbulb,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Save,
  Sparkles,
  Target,
  Users,
  Wind,
  X,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link, useRouter} from '@/i18n/navigation';
import {
  apiFetch,
  apiFetchBlob,
  BRIEF_TIMEOUT_MS,
  isApiError,
  RUNS,
  type BriefDraft,
  type BriefNarrative,
  type RunOut,
} from '@/lib/api';
import {
  buildPortalCatalogue,
  firstYearWithRuns,
  runsForFilters,
  type PortalCatalogue,
  type PortalRunOption,
} from '@/data/portal-runs';
import {cn} from '@/lib/utils';

type CatalogueState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'ready'; catalogue: PortalCatalogue};

function linesToList(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.replace(/^\s*[•\-]\s*/, '').trim())
    .filter(Boolean);
}

function displayDate(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function Metric({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Wind;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="rounded-2xl border border-navy/10 bg-white p-5 shadow-[0_12px_30px_-24px_rgba(1,19,67,0.5)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-navy/45">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange">
          <Icon size={17} aria-hidden />
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-navy">{value}</p>
      {note ? <p className="mt-1 text-xs text-navy/45">{note}</p> : null}
    </div>
  );
}

function ReportSection({
  icon: Icon,
  eyebrow,
  title,
  children,
}: {
  icon: typeof Wind;
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-navy/10 bg-white p-6 shadow-[0_16px_40px_-32px_rgba(1,19,67,0.45)] md:p-8">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-navy text-white">
          <Icon size={18} aria-hidden />
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-orange">{eyebrow}</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-navy">{title}</h2>
        </div>
      </div>
      {children}
    </section>
  );
}

function TextEditor({
  value,
  onChange,
  multiline = true,
}: {
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}) {
  const className =
    'w-full rounded-xl border border-orange/30 bg-orange-50/40 px-4 py-3 text-sm leading-7 text-navy outline-none transition focus:border-orange focus:ring-2 focus:ring-orange/10';
  return multiline ? (
    <textarea
      className={cn(className, 'min-h-32 resize-y')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ) : (
    <input className={className} value={value} onChange={(event) => onChange(event.target.value)} />
  );
}

export function ReportView() {
  const t = useTranslations('Dashboard');
  const router = useRouter();
  const [state, setState] = useState<CatalogueState>({status: 'loading'});
  const [hubId, setHubId] = useState('');
  const [year, setYear] = useState('');
  const [runId, setRunId] = useState('');
  const [activeRun, setActiveRun] = useState<PortalRunOption | null>(null);
  const [report, setReport] = useState<BriefDraft | null>(null);
  const [narrative, setNarrative] = useState<BriefNarrative | null>(null);
  const [savedNarrative, setSavedNarrative] = useState<BriefNarrative | null>(null);
  const [findingsText, setFindingsText] = useState('');
  const [recommendationsText, setRecommendationsText] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<'generate' | 'export' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(true);

  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const runs = await apiFetch<RunOut[]>(`${RUNS.list}?upcoming=false`, {
          signal: abort.signal,
        });
        if (abort.signal.aborted) return;
        const catalogue = buildPortalCatalogue(runs);
        setState({status: 'ready', catalogue});
        const firstHub = catalogue.hubs[0]?.id ?? '';
        setHubId(firstHub);
        setYear(firstHub ? firstYearWithRuns(catalogue, firstHub) : '');
      } catch (caught) {
        if (abort.signal.aborted) return;
        setState({
          status: 'error',
          message: isApiError(caught) ? caught.message : t('report.loadError'),
        });
      }
    })();
    return () => abort.abort();
  }, [t]);

  const catalogue = state.status === 'ready' ? state.catalogue : null;
  const runOptions = useMemo(
    () => (catalogue ? runsForFilters(catalogue, hubId, year) : []),
    [catalogue, hubId, year],
  );

  function goBack() {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push('/dashboard');
  }

  function handleHubChange(nextHub: string) {
    setHubId(nextHub);
    setRunId('');
    if (catalogue) setYear(firstYearWithRuns(catalogue, nextHub));
  }

  async function generateReport() {
    const selected = runOptions.find((run) => String(run.id) === runId);
    if (!selected) return;
    setBusy('generate');
    setError(null);
    setEditing(false);
    try {
      // apiFetch only infers POST when a body is present, and this draft
      // request has none.
      const generated = await apiFetch<BriefDraft>(RUNS.briefDraft(selected.id), {
        method: 'POST',
        timeoutMs: BRIEF_TIMEOUT_MS,
      });
      setActiveRun(selected);
      setReport(generated);
      setNarrative(generated.narrative);
      setSavedNarrative(generated.narrative);
      setFindingsText(generated.narrative.findings.join('\n'));
      setRecommendationsText(generated.narrative.recommendations.join('\n'));
      setCollapsed(true);
      setMobileFiltersOpen(false);
    } catch (caught) {
      setError(isApiError(caught) ? caught.message : t('report.draftError'));
    } finally {
      setBusy(null);
    }
  }

  function updateNarrative<K extends keyof BriefNarrative>(key: K, value: BriefNarrative[K]) {
    setNarrative((current) => (current ? {...current, [key]: value} : current));
  }

  function saveEdits() {
    if (!narrative) return;
    const updated = {
      ...narrative,
      findings: linesToList(findingsText),
      recommendations: linesToList(recommendationsText),
    };
    setNarrative(updated);
    setSavedNarrative(updated);
    setEditing(false);
  }

  function cancelEdits() {
    if (!savedNarrative) return;
    setNarrative(savedNarrative);
    setFindingsText(savedNarrative.findings.join('\n'));
    setRecommendationsText(savedNarrative.recommendations.join('\n'));
    setEditing(false);
  }

  async function downloadPptx() {
    if (!activeRun || !narrative) return;
    const payload = {
      ...narrative,
      findings: linesToList(findingsText),
      recommendations: linesToList(recommendationsText),
    };
    setBusy('export');
    setError(null);
    try {
      const {blob, filename} = await apiFetchBlob(RUNS.briefExport(activeRun.id), {
        body: payload,
        timeoutMs: BRIEF_TIMEOUT_MS,
      });
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = filename || `cityzens-brief-${activeRun.id}.pptx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(href);
    } catch (caught) {
      setError(isApiError(caught) ? caught.message : t('report.exportError'));
    } finally {
      setBusy(null);
    }
  }

  const canGenerate = Boolean(runId) && busy === null;
  const facts = report?.facts ?? null;
  const findings = narrative ? linesToList(findingsText) : [];
  const recommendations = narrative ? linesToList(recommendationsText) : [];

  const filterFields = (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void generateReport();
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          {t('report.hub')}
        </span>
        <select
          value={hubId}
          onChange={(event) => handleHubChange(event.target.value)}
          disabled={!catalogue}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40 disabled:opacity-50"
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
          {t('report.year')}
        </span>
        <select
          value={year}
          onChange={(event) => {
            setYear(event.target.value);
            setRunId('');
          }}
          disabled={!catalogue}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40 disabled:opacity-50"
        >
          {catalogue?.years.length ? (
            catalogue.years.map((option) => (
              <option key={option} value={option}>
                {option === 'undated' ? t('report.undated') : option}
              </option>
            ))
          ) : (
            <option value="">—</option>
          )}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          {t('report.run')}
        </span>
        <select
          value={runId}
          onChange={(event) => setRunId(event.target.value)}
          disabled={!runOptions.length}
          className="w-full rounded-xl border border-navy/12 bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-orange/40 disabled:opacity-50"
        >
          <option value="" disabled>
            {runOptions.length ? t('report.chooseRun') : t('report.noRuns')}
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
        disabled={!canGenerate}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange px-3 py-3 text-sm font-semibold text-white transition hover:bg-orange/90 disabled:cursor-not-allowed disabled:bg-navy/12 disabled:text-navy/40"
      >
        <Sparkles size={16} aria-hidden />
        {busy === 'generate' ? t('report.drafting') : t('report.generate')}
      </button>

      {state.status === 'loading' ? (
        <p className="text-xs leading-relaxed text-navy/45">{t('report.loadingRuns')}</p>
      ) : state.status === 'error' ? (
        <p role="alert" className="text-xs leading-relaxed text-red-700">
          {state.message}
        </p>
      ) : runOptions.length === 0 ? (
        <p className="text-xs leading-relaxed text-navy/45">{t('report.noRuns')}</p>
      ) : (
        <p className="text-xs leading-relaxed text-navy/45">{t('report.generateHint')}</p>
      )}

      {error ? (
        <p role="alert" className="text-xs leading-relaxed text-red-700">
          {error}
        </p>
      ) : null}
    </form>
  );

  return (
    <div className="flex h-dvh bg-[#f5f7fb]">
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r py-5 transition-[width] duration-300 ease-out md:flex',
          collapsed ? 'w-[76px] border-[#1e2d42] bg-[#0e1b2b]' : 'w-72 border-navy/10 bg-white',
        )}
      >
        <div
          className={cn(
            'mb-6 flex h-10 shrink-0 items-center',
            collapsed ? 'justify-center px-2' : 'justify-between gap-3 px-5',
          )}
        >
          <Link href="/" className={cn('min-w-0', collapsed && 'sr-only')} tabIndex={collapsed ? -1 : undefined}>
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
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition',
              collapsed
                ? 'border-white/15 text-white/70 hover:border-orange/50 hover:bg-white/10 hover:text-orange'
                : 'border-navy/10 text-navy/55 hover:border-orange/30 hover:bg-orange-50 hover:text-orange',
            )}
            aria-label={collapsed ? t('report.expandFilters') : t('report.collapseFilters')}
            title={collapsed ? t('report.expandFilters') : t('report.collapseFilters')}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        {collapsed ? (
          <div className="flex flex-1 flex-col items-center gap-3 px-2">
            <button
              type="button"
              onClick={goBack}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 text-white/70 transition hover:border-orange/50 hover:text-orange"
              aria-label={t('report.back')}
              title={t('report.back')}
            >
              <ArrowLeft size={17} />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange text-white"
              aria-label={t('report.expandFilters')}
              title={t('report.filters')}
            >
              <Database size={18} />
            </button>
            {activeRun ? (
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan/30 bg-[#0f1d2e] text-cyan"
                title={activeRun.label}
              >
                <FileBarChart size={17} />
              </span>
            ) : null}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col px-5">
            <button
              type="button"
              onClick={goBack}
              className="mb-4 inline-flex items-center gap-1.5 self-start text-sm font-medium text-navy/60 transition hover:text-orange"
            >
              <ArrowLeft size={15} />
              {t('report.back')}
            </button>
            <div className="mb-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/40">
                {t('report.workspace')}
              </p>
              <h1 className="mt-1 text-lg font-semibold tracking-tight text-navy">{t('report.filters')}</h1>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">{filterFields}</div>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-navy/10 bg-white px-4 py-3 md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={goBack} className="text-navy/60" aria-label={t('report.back')}>
              <ArrowLeft size={18} />
            </button>
            <Image
              src="/logos/cityzens_logo.png"
              alt="Cityzens"
              width={988}
              height={414}
              className="h-auto w-24"
              priority
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((value) => !value)}
            className="flex h-9 items-center gap-2 rounded-xl border border-navy/10 px-3 text-sm text-navy/70"
            aria-expanded={mobileFiltersOpen}
          >
            {mobileFiltersOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
            {t('report.filters')}
          </button>
        </div>

        {mobileFiltersOpen ? (
          <div className="border-b border-navy/10 bg-white px-4 py-4 md:hidden">{filterFields}</div>
        ) : null}

        <main className="min-h-0 flex-1 overflow-y-auto">
          {!report || !facts || !narrative ? (
            <div className="flex min-h-full items-center justify-center p-6">
              <div className="max-w-lg rounded-3xl border border-dashed border-navy/15 bg-white/70 px-8 py-16 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange">
                  <FileBarChart size={25} />
                </span>
                <h2 className="mt-5 text-xl font-semibold text-navy">{t('report.emptyTitle')}</h2>
                <p className="mt-2 text-sm leading-6 text-navy/55">{t('report.emptyBody')}</p>
              </div>
            </div>
          ) : (
            <article className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
              <header className="relative overflow-hidden rounded-[2rem] bg-navy px-6 py-9 text-white shadow-xl md:px-10 md:py-12">
                <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan/20 blur-3xl" />
                <div className="absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-orange/20 blur-3xl" />
                <div className="relative">
                  <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan">
                        {t('report.insightBrief')}
                      </p>
                      {editing ? (
                        <div className="mt-4 max-w-3xl">
                          <TextEditor
                            value={narrative.headline}
                            onChange={(value) => updateNarrative('headline', value)}
                            multiline={false}
                          />
                        </div>
                      ) : (
                        <h1 className="mt-4 max-w-4xl text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
                          {narrative.headline}
                        </h1>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {editing ? (
                        <>
                          <button
                            type="button"
                            onClick={cancelEdits}
                            className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white/80"
                          >
                            <X size={14} /> {t('report.cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={saveEdits}
                            className="inline-flex items-center gap-2 rounded-full bg-orange px-4 py-2 text-xs font-semibold text-white"
                          >
                            <Save size={14} /> {t('report.save')}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditing(true)}
                          className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white transition hover:border-orange hover:text-orange"
                        >
                          <Edit3 size={14} /> {t('report.edit')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-white/65">
                    <span className="inline-flex items-center gap-2">
                      <MapPin size={15} className="text-orange" />
                      {[facts.hub_name || facts.city, facts.country].filter(Boolean).join(', ') || '—'}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <CalendarDays size={15} className="text-orange" />
                      {displayDate(facts.date)}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <FileBarChart size={15} className="text-orange" />
                      {facts.run_name || t('report.unnamedRun')}
                    </span>
                  </div>
                </div>
              </header>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Metric
                  icon={Wind}
                  label={t('report.meanPm')}
                  value={
                    facts.air_quality.mean_pm2_5 == null
                      ? '—'
                      : `${facts.air_quality.mean_pm2_5} µg/m³`
                  }
                  note={facts.air_quality.aqi_band ?? t('report.noAirData')}
                />
                <Metric
                  icon={BarChart3}
                  label={t('report.peakPm')}
                  value={
                    facts.air_quality.max_pm2_5 == null
                      ? '—'
                      : `${facts.air_quality.max_pm2_5} µg/m³`
                  }
                  note={`${facts.air_quality.readings_count.toLocaleString()} ${t('report.readings')}`}
                />
                <Metric
                  icon={Users}
                  label={t('report.participants')}
                  value={String(facts.participant_count)}
                  note={`${facts.air_quality.sensor_count} ${t('report.sensors')}`}
                />
                <Metric
                  icon={MapPin}
                  label={t('report.observations')}
                  value={String(facts.observations.total)}
                  note={
                    facts.distance_km == null
                      ? t('report.distanceUnknown')
                      : `${facts.distance_km} km ${t('report.route')}`
                  }
                />
              </div>

              <div className="mt-6 space-y-6">
                <ReportSection icon={Target} eyebrow="01" title={t('report.activityTitle')}>
                  <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
                    <div>
                      {editing ? (
                        <TextEditor
                          value={narrative.what_we_did}
                          onChange={(value) => updateNarrative('what_we_did', value)}
                        />
                      ) : (
                        <p className="whitespace-pre-line text-sm leading-7 text-navy/70">
                          {narrative.what_we_did}
                        </p>
                      )}
                    </div>
                    <dl className="grid content-start gap-3 rounded-2xl bg-navy/[0.035] p-5 text-sm">
                      <div>
                        <dt className="text-xs text-navy/45">{t('report.purpose')}</dt>
                        <dd className="mt-1 leading-6 text-navy/75">
                          {facts.run_description || t('report.noDescription')}
                        </dd>
                      </div>
                      {facts.project_name ? (
                        <div>
                          <dt className="text-xs text-navy/45">{t('report.project')}</dt>
                          <dd className="mt-1 font-medium text-navy">{facts.project_name}</dd>
                        </div>
                      ) : null}
                      {facts.organiser_name ? (
                        <div>
                          <dt className="text-xs text-navy/45">{t('report.organiser')}</dt>
                          <dd className="mt-1 font-medium text-navy">{facts.organiser_name}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                </ReportSection>

                <ReportSection icon={BarChart3} eyebrow="02" title={t('report.findingsTitle')}>
                  {editing ? (
                    <TextEditor value={findingsText} onChange={setFindingsText} />
                  ) : (
                    <ol className="grid gap-4 md:grid-cols-2">
                      {findings.map((finding, index) => (
                        <li key={`${index}-${finding}`} className="flex gap-4 rounded-2xl bg-navy/[0.035] p-5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange text-xs font-semibold text-white">
                            {index + 1}
                          </span>
                          <p className="text-sm leading-7 text-navy/75">{finding}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </ReportSection>

                <div className="grid gap-6 lg:grid-cols-2">
                  <ReportSection icon={MapPin} eyebrow="03" title={t('report.livedExperience')}>
                    {editing ? (
                      <TextEditor
                        value={narrative.lived_experience}
                        onChange={(value) => updateNarrative('lived_experience', value)}
                      />
                    ) : (
                      <p className="whitespace-pre-line text-sm leading-7 text-navy/70">
                        {narrative.lived_experience}
                      </p>
                    )}
                    {facts.observations.negative_tags.length ? (
                      <div className="mt-5 flex flex-wrap gap-2">
                        {facts.observations.negative_tags.slice(0, 6).map((tag) => (
                          <span
                            key={tag.label}
                            className="rounded-full border border-orange/20 bg-orange-50 px-3 py-1.5 text-xs font-medium text-navy/70"
                          >
                            {tag.label} · {tag.count}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </ReportSection>

                  <ReportSection icon={Lightbulb} eyebrow="04" title={t('report.recommendationsTitle')}>
                    {editing ? (
                      <TextEditor value={recommendationsText} onChange={setRecommendationsText} />
                    ) : (
                      <ul className="space-y-4">
                        {recommendations.map((recommendation, index) => (
                          <li key={`${index}-${recommendation}`} className="flex gap-3 text-sm leading-7 text-navy/70">
                            <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-cyan" />
                            {recommendation}
                          </li>
                        ))}
                      </ul>
                    )}
                  </ReportSection>
                </div>

                <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-orange to-orange-600 p-6 text-white shadow-lg md:p-8">
                  <div className="flex items-start gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                      <Target size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65">
                        {t('report.ask')}
                      </p>
                      {editing ? (
                        <div className="mt-3">
                          <TextEditor
                            value={narrative.ask}
                            onChange={(value) => updateNarrative('ask', value)}
                          />
                        </div>
                      ) : (
                        <p className="mt-2 max-w-4xl text-lg font-medium leading-8">{narrative.ask}</p>
                      )}
                    </div>
                  </div>
                </section>
              </div>

              <div className="mt-8 border-t border-navy/10 pt-8 text-center">
                {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}
                <button
                  type="button"
                  disabled={busy !== null || editing}
                  onClick={() => void downloadPptx()}
                  className="inline-flex items-center gap-2 rounded-full bg-navy px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Download size={17} />
                  {busy === 'export' ? t('report.exporting') : t('report.download')}
                </button>
                <p className="mt-3 text-xs text-navy/40">{t('report.downloadHint')}</p>
              </div>
            </article>
          )}
        </main>
      </div>
    </div>
  );
}
