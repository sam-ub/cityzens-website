'use client';

import {useCallback, useEffect, useRef, useState, type MouseEvent} from 'react';
import {apiFetch, isApiError, TRAINING_REFLECTIONS} from '@/lib/api';

/* Shared Reflections: participants tap a wheel of twelve statements (0 at the
   centre, 10 at the edge) and answer two written questions. No login: each
   browser keeps a random id so a person can come back and change their answer.
   Everyone sees the scores (their own, everyone else's, the group average);
   only admins see the written answers. */

type Scores = Record<string, number>;
type Summary = {
  count: number;
  averages: Record<string, number>;
  others: Scores[];
  mine: {scores: Scores; stood_out: string | null; healthier: string | null} | null;
};
type Reflection = {
  id: number;
  scores: Scores;
  stood_out: string | null;
  healthier: string | null;
  updated_at: string;
};

const NAVY = '#011343';
const ORANGE = '#F3722E';
const CYAN = '#25A9E0';
const CREAM = '#EBF0DE';

const QUADS = [
  {title: 'On clean air & health…', color: ORANGE, a0: 180, items: ['I understand the risks', 'I want to act', 'I plan to act']},
  {title: 'I learned something…', color: NAVY, a0: 270, items: ['New', 'Useful', 'Surprising']},
  {title: 'I felt…', color: ORANGE, a0: 0, items: ['Hopeful', 'Energised', 'Heard']},
  {title: 'I connected to…', color: NAVY, a0: 90, items: ['New people', 'A larger movement', 'Decisions in my city']},
];
// Keys match the backend's s0..s11, in this order.
const SPOKES = QUADS.flatMap((quad, qi) =>
  quad.items.map((label, k) => ({
    key: `s${qi * 3 + k}`,
    label,
    a: quad.a0 + (90 * (k + 0.5)) / 3,
    aStart: quad.a0 + (90 * k) / 3,
  })),
);

const R0 = 28;
const R10 = 150;
const RB = 168;
const BW = 16;
const TEXT_MAX = 1500;
const CLIENT_KEY = 'cityzens.reflections.client';
const REFRESH_MS = 15_000;

const P = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
};
const rOf = (v: number) => R0 + ((R10 - R0) * v) / 10;

function clientId(): string {
  const fresh = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  try {
    const stored = window.localStorage.getItem(CLIENT_KEY);
    if (stored && /^[A-Za-z0-9-]{16,64}$/.test(stored)) return stored;
    const id = fresh();
    window.localStorage.setItem(CLIENT_KEY, id);
    return id;
  } catch {
    return fresh();
  }
}

function messageFrom(error: unknown) {
  return isApiError(error) ? error.message : 'Couldn’t reach the server. Please try again.';
}

