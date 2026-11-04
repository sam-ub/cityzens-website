'use client';

import {useEffect, useRef, useState} from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  FileText,
  Loader2,
  MapPin,
  Route,
  Share2,
  UsersRound,
} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {apiFetch, RUNS, type RunStoryOut} from '@/lib/api';
import type {PortalRunOption} from '@/data/portal-runs';
import type {RunOverview} from '@/lib/runs/run-overview';

export type DownloadKind = 'readings' | 'observations' | 'heat' | 'all';

type Props = {
  /** A single session reuses this header: it links as `?session=` and only has readings. */
  kind?: 'run' | 'session';
  run: PortalRunOption;
  hubLabel: string;
  projectName: string | null;
  overview: RunOverview | null;
  /** Run leaders and staff only (same rule as the Generate Report page). */
  canReport: boolean;
  /** Run leaders and staff only; the button stays inactive until the run's story is ready. */
  canStoryMap?: boolean;
  /** Signed-in visitors only. */
  canDownload: boolean;
  downloading: DownloadKind | null;
  downloadMessage: string | null;
  onDownload: (kind: DownloadKind) => void;
};

function formatLongDate(date: string | null): string | null {
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'});
}

function hhmm(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : null;
}

/** "UNILAG Front Gate" + "Lagos" without repeating the city when the address already has it. */
function placeLabel(address: string | null, city: string | null): string | null {
  const parts = [address, city]
    .flatMap((part) => (part ? part.split(',') : []))
    .map((part) => part.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const unique = parts.filter((part) => {
    const key = part.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.length ? unique.join(', ') : null;
}

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

const BUTTON =
  'inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-navy/12 bg-white px-3.5 text-sm font-semibold text-navy transition hover:border-orange/30 hover:bg-orange-50';

/** Why the story map can't open yet, in the words a run leader can act on. */
function storyBlocker(story: RunStoryOut | null, failed: boolean): string | null {
  if (failed) return 'Could not check this run’s story photos. Reload to try again.';
  if (!story) return 'Checking story photos…';
  if (!story.has_gps_track) return 'No GPS track for this run, so there is no route to tell the story on.';
  const missing = story.missing_slots.map((slot) => (slot === 'start_group' ? 'start group photo' : 'end group photo'));
  if (missing.length) return `Waiting for the hub coordinator to upload the ${missing.join(' and the ')}.`;
  return null;
}

/** "Story map": opens once the compulsory photos are uploaded and the run has a GPS track. */
function StoryMapButton({runId}: {runId: number}) {
  const [story, setStory] = useState<RunStoryOut | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    setStory(null);
    setFailed(false);
    apiFetch<RunStoryOut>(RUNS.story(runId), {signal: abort.signal})
      .then(setStory)
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [runId]);

  const blocker = story?.ready ? null : storyBlocker(story, failed);
  if (!blocker) {
    return (
      <Link href={{pathname: '/data/story', query: {run: String(runId)}}} className={BUTTON}>
        <BookOpen size={16} aria-hidden />
        Story map
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-disabled="true"
      title={blocker}
      aria-label={`Story map (unavailable): ${blocker}`}
      onClick={(event) => event.preventDefault()}
      className={cn(BUTTON, 'cursor-not-allowed opacity-50 hover:border-navy/12 hover:bg-white')}
    >
      {story || failed ? <BookOpen size={16} aria-hidden /> : <Loader2 size={16} className="animate-spin" aria-hidden />}
      Story map
    </button>
  );
}

export function RunHeader({
  kind = 'run',
  run,
  hubLabel,
  projectName,
  overview,
  canReport,
  canStoryMap = false,
  canDownload,
  downloading,
  downloadMessage,
  onDownload,
}: Props) {
  const [shareOpen, setShareOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const shareRef = useDismiss(shareOpen, () => setShareOpen(false));
  const downloadRef = useDismiss(downloadOpen, () => setDownloadOpen(false));

  const [shareUrl, setShareUrl] = useState('');
  useEffect(() => {
    setShareUrl(`${window.location.origin}${window.location.pathname}?${kind}=${run.id}`);
    setCopied(false);
  }, [kind, run.id]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const date = formatLongDate(run.date);
  const start = hhmm(run.startingTime);
  const first = hhmm(overview?.firstTime);
  const last = hhmm(overview?.lastTime);
  const timeText = [start ? `Starts ${start}` : null, first && last ? `data ${first}–${last}` : null]
    .filter(Boolean)
    .join(' · ');
  const place = placeLabel(run.startingAddress, run.city);
  const distance = run.distanceKm != null && run.distanceKm > 0 ? `${run.distanceKm.toFixed(1)} km` : null;
  const people = run.participants != null ? `${run.participants} Cityzen${run.participants === 1 ? '' : 's'}` : null;
  const shareText = `${run.name} · air quality data from Cityzens`;

  const meta = [
    date ? {icon: CalendarDays, text: date} : null,
    timeText ? {icon: Clock, text: timeText} : null,
    place ? {icon: MapPin, text: place} : null,
    distance ? {icon: Route, text: distance} : null,
    people ? {icon: UsersRound, text: people} : null,
  ].filter(Boolean) as Array<{icon: typeof CalendarDays; text: string}>;

  const loginHref = `/login?next=${encodeURIComponent(`/data?${kind}=${run.id}`)}`;

  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-navy/10 bg-white px-4 py-3 md:px-6">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">
          {hubLabel}
          {projectName && run.projectId != null ? (
            <>
              {' · '}
              <Link href={`/projects/${run.projectId}`} className="text-orange hover:text-navy">
                {projectName}
              </Link>
            </>
          ) : null}
        </p>
        <h1 className="truncate font-['Space_Grotesk',sans-serif] text-lg font-semibold leading-tight tracking-tight text-navy md:text-[22px]">
          {run.name}
        </h1>
        {meta.length ? (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-navy/60">
            {meta.map(({icon: Icon, text}) => (
              <li key={text} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Icon size={14} className="text-orange" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2.5" data-tour="portal-actions">
        {canReport ? (
          <Link href={{pathname: '/dashboard/report', query: {run: String(run.id)}}} className={BUTTON}>
            <FileText size={16} aria-hidden />
            View report
          </Link>
        ) : null}
        {canStoryMap && kind === 'run' ? <StoryMapButton runId={run.id} /> : null}

        <div ref={shareRef} className="relative">
          <button
            type="button"
            className={BUTTON}
            aria-expanded={shareOpen}
            aria-haspopup="dialog"
            onClick={() => {
              setShareOpen((open) => !open);
              setDownloadOpen(false);
            }}
          >
            <Share2 size={16} aria-hidden />
            Share
          </button>
          {shareOpen ? (
            <div
              role="dialog"
              aria-label={`Share this ${kind}`}
              className="absolute right-0 top-12 z-[1100] flex w-[min(320px,calc(100vw-2rem))] flex-col gap-2.5 rounded-2xl bg-white p-3.5 shadow-[0_16px_40px_rgba(1,19,67,0.2)]"
            >
              <span className="text-xs font-semibold text-navy/55">Link to this {kind} in the data portal</span>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  aria-label={`${kind === 'run' ? 'Run' : 'Session'} link`}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-navy/12 px-3 text-[13px] text-navy outline-none focus:border-orange/40"
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-orange px-3 text-sm font-semibold text-white transition hover:bg-orange/90"
                >
                  {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(BUTTON, 'h-9 justify-center px-2 text-[13px]')}
                >
                  WhatsApp
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(BUTTON, 'h-9 justify-center px-2 text-[13px]')}
                >
                  X
                </a>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(BUTTON, 'h-9 justify-center px-2 text-[13px]')}
                >
                  LinkedIn
                </a>
              </div>
            </div>
          ) : null}
        </div>

        {canDownload ? (
          <div ref={downloadRef} className="relative">
            <button
              type="button"
              aria-expanded={downloadOpen}
              aria-haspopup="menu"
              disabled={downloading !== null}
              onClick={() => {
                setDownloadOpen((open) => !open);
                setShareOpen(false);
              }}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-orange px-3.5 text-sm font-semibold text-white transition hover:bg-orange/90 disabled:cursor-wait disabled:opacity-80"
            >
              {downloading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />}
              {downloading ? 'Preparing…' : 'Download'}
              <ChevronDown size={14} aria-hidden />
            </button>
            {downloadOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-12 z-[1100] flex w-[min(300px,calc(100vw-2rem))] flex-col gap-0.5 rounded-2xl bg-white p-2 shadow-[0_16px_40px_rgba(1,19,67,0.2)]"
              >
                {(
                  [
                    {kind: 'readings', title: 'AirBeam readings', detail: 'CSV · PM1, PM2.5, PM10, location, time', count: overview?.readings ? `${overview.readings.toLocaleString('en-GB')} rows` : null},
                    {kind: 'observations', title: 'Observations', detail: 'CSV · Cityzens app', count: null},
                    {kind: 'heat', title: 'Heat readings', detail: 'CSV · temperature, humidity (if measured)', count: null},
                    {kind: 'all', title: 'All files', detail: 'Every CSV above', count: null},
                  ] as Array<{kind: DownloadKind; title: string; detail: string; count: string | null}>
                )
                  // A single session has readings only (no observations or heat).
                  .filter((item) => kind === 'run' || item.kind === 'readings')
                  .map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDownloadOpen(false);
                      onDownload(item.kind);
                    }}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-navy transition hover:bg-[#f4f7fb]',
                      item.kind === 'all' && 'mt-1 border-t border-navy/8 pt-3',
                    )}
                  >
                    <span className="flex flex-col">
                      <span className="font-semibold">{item.title}</span>
                      <span className="text-xs text-navy/50">{item.detail}</span>
                    </span>
                    {item.count ? <span className="shrink-0 text-xs text-navy/50">{item.count}</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <Link href={loginHref} className={BUTTON}>
            <Download size={16} aria-hidden />
            Sign in to download
          </Link>
        )}
      </div>

      {downloadMessage ? (
        <p role="status" className="w-full text-xs text-navy/60">
          {downloadMessage}
        </p>
      ) : null}
    </header>
  );
}
