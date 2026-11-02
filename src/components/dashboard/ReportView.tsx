'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import Image from 'next/image';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Camera,
  Clock3,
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
  Thermometer,
  ThumbsDown,
  ThumbsUp,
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
  type HeatPointOut,
  type ObservationHighlight,
  type RunOut,
  type SensorFacts,
} from '@/lib/api';
import {fetchRunHeat} from '@/lib/runs/run-data';
import SensorTrackMap from '@/components/dashboard/SensorTrackMap';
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

function displayTime(value: string | null): string {
  if (!value) return '—';
  return value.slice(0, 5);
}

function formatDuration(minutes: number | null): string {
  if (minutes == null) return '—';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

function sampleRows<T>(rows: T[], limit = 240): T[] {
  if (rows.length <= limit) return rows;
  const step = (rows.length - 1) / (limit - 1);
  return Array.from({length: limit}, (_, index) => rows[Math.round(index * step)]);
}

function clockMillis(value: string) {
  const millis = new Date(value).getTime();
  return Number.isNaN(millis) ? null : millis;
}

function SensorChart({
  sensor,
  heatPoints,
  emptyLabel,
}: {
  sensor: SensorFacts;
  heatPoints: HeatPointOut[];
  emptyLabel: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sensor.readings.length < 2) return;
    const linkedHeat = heatPoints.filter(
      (point) =>
        sensor.sensor_package_name &&
        point.sensor_package_name.toLowerCase() === sensor.sensor_package_name.toLowerCase(),
    );
    let chart: import('chart.js').Chart | null = null;
    let disposed = false;

    void (async () => {
      const {default: Chart} = await import('chart.js/auto');
      if (disposed || !canvasRef.current) return;
      const pm = sampleRows(sensor.readings)
        .map((reading) => {
          const x = clockMillis(reading.time);
          return x == null ? null : {x, y: reading.pm2_5};
        })
        .filter((point): point is {x: number; y: number} => point != null);
      const heat = sampleRows(linkedHeat);
      const temperature = heat
        .map((point) => {
          const x = clockMillis(point.recorded_at);
          return x == null ? null : {x, y: point.temperature};
        })
        .filter((point): point is {x: number; y: number} => point != null);
      const humidity = heat
        .map((point) => {
          const x = clockMillis(point.recorded_at);
          return x == null ? null : {x, y: point.humidity};
        })
        .filter((point): point is {x: number; y: number} => point != null);
      const datasets: import('chart.js').ChartDataset<'line'>[] = [
        {
          label: 'PM2.5',
          yAxisID: 'y',
          data: pm,
          borderColor: '#f47b20',
          backgroundColor: 'rgba(244, 123, 32, 0.12)',
          borderWidth: 2,
          pointRadius: 0,
          pointHitRadius: 8,
          fill: true,
          tension: 0.25,
        },
      ];
      if (temperature.length > 1) {
        datasets.push({
          label: 'Temperature',
          yAxisID: 'yTemp',
          data: temperature,
          borderColor: '#c2410c',
          borderWidth: 2,
          pointRadius: 0,
          pointHitRadius: 8,
          tension: 0.25,
        });
      }
      if (humidity.length > 1) {
        datasets.push({
          label: 'Humidity',
          yAxisID: 'yHum',
          data: humidity,
          borderColor: '#0f8fa5',
          borderDash: [5, 4],
          borderWidth: 2,
          pointRadius: 0,
          pointHitRadius: 8,
          tension: 0.25,
        });
      }
      chart = new Chart(canvasRef.current, {
        type: 'line',
        data: {datasets},
        options: {
          responsive: true,
          maintainAspectRatio: false,
          parsing: false,
          interaction: {intersect: false, mode: 'nearest', axis: 'x'},
          plugins: {
            legend: {display: temperature.length > 1 || humidity.length > 1},
            tooltip: {
              callbacks: {
                title: (items) => {
                  const millis = items[0]?.parsed.x;
                  if (millis == null) return '';
                  return new Date(millis).toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                },
                label: (context) => {
                  const name = context.dataset.label ?? '';
                  const unit = name === 'Humidity' ? '%' : name === 'Temperature' ? ' °C' : ' µg/m³';
                  return `${name}: ${context.parsed.y}${unit}`;
                },
              },
            },
          },
          scales: {
            x: {
              type: 'linear',
              grid: {display: false},
              ticks: {
                color: '#697386',
                maxTicksLimit: 6,
                maxRotation: 0,
                callback: (value) =>
                  new Date(Number(value)).toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
              },
            },
            y: {
              beginAtZero: true,
              grid: {color: 'rgba(1, 19, 67, 0.08)'},
              ticks: {color: '#f47b20'},
              title: {display: true, text: 'PM2.5 (µg/m³)', color: '#f47b20'},
            },
            yTemp: {
              position: 'right',
              stack: 'temp',
              display: temperature.length > 1,
              grid: {drawOnChartArea: false},
              ticks: {color: '#c2410c'},
              title: {display: true, text: '°C', color: '#c2410c'},
            },
            yHum: {
              position: 'right',
              stack: 'humidity',
              display: humidity.length > 1,
              grid: {drawOnChartArea: false},
              ticks: {color: '#0f8fa5'},
              title: {display: true, text: '%', color: '#0f8fa5'},
            },
          },
        },
      });
    })();

    return () => {
      disposed = true;
      chart?.destroy();
    };
  }, [sensor, heatPoints]);

  if (sensor.readings.length < 2) {
    return (
      <div className="flex h-56 items-center justify-center rounded-2xl bg-navy/[0.025] text-sm text-navy/40">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="h-64 rounded-2xl bg-navy/[0.025] p-4">
      <canvas ref={canvasRef} aria-label={`${sensor.name} PM2.5 chart`} role="img" />
    </div>
  );
}