function Wheel({
  mine,
  summary,
  showAll,
  onPick,
}: {
  mine: Scores;
  summary: Summary | null;
  showAll: boolean;
  onPick: (key: string, value: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  function handleClick(event: MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    const r = Math.hypot(point.x, point.y);
    if (r > R10 + 10) return;
    const angle = ((Math.atan2(point.y, point.x) * 180) / Math.PI + 360) % 360;
    let best = SPOKES[0];
    let bestDistance = Infinity;
    for (const spoke of SPOKES) {
      const diff = Math.abs(angle - (((spoke.a % 360) + 360) % 360));
      const distance = Math.min(diff, 360 - diff);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = spoke;
      }
    }
    onPick(best.key, Math.max(0, Math.min(10, Math.round(((r - R0) / (R10 - R0)) * 10))));
  }

  return (
    <svg
      ref={svgRef}
      viewBox="-200 -200 400 400"
      role="img"
      aria-label="Shared Reflections wheel. Use the sliders to answer with a keyboard."
      onClick={handleClick}
      className="block h-auto w-full cursor-crosshair touch-manipulation select-none"
    >
      <circle r={R10} fill="none" stroke={NAVY} strokeWidth={1.2} />
      <circle r={rOf(5)} fill="none" stroke={NAVY} strokeWidth={0.7} strokeDasharray="3 3" />

      {QUADS.map((quad, qi) => {
        const a1 = quad.a0 + 90;
        const ri = RB - BW / 2;
        const ro = RB + BW / 2;
        const [x1, y1] = P(quad.a0 + 2, ro);
        const [x2, y2] = P(a1 - 2, ro);
        const [x3, y3] = P(a1 - 2, ri);
        const [x4, y4] = P(quad.a0 + 2, ri);
        // Labels on the lower half run the other way so they read upright.
        const mid = (quad.a0 + 45) % 360;
        const flip = mid > 0 && mid < 180;
        const rr = flip ? RB + 5 : RB - 3.5;
        const [sx, sy] = flip ? P(a1 - 4, rr) : P(quad.a0 + 4, rr);
        const [ex, ey] = flip ? P(quad.a0 + 4, rr) : P(a1 - 4, rr);
        const [dx, dy] = P(quad.a0, RB + BW / 2 + 3);
        return (
          <g key={quad.title}>
            <path d={`M${x1},${y1} A${ro},${ro} 0 0 1 ${x2},${y2} L${x3},${y3} A${ri},${ri} 0 0 0 ${x4},${y4}Z`} fill={quad.color} />
            <path id={`reflect-arc-${qi}`} d={`M${sx},${sy} A${rr},${rr} 0 0 ${flip ? 0 : 1} ${ex},${ey}`} fill="none" />
            <text fontSize={10.5} fontWeight={800} fill="#fff" letterSpacing={0.4}>
              <textPath href={`#reflect-arc-${qi}`} startOffset="50%" textAnchor="middle">
                {quad.title}
              </textPath>
            </text>
            <line x1={0} y1={0} x2={dx} y2={dy} stroke={NAVY} strokeWidth={1.2} />
          </g>
        );
      })}

      {SPOKES.map((spoke, i) => {
        const [lx, ly] = P(spoke.aStart, R10);
        const [tx, ty] = P(spoke.a, R10 - 5);
        const n = ((spoke.a % 360) + 360) % 360;
        const left = n > 90 && n < 270;
        return (
          <g key={spoke.key}>
            {i % 3 ? <line x1={0} y1={0} x2={lx} y2={ly} stroke={NAVY} strokeWidth={0.5} strokeDasharray="2 2" opacity={0.7} /> : null}
            <text
              x={tx}
              y={ty}
              fontSize={7.4}
              fontWeight={700}
              fontStyle="italic"
              fill={NAVY}
              textAnchor={left ? 'start' : 'end'}
              dominantBaseline="middle"
              transform={`rotate(${left ? spoke.a + 180 : spoke.a} ${tx} ${ty})`}
            >
              {spoke.label}
            </text>
          </g>
        );
      })}

      <circle r={R0} fill={CREAM} stroke={NAVY} strokeWidth={1} />
      <text y={-2} fontSize={8} fontWeight={800} fill={NAVY} textAnchor="middle">
        Shared
      </text>
      <text y={8} fontSize={8} fontWeight={800} fill={NAVY} textAnchor="middle">
        Reflections
      </text>
      {([['0', R0], ['5', rOf(5)], ['10', R10]] as const).map(([label, r]) => (
        <text key={label} x={2} y={-r + 7} fontSize={6} fill="#5F7EA6">
          {label}
        </text>
      ))}

      {showAll
        ? summary?.others.flatMap((scores, j) =>
            SPOKES.filter((spoke) => typeof scores[spoke.key] === 'number').map((spoke) => {
              // A small fixed spread so people with the same score don't hide each other.
              const jitter = (((j * 37) % 9) - 4) * 0.54;
              const [x, y] = P(spoke.a + jitter, rOf(scores[spoke.key]));
              return <circle key={`${j}-${spoke.key}`} cx={x} cy={y} r={3.2} fill={CYAN} opacity={0.45} />;
            }),
          )
        : null}

      {SPOKES.map((spoke) => {
        const avg = summary?.averages[spoke.key];
        if (typeof avg !== 'number') return null;
        const [x, y] = P(spoke.a, rOf(avg));
        return <circle key={`avg-${spoke.key}`} cx={x} cy={y} r={5.5} fill="none" stroke={NAVY} strokeWidth={1.6} />;
      })}

      {SPOKES.map((spoke) => {
        const value = mine[spoke.key];
        if (typeof value !== 'number') return null;
        const [x, y] = P(spoke.a, rOf(value));
        return <circle key={`mine-${spoke.key}`} cx={x} cy={y} r={6} fill={ORANGE} stroke="#fff" strokeWidth={1.6} />;
      })}
    </svg>
  );
}

function AdminResults({summary, refreshKey}: {summary: Summary | null; refreshKey: number}) {
  const [rows, setRows] = useState<Reflection[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    apiFetch<Reflection[]>(TRAINING_REFLECTIONS.root, {signal: abort.signal})
      .then((data) => {
        setRows(data);
        setError('');
      })
      .catch((caught) => {
        if (!abort.signal.aborted) setError(messageFrom(caught));
      });
    return () => abort.abort();
  }, [refreshKey]);

  const written = (rows ?? []).filter((row) => row.stood_out || row.healthier);

  return (
    <section className="mx-auto max-w-[1180px] px-4 pb-12">
      <div className="rounded-2xl border border-navy/10 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-navy">Results summary</h2>
          <p className="text-xs text-navy/50">Only admins can see this section.</p>
        </div>

        <div className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {QUADS.map((quad, qi) => (
            <div key={quad.title}>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-orange">{quad.title}</h3>
              <ul className="flex flex-col gap-2">
                {quad.items.map((label, k) => {
                  const key = `s${qi * 3 + k}`;
                  const avg = summary?.averages[key];
                  const answered = (rows ?? []).filter((row) => typeof row.scores[key] === 'number').length;
                  return (
                    <li key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_3.5rem] items-center gap-3 text-sm">
                      <span className="font-medium text-navy">{label}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-navy/[0.06]">
                        <span className="block h-full rounded-full bg-orange" style={{width: `${((avg ?? 0) / 10) * 100}%`}} />
                      </span>
                      <span className="text-right tabular-nums text-navy/70" title={`${answered} answered`}>
                        {typeof avg === 'number' ? avg.toFixed(1) : '–'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <h3 className="mt-8 text-base font-bold text-navy">
          Written reflections {rows ? <span className="font-normal text-navy/50">({written.length})</span> : null}
        </h3>
        {error ? <p className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        {!rows && !error ? <p className="mt-2 text-sm text-navy/50">Loading…</p> : null}
        {rows && !written.length ? <p className="mt-2 text-sm text-navy/50">No written reflections yet.</p> : null}
        <ul className="mt-3 flex flex-col gap-3">
          {written.map((row) => (
            <li key={row.id} className="rounded-xl bg-[#F6F4EC] p-4 text-sm text-navy">
              {row.stood_out ? (
                <>
                  <p className="text-xs font-semibold text-navy/50">What stood out</p>
                  <p className="mb-2 whitespace-pre-wrap">{row.stood_out}</p>
                </>
              ) : null}
              {row.healthier ? (
                <>
                  <p className="text-xs font-semibold text-navy/50">What would make places healthier</p>
                  <p className="whitespace-pre-wrap">{row.healthier}</p>
                </>
              ) : null}
              <p className="mt-2 text-[11px] text-navy/40">{new Date(row.updated_at).toLocaleString()}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ReflectionsWheel({isAdmin}: {isAdmin: boolean}) {
  const [id, setId] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mine, setMine] = useState<Scores>({});
  const [stoodOut, setStoodOut] = useState('');
  const [healthier, setHealthier] = useState('');
  const [showAll, setShowAll] = useState(true);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  // Once the person touches anything, a refresh must not overwrite it.
  const dirty = useRef(false);

  useEffect(() => setId(clientId()), []);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!id) return;
      try {
        const next = await apiFetch<Summary>(`${TRAINING_REFLECTIONS.summary}?client_id=${encodeURIComponent(id)}`, {signal});
        setSummary(next);
        setLoadError(false);
        if (next.mine && !dirty.current) {
          setMine(next.mine.scores);
          setStoodOut(next.mine.stood_out ?? '');
          setHealthier(next.mine.healthier ?? '');
        }
      } catch {
        if (!signal?.aborted) setLoadError(true);
      }
    },
    [id],
  );

  // Load, then keep the wheel live while people fill it in together.
  useEffect(() => {
    const abort = new AbortController();
    void load(abort.signal);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(abort.signal);
    }, REFRESH_MS);
    return () => {
      abort.abort();
      window.clearInterval(timer);
    };
  }, [load]);

  function pick(key: string, value: number) {
    dirty.current = true;
    setMine((current) => ({...current, [key]: value}));
    setStatus('');
  }

  async function save() {
    if (!id || saving) return;
    setSaving(true);
    setStatus('Saving…');
    try {
      const next = await apiFetch<Summary>(TRAINING_REFLECTIONS.root, {
        method: 'PUT',
        body: {client_id: id, scores: mine, stood_out: stoodOut.trim() || null, healthier: healthier.trim() || null},
      });
      setSummary(next);
      dirty.current = false;
      setSavedCount((n) => n + 1);
      setStatus('Saved. Thank you for sharing your reflection.');
    } catch (caught) {
      setStatus(messageFrom(caught));
    } finally {
      setSaving(false);
    }
  }

  function clear() {
    dirty.current = true;
    setMine({});
    setStatus('Cleared. Save to update your shared answers.');
  }

  const countLabel = loadError
    ? 'Reflections unavailable'
    : summary
      ? summary.count === 1
        ? '1 reflection shared'
        : `${summary.count} reflections shared`
      : 'Loading reflections…';

  return (
    <div className="min-h-dvh bg-[#F7F8FB] text-navy">
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 pb-6 pt-7">
          <div>
            <p className="flex items-center gap-2 text-[15px] font-bold tracking-wide opacity-95">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden>
                <circle cx="12" cy="12" r="10.5" fill="none" stroke="#fff" strokeWidth="2" />
                <circle cx="12" cy="12" r="5" fill="#fff" />
              </svg>
              UrbanBetter
            </p>
            <h1 className="mb-1 mt-1.5 text-[clamp(28px,4.4vw,42px)] font-extrabold leading-tight">Shared Reflections</h1>
            <p className="max-w-[60ch] text-ink-soft">
              Tell us how today shaped the way you think, feel and act for healthier, more climate-resilient cities.
            </p>
          </div>
          <p className="whitespace-nowrap rounded-full bg-orange px-4 py-2 text-sm font-bold tabular-nums" aria-live="polite">
            {countLabel}
          </p>
        </div>
        <div className="grid h-[5px] grid-cols-[110fr_80fr_70fr_160fr]" aria-hidden>
          <span className="bg-cyan" />
          <span className="bg-orange" />
          <span className="bg-ivory" />
          <span className="bg-cyan" />
        </div>
      </header>

      <main className="mx-auto grid max-w-[1180px] items-start gap-8 px-4 pb-10 pt-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section>
          <p className="mb-2.5 text-sm text-ink-body">
            Tap the wheel to mark how much you agree with each statement. <b className="text-navy">0 = not at all</b> (centre),{' '}
            <b className="text-navy">10 = completely</b> (outer edge).
          </p>
          <Wheel mine={mine} summary={summary} showAll={showAll} onPick={pick} />
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-ink-body">
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-[11px] w-[11px] rounded-full bg-orange" /> Your answer
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-[11px] w-[11px] rounded-full bg-cyan opacity-55" /> Everyone else
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-[11px] w-[11px] rounded-full border-2 border-navy" /> Group average
            </span>
            <label className="ml-auto flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} className="accent-orange" />
              Show everyone&apos;s answers
            </label>
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-5">
          {QUADS.map((quad, qi) => (
            <div key={quad.title}>
              <h3 className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-orange">{quad.title}</h3>
              {quad.items.map((label, k) => {
                const key = `s${qi * 3 + k}`;
                const value = mine[key];
                return (
                  <div key={key} className="grid grid-cols-[minmax(0,1fr)_120px_30px] items-center gap-2.5 border-b border-navy/10 py-1.5">
                    <label htmlFor={`reflect-${key}`} className="text-sm font-semibold">
                      {label}
                    </label>
                    <input
                      id={`reflect-${key}`}
                      type="range"
                      min={0}
                      max={10}
                      step={1}
                      value={value ?? 0}
                      onChange={(event) => pick(key, Number(event.target.value))}
                      className="w-full accent-orange"
                    />
                    <output htmlFor={`reflect-${key}`} className={`text-right font-bold tabular-nums ${typeof value === 'number' ? 'text-orange' : 'text-ink-dim'}`}>
                      {typeof value === 'number' ? value : '–'}
                    </output>
                  </div>
                );
              })}
            </div>
          ))}

          <div className="flex flex-col gap-2.5 rounded-xl bg-[#F6F4EC] p-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-orange">Your reflection</h3>
            <label htmlFor="reflect-q1" className="text-sm font-bold">
              Look back at your answers. What stood out most for you today, and why?
            </label>
            <textarea
              id="reflect-q1"
              value={stoodOut}
              maxLength={TEXT_MAX}
              onChange={(event) => {
                dirty.current = true;
                setStoodOut(event.target.value);
              }}
              className="min-h-[78px] w-full resize-y rounded-lg border border-navy/15 bg-white p-2.5 text-sm outline-none focus:border-cyan"
            />
            <label htmlFor="reflect-q2" className="text-sm font-bold">
              From your own experience, what would make the places where you live, move and work healthier, and who needs to act on it?
            </label>
            <textarea
              id="reflect-q2"
              value={healthier}
              maxLength={TEXT_MAX}
              onChange={(event) => {
                dirty.current = true;
                setHealthier(event.target.value);
              }}
              className="min-h-[78px] w-full resize-y rounded-lg border border-navy/15 bg-white p-2.5 text-sm outline-none focus:border-cyan"
            />
            <p className="text-xs text-ink-dim">Your written answers are only seen by the UrbanBetter team.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!id || saving}
              className="rounded-full bg-orange px-5 py-2.5 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save my reflection'}
            </button>
            <button type="button" onClick={clear} className="rounded-full border border-navy/15 px-5 py-2.5 font-bold text-navy">
              Clear my answers
            </button>
            <span className="text-[13px] text-ink-body" aria-live="polite">
              {status}
            </span>
          </div>
        </section>
      </main>

      {isAdmin ? <AdminResults summary={summary} refreshKey={savedCount} /> : null}

      <footer className="bg-navy text-white">
        <div className="mx-auto flex max-w-[1180px] flex-wrap justify-between gap-2 px-4 py-3.5 text-[13px] font-semibold">
          <span>#Cityzens4CleanAir</span>
          <span>urbanbetter.science</span>
        </div>
      </footer>
    </div>
  );
}
