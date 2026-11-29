'use client';

/* The Scoping view's right-hand panel for one Cityzens app (Spotteron)
   observation picked on the map: photos, what was noted on the positive and
   negative side, voice notes, the run it was logged on, and the nearest open
   sensor. Who spotted it is left out: the data portal is public. */

import {useEffect, useMemo, useState} from 'react';
import {Link} from '@/i18n/navigation';
import {pm25Band} from '@/lib/aqi';
import {OBSERVATION_COLORS} from '@/lib/observation-icons';
import {
  fetchObservationDetail,
  nearestSensor,
  NETWORK_LABEL,
  type ObservationGroup,
  type ObservationSide,
  type ScopingObservationDetail,
  type SensorStats,
} from '@/lib/scoping';
import {cn} from '@/lib/utils';

const H3 = "font-['Space_Grotesk',sans-serif] text-[12.5px] font-semibold text-navy";

const OBSERVATION_TYPE: Record<string, string> = {
  'urbanbetter hub activity': 'UrbanBetter hub activity',
  'self-organised activity': 'Self-organised activity',
  'part of project / event': 'Part of a project or event',
};

type Load = {status: 'loading'} | {status: 'error'} | {status: 'ready'; data: ScopingObservationDetail};

function spottedLabel(value: string | null) {
  if (!value) return null;
  // Spotteron times carry no offset: show the clock time as recorded.
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
}

