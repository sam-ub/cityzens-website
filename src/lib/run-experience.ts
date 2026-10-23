/**
 * Data for the public run experience page (`/run_experience/[slug]`).
 *
 * Everything here is read without a session: the published run list, and the
 * run's readings and street observations. The readings can run to tens of
 * thousands of rows, so they are boiled down on the server into a small
 * summary (averages, the peak, a thinned-out route) and cached.
 */
import {unstable_cache} from 'next/cache';
import {apiFetch, RUNS} from '@/lib/api';
import type {ObservationOut, RunOut} from '@/lib/api';
import {orderPublicRuns, toPublicRun, todayUtcIso} from '@/lib/public-runs';
import type {PublicRun} from '@/lib/public-runs';
import {fetchAllRunObservations, fetchAllRunReadings} from '@/lib/runs/run-data';
import {BASEMAP_TILE_URL} from '@/lib/maps/basemap';
import {getPublicProjects} from '@/lib/public-projects';

const SPOTTERON_MEDIA_BASE = 'https://dl.spotteron.com/m/s/';
const SUMMARY_TTL_SECONDS = 600;
/** Size of the route drawing's coordinate space. */
export const ROUTE_W = 832;
export const ROUTE_H = 520;
const ROUTE_PAD = 56;
const MAX_DOTS = 320;
const MAX_LINE_POINTS = 160;
/** Street map under the route: OpenStreetMap's standard tiles (see src/lib/maps/basemap.ts). */
const TILE_URL = BASEMAP_TILE_URL;
const MAX_TILE_ZOOM = 18;

export type RunPhotoTag = {label: string; tone: 'good' | 'bad'};

export type RunPhoto = {
  id: string;
  src: string;
  note: string;
  tags: RunPhotoTag[];
  /** `HH:MM` the photo was logged, when known. */
  time: string | null;
  /** `leader` photos (uploaded by the run leader) lead the wall once the backend supports them. */
  source: 'leader' | 'observation';
};

export type TagBar = {label: string; count: number; pct: number};

export type RoutePoint = {x: number; y: number};
/** One OpenStreetMap tile behind the route, placed in the route drawing's coordinate space. */
export type RouteTile = {key: string; url: string; x: number; y: number; size: number};
export type RouteDot = RoutePoint & {level: 0 | 1 | 2 | 3};

export type RunAir = {
  avg: number;
  max: number;
  min: number;
  readings: number;
  sensors: number;
  durationMin: number | null;
  band: string | null;
  peakTime: string | null;
  line: RoutePoint[];
  dots: RouteDot[];
  /** Street map tiles that sit under the route (empty when the route has no GPS fixes). */
  tiles: RouteTile[];
  start: RoutePoint | null;
  finish: RoutePoint | null;
  peak: RoutePoint | null;
};

export type RunExperienceData = {
  run: PublicRun;
  hubName: string | null;
  /** Where the run met, as the organiser typed it. */
  startingAddress: string | null;
  /** The project the run belongs to, when it is a published project. */
  project: {name: string; slug: string} | null;
  place: string | null;
  tools: string[];
  air: RunAir | null;
  photos: RunPhoto[];
  observationCount: number;
  positive: TagBar[];
  negative: TagBar[];
  moreRuns: PublicRun[];
};

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word))
    .join(' ');
}

/** Postgres array literal (`{Traffic,"Waste management"}`) to a list of tags. */
function parsePgTextArray(value: string | null | undefined): string[] {
  if (!value) return [];
  let inner = value.trim();
  if (inner.startsWith('{') && inner.endsWith('}')) inner = inner.slice(1, -1);
  if (!inner) return [];

  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (quoted) {
      if (c === '\\' && i + 1 < inner.length) field += inner[++i];
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(field);
      field = '';
    } else field += c;
  }
  out.push(field);
  return out.map((tag) => tag.trim()).filter(Boolean);
}

function spotteronImageUrl(path: string | null | undefined): string {
  const value = (path || '').trim();
  if (!value) return '';
  if (/^https?:/i.test(value)) return value;
  return `${SPOTTERON_MEDIA_BASE}${value.replace(/^\/+/, '')}`;
}

function clockOf(iso: string | null): string | null {
  if (!iso) return null;
  const match = /[T ](\d{2}:\d{2})/.exec(iso);
  return match ? match[1] : null;
}

function toBars(counts: Map<string, number>, limit = 5): TagBar[] {
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
  const max = rows[0]?.[1] ?? 0;
  return rows.map(([label, count]) => ({label, count, pct: max ? Math.round((count / max) * 100) : 0}));
}