const TILE_TONES = {
  orange: 'from-orange to-orange-600',
  cyan: 'from-cyan to-[#0f8fa5]',
  navy: 'from-navy to-[#1b3a6b]',
  violet: 'from-[#6d4bd6] to-[#3f2a8c]',
} as const;

function StatTile({
  icon: Icon,
  label,
  value,
  note,
  tone = 'navy',
}: {
  icon: typeof Wind;
  label: string;
  value: string;
  note?: string;
  tone?: keyof typeof TILE_TONES;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-[0_18px_36px_-26px_rgba(1,19,67,0.9)]',
        TILE_TONES[tone],
      )}
    >
      <div className="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/15 blur-2xl" />
      <div className="relative">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20">
          <Icon size={18} aria-hidden />
        </span>
        <p className="mt-4 text-3xl font-semibold leading-none tracking-tight">{value}</p>
        <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/75">
          {label}
        </p>
        {note ? <p className="mt-1 text-xs leading-5 text-white/70">{note}</p> : null}
      </div>
    </div>
  );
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

function EvidenceCard({
  highlight,
  positive,
  photoAlt,
}: {
  highlight: ObservationHighlight;
  positive: boolean;
  photoAlt: string;
}) {
  return (
    <figure
      className={cn(
        'overflow-hidden rounded-2xl border bg-white shadow-[0_14px_32px_-28px_rgba(1,19,67,0.6)]',
        positive ? 'border-cyan/30' : 'border-orange/30',
      )}
    >
      {highlight.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={highlight.image_url}
          alt={photoAlt}
          loading="lazy"
          className="aspect-[4/3] w-full bg-navy/5 object-cover"
        />
      ) : null}
      <figcaption className="p-4">
        <div className="flex flex-wrap gap-1.5">
          {highlight.tags.map((tag) => (
            <span
              key={tag}
              className={cn(
                'rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide',
                positive ? 'bg-cyan/15 text-[#0b6c7d]' : 'bg-orange/15 text-[#a8480d]',
              )}
            >
              {tag}
            </span>
          ))}
        </div>
        {highlight.description ? (
          <p className="mt-3 line-clamp-4 text-sm leading-6 text-navy/70">
            {highlight.description}
          </p>
        ) : null}
      </figcaption>
    </figure>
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

export function ReportView({initialRunId = null}: {initialRunId?: number | null} = {}) {
  const t = useTranslations('Dashboard');
  const router = useRouter();
  const [state, setState] = useState<CatalogueState>({status: 'loading'});
  const [hubId, setHubId] = useState('');
  const [year, setYear] = useState('');
  const [runId, setRunId] = useState('');
  const [activeRun, setActiveRun] = useState<PortalRunOption | null>(null);
  const [report, setReport] = useState<BriefDraft | null>(null);
  const [heatPoints, setHeatPoints] = useState<HeatPointOut[]>([]);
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
        // Deep link from the data portal: pick the run, but leave generating
        // the draft to the user (it calls the AI and takes a while).
        const preselected =
          initialRunId != null ? catalogue.runs.find((option) => option.id === initialRunId) : undefined;
        if (preselected) {
          setHubId(preselected.hubId);
          setYear(preselected.year);
          setRunId(String(preselected.id));
          return;
        }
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
  }, [t, initialRunId]);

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
      const [generated, heat] = await Promise.all([
        apiFetch<BriefDraft>(RUNS.briefDraft(selected.id), {
          method: 'POST',
          timeoutMs: BRIEF_TIMEOUT_MS,
        }),
        fetchRunHeat(selected.id).catch(() => null),
      ]);
      setActiveRun(selected);
      setReport(generated);
      setHeatPoints(heat?.points ?? []);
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
  // The gallery is the leftovers: photos already shown on an evidence card
  // would otherwise appear twice in the same section.
  const galleryPhotos = useMemo(() => {
    const observations = facts?.observations;
    if (!observations) return [];
    const used = new Set(
      [...observations.positive_highlights, ...observations.negative_highlights]
        .map((highlight) => highlight.image_url)
        .filter(Boolean) as string[],
    );
    return observations.photo_urls.filter((url) => !used.has(url)).slice(0, 4);
  }, [facts]);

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
              <header className="relative overflow-hidden rounded-[2rem] bg-navy text-white shadow-xl">
                {facts.run_image ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={facts.run_image}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover opacity-40"
                    />
                    <div className="absolute inset-0 bg-gradient-to-tr from-navy via-navy/90 to-navy/40" />
                  </>
                ) : null}
                <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan/25 blur-3xl" />
                <div className="absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-orange/25 blur-3xl" />
                <div className="relative px-6 py-9 md:px-10 md:py-12">
                  <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <div>
                      <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan ring-1 ring-inset ring-white/15">
                        <Sparkles size={12} aria-hidden />
                        {t('report.insightBrief')}
                      </span>
                      <h1 className="mt-4 max-w-4xl text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
                        {facts.run_name || t('report.unnamedRun')}
                      </h1>
                      {editing ? (
                        <div className="mt-4 max-w-3xl">
                          <TextEditor
                            value={narrative.headline}
                            onChange={(value) => updateNarrative('headline', value)}
                            multiline={false}
                          />
                        </div>
                      ) : (
                        <p className="mt-4 max-w-3xl text-base leading-7 text-cyan/90 md:text-lg">
                          {narrative.headline}
                        </p>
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

                  <div className="mt-8 grid gap-3 border-t border-white/10 pt-6 text-sm text-white/70 sm:grid-cols-2 lg:grid-cols-4">
                    <span className="inline-flex items-center gap-2">
                      <MapPin size={15} className="text-orange" />
                      {[facts.starting_address || facts.city, facts.country].filter(Boolean).join(', ') || '—'}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <CalendarDays size={15} className="text-orange" />
                      {displayDate(facts.date)}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <Clock3 size={15} className="text-orange" />
                      {displayTime(facts.starting_time)}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <Activity size={15} className="text-orange" />
                      {facts.distance_km == null ? t('report.distanceUnknown') : `${facts.distance_km} km`}
                    </span>
                  </div>
                </div>
              </header>

              <div className="mt-6 space-y-6">
                <ReportSection icon={Target} eyebrow="01" title={t('report.introductionTitle')}>
                  <div
                    className={cn(
                      'grid gap-6',
                      facts.run_image && 'lg:grid-cols-[0.85fr_1.15fr]',
                    )}
                  >
                    {facts.run_image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={facts.run_image}
                        alt={t('report.runPhotoAlt')}
                        className="aspect-[4/3] w-full rounded-2xl bg-navy/5 object-cover shadow-[0_18px_40px_-30px_rgba(1,19,67,0.9)]"
                      />
                    ) : null}
                    <div>
                      {editing ? (
                        <TextEditor
                          value={narrative.what_we_did}
                          onChange={(value) => updateNarrative('what_we_did', value)}
                        />
                      ) : (
                        <p className="whitespace-pre-line text-[15px] leading-7 text-navy/70">
                          {narrative.what_we_did}
                        </p>
                      )}
                      <div className="mt-5 flex flex-wrap gap-2">
                        {[
                          facts.hub_name,
                          facts.project_name,
                          facts.organiser_name
                            ? t('report.ledBy', {name: facts.organiser_name})
                            : null,
                          `${facts.participant_count} ${t('report.participants').toLowerCase()}`,
                        ]
                          .filter(Boolean)
                          .map((chip) => (
                            <span
                              key={chip as string}
                              className="rounded-full bg-navy/[0.05] px-3 py-1.5 text-xs font-medium text-navy/70"
                            >
                              {chip}
                            </span>
                          ))}
                      </div>
                      {facts.run_description ? (
                        <p className="mt-5 border-l-2 border-orange pl-4 text-sm leading-6 text-navy/55">
                          {facts.run_description}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </ReportSection>

                <ReportSection icon={Users} eyebrow="02" title={t('report.methodologyTitle')}>
                  <p className="mb-6 max-w-3xl text-sm leading-7 text-navy/60">
                    {t('report.methodologyBody')}
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatTile
                      icon={Users}
                      tone="orange"
                      label={t('report.participants')}
                      value={String(facts.participant_count)}
                    />
                    <StatTile
                      icon={Wind}
                      tone="cyan"
                      label={t('report.sensorsUsed')}
                      value={String(facts.air_quality.sensor_count)}
                      note={facts.air_quality.sensor_names.join(' · ') || undefined}
                    />
                    <StatTile
                      icon={Database}
                      tone="navy"
                      label={t('report.sensorReadings')}
                      value={facts.air_quality.readings_count.toLocaleString()}
                      note={formatDuration(facts.air_quality.duration_minutes)}
                    />
                    <StatTile
                      icon={Camera}
                      tone="violet"
                      label={t('report.mobileObservations')}
                      value={String(facts.observations.total)}
                    />
                  </div>
                  {facts.air_quality.sensors.length ? (
                    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      {facts.air_quality.sensors.map((sensor, index) => (
                        <div
                          key={sensor.session_id}
                          className="rounded-2xl border border-navy/10 bg-navy/[0.02] p-4"
                        >
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-orange">
                            {t('report.sensorNumber', {number: index + 1})}
                          </p>
                          <p className="mt-1 truncate text-sm font-semibold text-navy" title={sensor.name}>
                            {sensor.name}
                          </p>
                          <p className="mt-2 text-xs text-navy/50">
                            {sensor.readings_count.toLocaleString()} {t('report.readings')}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </ReportSection>

                <ReportSection icon={BarChart3} eyebrow="03" title={t('report.dataTitle')}>
                  <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric
                      icon={Wind}
                      label={t('report.meanPm')}
                      value={facts.air_quality.mean_pm2_5 == null ? '—' : `${facts.air_quality.mean_pm2_5} µg/m³`}
                      note={facts.air_quality.aqi_band ?? t('report.noAirData')}
                    />
                    <Metric
                      icon={BarChart3}
                      label={t('report.peakPm')}
                      value={facts.air_quality.max_pm2_5 == null ? '—' : `${facts.air_quality.max_pm2_5} µg/m³`}
                      note={
                        facts.air_quality.peak?.time
                          ? new Date(facts.air_quality.peak.time).toLocaleTimeString(undefined, {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : undefined
                      }
                    />
                    <Metric
                      icon={Activity}
                      label={t('report.lowPm')}
                      value={facts.air_quality.min_pm2_5 == null ? '—' : `${facts.air_quality.min_pm2_5} µg/m³`}
                    />
                    <Metric
                      icon={Clock3}
                      label={t('report.monitoringTime')}
                      value={formatDuration(facts.air_quality.duration_minutes)}
                    />
                  </div>

                  <div className="space-y-5">
                    {facts.air_quality.sensors.length ? (
                      facts.air_quality.sensors.map((sensor, index) => (
                        <section key={sensor.session_id} className="overflow-hidden rounded-2xl border border-navy/10">
                          <div className="flex flex-col gap-4 border-b border-navy/10 bg-navy/[0.025] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-orange">
                                {t('report.sensorNumber', {number: index + 1})}
                              </p>
                              <h3 className="mt-1 font-semibold text-navy">{sensor.name}</h3>
                            </div>
                            <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
                              <div>
                                <dt className="text-navy/40">{t('report.mean')}</dt>
                                <dd className="mt-0.5 font-semibold text-navy">
                                  {sensor.mean_pm2_5 == null ? '—' : `${sensor.mean_pm2_5} µg/m³`}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-navy/40">{t('report.peak')}</dt>
                                <dd className="mt-0.5 font-semibold text-navy">
                                  {sensor.max_pm2_5 == null ? '—' : `${sensor.max_pm2_5} µg/m³`}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-navy/40">{t('report.readings')}</dt>
                                <dd className="mt-0.5 font-semibold text-navy">
                                  {sensor.readings_count.toLocaleString()}
                                </dd>
                              </div>
                            </dl>
                          </div>
                          <div className="space-y-4 p-4 md:p-5">
                            <SensorTrackMap
                              readings={sensor.readings}
                              label={t('report.sensorMapLabel', {name: sensor.name})}
                              emptyLabel={t('report.noMapPoints')}
                            />
                            <SensorChart
                              sensor={sensor}
                              heatPoints={heatPoints}
                              emptyLabel={t('report.noChartReadings')}
                            />
                          </div>
                        </section>
                      ))
                    ) : (
                      <p className="rounded-2xl bg-navy/[0.025] p-6 text-sm text-navy/50">
                        {t('report.noAirData')}
                      </p>
                    )}
                  </div>
                  <p className="mt-5 text-xs leading-5 text-navy/40">{t('report.indicativeNote')}</p>
                </ReportSection>

                {facts.heat?.has_data ? (
                  <ReportSection icon={Thermometer} eyebrow="03b" title={t('report.heatTitle')}>
                    <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.08em] text-navy/70">
                      {t('report.heatTempTitle')}
                    </h3>
                    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatPoints')}
                        value={facts.heat.readings_count.toLocaleString()}
                        note={t('report.heatSensors', {count: facts.heat.sensor_count})}
                      />
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatMean')}
                        value={facts.heat.mean_temperature == null ? '—' : `${facts.heat.mean_temperature} °C`}
                      />
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatMin')}
                        value={facts.heat.min_temperature == null ? '—' : `${facts.heat.min_temperature} °C`}
                      />
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatMax')}
                        value={facts.heat.max_temperature == null ? '—' : `${facts.heat.max_temperature} °C`}
                      />
                    </div>
                    <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.08em] text-navy/70">
                      {t('report.heatHumTitle')}
                    </h3>
                    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatHumPoints')}
                        value={facts.heat.readings_count.toLocaleString()}
                      />
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatHumidity')}
                        value={facts.heat.mean_humidity == null ? '—' : `${facts.heat.mean_humidity}%`}
                      />
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatHumMin')}
                        value={facts.heat.min_humidity == null ? '—' : `${facts.heat.min_humidity}%`}
                      />
                      <Metric
                        icon={Thermometer}
                        label={t('report.heatHumMax')}
                        value={facts.heat.max_humidity == null ? '—' : `${facts.heat.max_humidity}%`}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {facts.heat.sensors.map((sensor) => (
                        <div key={sensor.sensor_package_name} className="rounded-2xl border border-navy/10 bg-navy/[0.02] p-4">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-orange">
                            {t('report.heatPaired')}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-navy">{sensor.sensor_package_name}</p>
                          <p className="mt-2 text-xs text-navy/55">
                            {sensor.readings_count.toLocaleString()} {t('report.heatPoints').toLowerCase()} · {sensor.mean_temperature} °C · {sensor.mean_humidity}%
                          </p>
                        </div>
                      ))}
                    </div>
                  </ReportSection>
                ) : null}

                <ReportSection icon={Camera} eyebrow="04" title={t('report.observationsTitle')}>
                  {editing ? (
                    <TextEditor
                      value={narrative.lived_experience}
                      onChange={(value) => updateNarrative('lived_experience', value)}
                    />
                  ) : (
                    <p className="max-w-4xl whitespace-pre-line text-[15px] leading-7 text-navy/70">
                      {narrative.lived_experience}
                    </p>
                  )}

                  <div className="mt-7 grid gap-6 lg:grid-cols-2">
                    <div className="rounded-2xl bg-cyan/[0.06] p-5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan text-white">
                          <ThumbsUp size={15} aria-hidden />
                        </span>
                        <h3 className="text-sm font-semibold text-navy">
                          {t('report.positivesTitle')}
                        </h3>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {facts.observations.positive_tags.slice(0, 5).map((tag) => (
                          <span
                            key={tag.label}
                            className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-navy/70 ring-1 ring-inset ring-cyan/25"
                          >
                            {tag.label} · {tag.count}
                          </span>
                        ))}
                      </div>
                      {facts.observations.positive_highlights.length ? (
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {facts.observations.positive_highlights.map((highlight) => (
                            <EvidenceCard
                              key={highlight.root_id}
                              highlight={highlight}
                              positive
                              photoAlt={t('report.observationPhotoAlt')}
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-navy/45">{t('report.noPositives')}</p>
                      )}
                    </div>

                    <div className="rounded-2xl bg-orange/[0.06] p-5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange text-white">
                          <ThumbsDown size={15} aria-hidden />
                        </span>
                        <h3 className="text-sm font-semibold text-navy">
                          {t('report.negativesTitle')}
                        </h3>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {facts.observations.negative_tags.slice(0, 5).map((tag) => (
                          <span
                            key={tag.label}
                            className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-navy/70 ring-1 ring-inset ring-orange/25"
                          >
                            {tag.label} · {tag.count}
                          </span>
                        ))}
                      </div>
                      {facts.observations.negative_highlights.length ? (
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {facts.observations.negative_highlights.map((highlight) => (
                            <EvidenceCard
                              key={highlight.root_id}
                              highlight={highlight}
                              positive={false}
                              photoAlt={t('report.observationPhotoAlt')}
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-navy/45">{t('report.noNegatives')}</p>
                      )}
                    </div>
                  </div>

                  {facts.observations.snippets.length ? (
                    <blockquote className="mt-6 rounded-2xl bg-navy px-6 py-5 text-[15px] italic leading-7 text-white/85">
                      “{facts.observations.snippets[0]}”
                    </blockquote>
                  ) : null}

                  {galleryPhotos.length ? (
                    <div className="mt-6">
                      <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-navy/45">
                        {t('report.galleryTitle')}
                      </h3>
                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {galleryPhotos.map((url, index) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t('report.openObservationPhoto', {number: index + 1})}
                            className="aspect-square rounded-2xl bg-navy/5 bg-cover bg-center transition hover:opacity-90"
                            style={{backgroundImage: `url("${url.replace(/"/g, '%22')}")`}}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </ReportSection>

                <ReportSection icon={Lightbulb} eyebrow="05" title={t('report.summaryTitle')}>
                  <div className="grid gap-8 lg:grid-cols-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-navy/45">
                        {t('report.findingsTitle')}
                      </h3>
                      {editing ? (
                        <div className="mt-4">
                          <TextEditor value={findingsText} onChange={setFindingsText} />
                        </div>
                      ) : (
                        <ol className="mt-4 space-y-4">
                          {findings.map((finding, index) => (
                            <li key={`${index}-${finding}`} className="flex gap-3 text-sm leading-7 text-navy/70">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white">
                                {index + 1}
                              </span>
                              {finding}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-navy/45">
                        {t('report.recommendationsTitle')}
                      </h3>
                      {editing ? (
                        <div className="mt-4">
                          <TextEditor value={recommendationsText} onChange={setRecommendationsText} />
                        </div>
                      ) : (
                        <ul className="mt-4 space-y-4">
                          {recommendations.map((recommendation, index) => (
                            <li key={`${index}-${recommendation}`} className="flex gap-3 text-sm leading-7 text-navy/70">
                              <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-cyan" />
                              {recommendation}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </ReportSection>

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