function distanceLabel(metres: number) {
  return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km`;
}

function Side({group, side}: {group: ObservationGroup; side: ObservationSide}) {
  if (!side.features.length && !side.aspects.length && !side.note) return null;
  const color = OBSERVATION_COLORS[group];
  return (
    <div className="border-b border-[#dfe5ee] px-3.5 py-3">
      <h3 className={cn(H3, 'flex items-center gap-2')}>
        <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{background: color}} />
        {group === 'positive' ? 'What was positive' : 'What was negative'}
      </h3>
      {side.features.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {side.features.map((feature) => (
            <span key={feature} className="rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white" style={{background: color}}>
              {feature}
            </span>
          ))}
        </div>
      ) : null}
      {side.aspects.length ? (
        <div className="mt-2.5">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/45">Aspects noted</p>
          <div className="flex flex-wrap gap-1.5">
            {side.aspects.map((aspect) => (
              <span key={aspect} className="rounded-full border px-2.5 py-1 text-[11.5px] text-navy" style={{borderColor: color}}>
                {aspect}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {side.note ? (
        <blockquote className="mt-2.5 border-l-[3px] pl-2.5 text-[12.5px] leading-snug text-navy" style={{borderColor: color}}>
          {side.note}
        </blockquote>
      ) : null}
    </div>
  );
}

function Photos({photos}: {photos: string[]}) {
  const [index, setIndex] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const shown = photos.filter((url) => !broken.has(url));
  if (!shown.length) return null;
  const current = shown[Math.min(index, shown.length - 1)];
  const markBroken = (url: string) => setBroken((cur) => new Set(cur).add(url));
  return (
    <div className="border-b border-[#dfe5ee] bg-[#f4f7fb]">
      <a href={current} target="_blank" rel="noreferrer" title="Open the full photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- Spotteron media, not optimisable by next/image */}
        <img src={current} alt="Photo taken with the observation" onError={() => markBroken(current)} className="block h-56 w-full object-cover" />
      </a>
      {shown.length > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto px-3.5 py-2">
          {shown.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Photo ${i + 1} of ${shown.length}`}
              aria-pressed={url === current}
              className={cn('h-12 w-12 shrink-0 overflow-hidden rounded-md', url === current ? 'ring-2 ring-orange' : 'opacity-75 hover:opacity-100')}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" onError={() => markBroken(url)} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ObservationPanel({
  observationId,
  stats,
  periodLabel,
  backTo,
  onBack,
  onSelectSensor,
}: {
  observationId: number;
  /** The sensors on the map, for the nearest one. */
  stats: SensorStats[];
  periodLabel: string | undefined;
  /** Name of the sensor the panel goes back to, if one was open. */
  backTo: string | null;
  onBack: () => void;
  onSelectSensor: (id: string) => void;
}) {
  const [load, setLoad] = useState<Load>({status: 'loading'});
  useEffect(() => {
    const abort = new AbortController();
    setLoad({status: 'loading'});
    fetchObservationDetail(observationId, abort.signal)
      .then((data) => setLoad({status: 'ready', data}))
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        console.error('[scoping] could not load observation', observationId, error);
        setLoad({status: 'error'});
      });
    return () => abort.abort();
  }, [observationId]);

  const data = load.status === 'ready' ? load.data : null;
  const nearest = useMemo(() => (data ? nearestSensor(data.lat, data.lon, stats) : null), [data, stats]);
  const kind: ObservationGroup = data && data.negative.features.length ? 'negative' : 'positive';
  const title = data ? [...data.negative.features, ...data.positive.features].slice(0, 3).join(' · ') || 'Observation' : 'Observation';

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
      <div className="border-b border-[#dfe5ee] px-3.5 py-3">
        <button type="button" onClick={onBack} className="mb-2 text-[11.5px] font-semibold text-navy/60 hover:text-navy">
          ← Back to {backTo ?? 'the sensors'}
        </button>
        <div className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{background: data ? OBSERVATION_COLORS[kind] : '#aab6c6'}} />
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-navy/50">Cityzens app observation</span>
        </div>
        <h2 className="mt-1.5 font-['Space_Grotesk',sans-serif] text-lg font-bold leading-tight text-navy">{title}</h2>
        {data ? (
          <p className="mt-0.5 text-[11px] text-navy/55">
            {[spottedLabel(data.spotted_at), data.observation_type ? OBSERVATION_TYPE[data.observation_type] ?? data.observation_type : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
      </div>

      {load.status === 'loading' ? (
        <p className="m-3.5 rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">Loading the observation…</p>
      ) : load.status === 'error' || !data ? (
        <p className="m-3.5 rounded-xl bg-[#f4f7fb] p-3 text-xs text-navy/60">This observation could not be loaded. Try again in a minute.</p>
      ) : (
        <>
          <Photos photos={data.photos} />
          <Side group="negative" side={data.negative} />
          <Side group="positive" side={data.positive} />

          {data.description ? (
            <div className="border-b border-[#dfe5ee] px-3.5 py-3">
              <h3 className={H3}>Description</h3>
              <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-snug text-navy">{data.description}</p>
            </div>
          ) : null}

          {data.voice_notes.length ? (
            <div className="border-b border-[#dfe5ee] px-3.5 py-3">
              <h3 className={H3}>Voice notes</h3>
              <div className="mt-2 space-y-2">
                {data.voice_notes.map((url, i) => (
                  <audio key={url} controls preload="none" src={url} className="w-full" aria-label={`Voice note ${i + 1}`} />
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-2 px-3.5 py-3">
            {nearest ? (
              <div className="rounded-[10px] bg-[#f4f7fb] px-3 py-2.5 text-xs leading-snug text-navy">
                <p>
                  <strong>Nearest open sensor:</strong> {nearest.stats.sensor.name} ({NETWORK_LABEL[nearest.stats.sensor.network].name}),{' '}
                  {distanceLabel(nearest.metres)} away
                  {nearest.stats.avg != null ? (
                    <>
                      {' '}· average PM2.5{' '}
                      <strong style={{color: pm25Band(nearest.stats.avg).text}}>{nearest.stats.avg} µg/m³</strong>
                      {periodLabel ? `, ${periodLabel}` : ''}
                    </>
                  ) : null}
                  .
                </p>
                <button type="button" onClick={() => onSelectSensor(nearest.stats.sensor.id)} className="mt-1.5 font-semibold text-orange hover:underline">
                  Open this sensor
                </button>
              </div>
            ) : null}
            {data.run ? (
              <Link
                href={`/run_experience/${data.run.public_slug}`}
                className="flex h-10 items-center justify-center rounded-xl border border-navy/15 text-sm font-semibold text-navy transition hover:border-orange hover:text-orange"
              >
                Logged on {data.run.name ?? 'a Cityzens run'}
                {data.run.date ? ` · ${new Date(`${data.run.date}T00:00:00`).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'})}` : ''}
              </Link>
            ) : null}
            <p className="text-[10px] text-navy/50">Data: Cityzens app (Spotteron). Photos and notes as submitted by Cityzens.</p>
          </div>
        </>
      )}
    </section>
  );
}