function summariseObservations(observations: ObservationOut[]) {
  const photos: RunPhoto[] = [];
  const positive = new Map<string, number>();
  const negative = new Map<string, number>();

  for (const o of observations) {
    const good = [...new Set(parsePgTextArray(o.positive_features_spot).map(titleCase))];
    const bad = [...new Set(parsePgTextArray(o.negative_features_spot).map(titleCase))];
    for (const tag of good) positive.set(tag, (positive.get(tag) ?? 0) + 1);
    for (const tag of bad) negative.set(tag, (negative.get(tag) ?? 0) + 1);

    const src = spotteronImageUrl(o.image ?? o.images_path?.[0]);
    if (!src) continue;
    photos.push({
      id: `obs-${o.root_id}`,
      src,
      note: o.description?.trim() ?? '',
      tags: [
        ...bad.map((label) => ({label, tone: 'bad' as const})),
        ...good.map((label) => ({label, tone: 'good' as const})),
      ].slice(0, 3),
      time: clockOf(o.spotted_at),
      source: 'observation',
    });
  }

  // Photos that carry a note read best, so they lead; otherwise keep the order they were logged in.
  photos.sort((a, b) => Number(Boolean(b.note)) - Number(Boolean(a.note)));
  return {photos, positive: toBars(positive), negative: toBars(negative)};
}

type Pt = {lat: number; lon: number; pm: number; t: number; time: string; band: string | null};

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
}

function thin<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const step = items.length / max;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(items[Math.floor(i * step)]);
  out.push(items[items.length - 1]);
  return out;
}

async function loadAir(runId: number): Promise<RunAir | null> {
  const data = await fetchAllRunReadings(runId);
  const sessions: Pt[][] = [];
  for (const session of data.sessions) {
    const pts: Pt[] = [];
    for (const r of session.readings) {
      const pm = Number(r.pm2_5);
      if (r.pm2_5 === null || !Number.isFinite(pm) || pm <= 0) continue;
      pts.push({
        lat: Number(r.latitude),
        lon: Number(r.longitude),
        pm,
        t: Date.parse(r.time),
        time: r.time,
        band: r.pm2_5_airquality,
      });
    }
    if (pts.length) sessions.push(pts);
  }
  const all = sessions.flat();
  if (!all.length) return null;

  let sum = 0;
  let peak = all[0];
  let min = all[0].pm;
  const bands = new Map<string, number>();
  for (const p of all) {
    sum += p.pm;
    if (p.pm > peak.pm) peak = p;
    if (p.pm < min) min = p.pm;
    if (p.band) bands.set(p.band, (bands.get(p.band) ?? 0) + 1);
  }
  const band = [...bands.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  let durationMin: number | null = null;
  for (const pts of sessions) {
    const times = pts.map((p) => p.t).filter(Number.isFinite);
    if (times.length < 2) continue;
    const minutes = Math.round((Math.max(...times) - Math.min(...times)) / 60000);
    if (minutes > 0 && (durationMin === null || minutes > durationMin)) durationMin = minutes;
  }

  // Route drawing: only readings with a real GPS fix, with stray fixes trimmed off.
  const located = (p: Pt) =>
    Number.isFinite(p.lat) && Number.isFinite(p.lon) && (p.lat !== 0 || p.lon !== 0);
  const geo = all.filter(located);
  let line: RoutePoint[] = [];
  let dots: RouteDot[] = [];
  let start: RoutePoint | null = null;
  let finish: RoutePoint | null = null;
  let peakPoint: RoutePoint | null = null;
  const tiles: RouteTile[] = [];

  if (geo.length >= 2) {
    const lats = geo.map((p) => p.lat).sort((a, b) => a - b);
    const lons = geo.map((p) => p.lon).sort((a, b) => a - b);
    const latLo = quantile(lats, 0.01);
    const latHi = quantile(lats, 0.99);
    const lonLo = quantile(lons, 0.01);
    const lonHi = quantile(lons, 0.99);
    const inBox = (p: Pt) => p.lat >= latLo && p.lat <= latHi && p.lon >= lonLo && p.lon <= lonHi;

    // Web Mercator, so the route lines up with the street map tiles drawn under it.
    const mx = (lon: number) => ((lon + 180) / 360) * 256;
    const my = (lat: number) => {
      const r = (lat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(Math.PI / 4 + r / 2)) / Math.PI) / 2) * 256;
    };
    const x0 = mx(lonLo);
    const x1 = mx(lonHi);
    const y0 = my(latHi);
    const y1 = my(latLo);
    const spanX = Math.max(x1 - x0, 1e-9);
    const spanY = Math.max(y1 - y0, 1e-9);
    // Drawing units per zoom-0 pixel, capped so a very short route doesn't zoom past street level.
    const scale = Math.min((ROUTE_W - ROUTE_PAD * 2) / spanX, (ROUTE_H - ROUTE_PAD * 2) / spanY, 256 * 2 ** 18);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const project = (p: Pt): RoutePoint => ({
      x: Math.round(((mx(p.lon) - cx) * scale + ROUTE_W / 2) * 10) / 10,
      y: Math.round(((my(p.lat) - cy) * scale + ROUTE_H / 2) * 10) / 10,
    });

    // The tiles covering the drawing, at the zoom nearest its scale.
    const z = Math.max(1, Math.min(MAX_TILE_ZOOM, Math.round(Math.log2(scale))));
    const n = 2 ** z;
    const size = (256 * scale) / n;
    const left = cx - ROUTE_W / 2 / scale;
    const top = cy - ROUTE_H / 2 / scale;
    const tx0 = Math.floor((left * n) / 256);
    const ty0 = Math.floor((top * n) / 256);
    const tx1 = Math.floor(((left + ROUTE_W / scale) * n) / 256);
    const ty1 = Math.floor(((top + ROUTE_H / scale) * n) / 256);
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = Math.max(0, ty0); ty <= Math.min(n - 1, ty1); ty++) {
        const wrapped = ((tx % n) + n) % n;
        tiles.push({
          key: `${z}/${tx}/${ty}`,
          url: TILE_URL.replace('{z}', String(z)).replace('{x}', String(wrapped)).replace('{y}', String(ty)),
          x: Math.round(((tx * 256) / n - cx) * scale * 10 + (ROUTE_W / 2) * 10) / 10,
          y: Math.round(((ty * 256) / n - cy) * scale * 10 + (ROUTE_H / 2) * 10) / 10,
          size: Math.round(size * 10) / 10 + 0.5,
        });
      }
    }

    const pms = geo.map((p) => p.pm).sort((a, b) => a - b);
    const cuts = [quantile(pms, 0.25), quantile(pms, 0.5), quantile(pms, 0.75)];
    const levelOf = (pm: number): 0 | 1 | 2 | 3 => (pm > cuts[2] ? 3 : pm > cuts[1] ? 2 : pm > cuts[0] ? 1 : 0);

    const longest = sessions
      .map((pts) => pts.filter((p) => located(p) && inBox(p)))
      .sort((a, b) => b.length - a.length)[0];
    if (longest && longest.length >= 2) {
      const ordered = [...longest].sort((a, b) => (a.t || 0) - (b.t || 0));
      line = thin(ordered, MAX_LINE_POINTS).map(project);
      start = line[0];
      finish = line[line.length - 1];
    }
    dots = thin(geo.filter(inBox), MAX_DOTS).map((p) => ({...project(p), level: levelOf(p.pm)}));
    if (located(peak) && inBox(peak)) peakPoint = project(peak);
  }

  return {
    avg: Math.round(sum / all.length),
    max: Math.round(peak.pm),
    min: Math.round(min),
    readings: data.readings_total || all.length,
    sensors: sessions.length,
    durationMin,
    band,
    peakTime: clockOf(peak.time),
    line,
    dots,
    tiles,
    start,
    finish,
    peak: peakPoint,
  };
}

const getRunEvidence = unstable_cache(
  async (runId: number) => {
    const [air, observations] = await Promise.all([
      loadAir(runId).catch((error) => {
        console.error('[run-experience] failed to load readings', runId, error);
        return null;
      }),
      fetchAllRunObservations(runId)
        .then((result) => result.observations)
        .catch((error) => {
          console.error('[run-experience] failed to load observations', runId, error);
          return [] as ObservationOut[];
        }),
    ]);
    return {air, observationCount: observations.length, ...summariseObservations(observations)};
  },
  ['run-experience-evidence-v2'],
  {revalidate: SUMMARY_TTL_SECONDS},
);

/** The published runs, or null when the backend can't be reached. */
async function loadRuns(): Promise<RunOut[] | null> {
  try {
    return await apiFetch<RunOut[]>(`${RUNS.list}?upcoming=false`, {next: {revalidate: 60}});
  } catch (error) {
    console.error('[run-experience] failed to load runs', error);
    return null;
  }
}

/** Just the run itself — enough for metadata and for deciding where to send the visitor. */
export async function getPublicRunBySlug(slug: string): Promise<PublicRun | null> {
  const runs = await loadRuns();
  const raw = runs?.find((run) => run.public_slug === slug);
  return raw ? toPublicRun(raw, todayUtcIso()) : null;
}

export async function getRunExperience(slug: string): Promise<RunExperienceData | null> {
  const runs = await loadRuns();
  const raw = runs?.find((run) => run.public_slug === slug);
  if (!runs || !raw) return null;

  const today = todayUtcIso();
  const run = toPublicRun(raw, today);
  const evidence = await getRunEvidence(run.id);

  // Leader-uploaded photos will be prepended here once the backend serves them.
  const leaderPhotos: RunPhoto[] = [];

  const feed = orderPublicRuns(runs.map((item) => toPublicRun(item, today)));
  const project = raw.project_id
    ? await getPublicProjects()
        .then((projects) => projects.find((item) => item.id === String(raw.project_id)))
        .catch(() => undefined)
    : undefined;
  const tools = [...new Set((raw.sensor_package_names ?? []).map((name) => name.trim()).filter(Boolean))];

  return {
    run,
    hubName: raw.hub_name?.trim() || null,
    startingAddress: raw.starting_address?.trim() || null,
    project: project ? {name: project.title, slug: project.slug} : null,
    place: raw.city?.trim() ? titleCase(raw.city.trim()) : null,
    tools,
    air: evidence.air,
    photos: [...leaderPhotos, ...evidence.photos],
    observationCount: evidence.observationCount,
    positive: evidence.positive,
    negative: evidence.negative,
    moreRuns: feed.past.filter((item) => item.id !== run.id).slice(0, 3),
  };
}
