/**
 * The lived-experience story map for one organised run, told as a slideshow
 * that can be presented, or left playing on repeat before a presentation:
 *
 *   Cover            the start group photo and the run
 *   01 Our route     section page, then the route drawing itself on the map
 *   02 Our lived     section page, then one slide per data-collection photo
 *      experience
 *   03 Data at a     section page, then a dot following the route with the
 *      glance        reading at each point and the chart drawing alongside
 *   04 Identified    section page, then one slide per hotspot (its
 *      hotspots      observations take turns), then every observation on
 *                    one page, spotlit in turn
 *   05 Heat on our   only for runs with heat-logger data: how hot it felt
 *      route         (Heat Index), then one slide per heat hotspot
 *   Finish           the end group photo, then thank you
 *
 * App observations only count when they were logged within
 * STORY_OBS_RADIUS_M of a point where a sensor took a reading, so every
 * observation in the story sits where the air was measured.
 *
 * Pure functions only: the player draws the result.
 */
import type {RunStoryOut, StoryPhotoOut, StoryRunOut} from '@/lib/api';
import {pm25Band} from '@/lib/aqi';
import type {CompareRunData, ObservationPoint, SensorTrack} from '@/lib/runs/compare-data';
import {WHO_PM25_24H} from '@/lib/runs/compare-data';
import type {Hotspot} from '@/lib/runs/hotspots';
import {heatBand, heatIndexC} from '@/lib/heat-index';
import {backboneSensor, binMedians, clock, hotspotObservations, kmText, metres, runWindow} from '@/lib/runs/report-analysis';

/** An observation is used only within this distance (m) of a sensor reading. */
export const STORY_OBS_RADIUS_M = 5;
/** At most this many hotspots get a slide of their own (worst first). */
export const STORY_MAX_HOTSPOTS = 5;
/** Photos that take turns on a hotspot slide. */
export const STORY_HOTSPOT_PHOTOS = 4;
/** Photos on the "what Cityzens saw" page. */
export const STORY_SAW_PHOTOS = 8;

/** How long each slide stays up when the story plays by itself (ms). */
export const SLIDE_MS = {
  cover: 7000,
  section: 4500,
  route: 11000,
  photo: 6000,
  follow: 25000,
  /** Plus HOTSPOT_PHOTO_MS for each photo. */
  hotspot: 4000,
  noHotspots: 6000,
  heatGlance: 9000,
  /** Plus SAW_PHOTO_MS for each photo. */
  saw: 2000,
  finish: 7000,
  thanks: 10000,
} as const;
export const HOTSPOT_PHOTO_MS = 3000;
export const SAW_PHOTO_MS = 2000;
/** The route draws itself over this long on the route slide. */
export const ROUTE_DRAW_MS = 8000;
/** The dot takes this long to follow the whole walk on the data slide. */
export const FOLLOW_MS = 20000;

export type LatLon = [number, number];

/** An app observation that passed the 5 m rule, with the air measured there. */
export type StoryObservation = ObservationPoint & {
  /** PM2.5 of the nearest sensor reading (µg/m³). */
  pm: number;
  /** Distance to that reading (m). */
  distanceM: number;
};

export type StoryPhoto = {id: number; src: string; caption: string | null};

/** `hi`: the heat index (°C) nearest in time, when the run has heat-logger data. */
export type RoutePoint = {lat: number; lon: number; pm: number; t: number; hi: number | null};

/** Air hotspots come from PM2.5, heat hotspots from the heat index. */
export type StoryMeasure = 'pm' | 'heat';

export type Chapter = 'start' | 'route' | 'lived' | 'data' | 'hotspots' | 'heat' | 'finish';

export const CHAPTER_LABEL: Record<Chapter, string> = {
  start: 'Start',
  route: 'Our route',
  lived: 'Our lived experience',
  data: 'Data at a glance',
  hotspots: 'Identified hotspots',
  heat: 'Heat on our route',
  finish: 'Finish',
};

type Base = {id: string; chapter: Chapter; duration: number};

export type StorySlide =
  | (Base & {kind: 'cover'; photo: StoryPhoto | null; eyebrow: string; line: string})
  | (Base & {kind: 'section'; number: string; title: string; text: string; photo: StoryPhoto | null})
  | (Base & {kind: 'route'; title: string; text: string | null})
  | (Base & {kind: 'photo'; photo: StoryPhoto; index: number; total: number})
  | (Base & {kind: 'follow'})
  | (Base & {kind: 'hotspot'; measure: StoryMeasure; hotspot: Hotspot; index: number; total: number; photos: StoryObservation[]; tags: Array<[string, number]>; logged: number})
  | (Base & {kind: 'no-hotspots'; measure: StoryMeasure; typical: number | null})
  | (Base & {kind: 'heat-glance'})
  | (Base & {kind: 'saw'; total: number; positive: number; negative: number; cards: StoryObservation[]})
  | (Base & {kind: 'finish'; photo: StoryPhoto | null; time: string | null})
  | (Base & {kind: 'thanks'; facts: Array<{label: string; value: string}>});

/** PM2.5 over the run: one-minute medians across every sensor. */
export type StoryAir = {
  mean: number;
  aboveWho: number;
  readings: number;
  sensors: number;
  /** First and last reading of the run (epoch ms, wall clock read as UTC). */
  start: number;
  end: number;
  series: Array<{t: number; v: number}>;
};

/** The heat index over the run, from the heat loggers. */
export type StoryHeat = {
  /** Median heat index (°C): how the walk mostly felt. */
  typical: number;
  max: number;
  /** Minutes in each HEAT_BANDS level, averaged per logger. */
  minutes: number[];
  loggers: number;
  readings: number;
  /** One-minute medians of the heat index across every logger. */
  series: Array<{t: number; v: number}>;
};

/**
 * Maps "how far through the follow animation" (0–1) to a time on the run's
 * clock. Time spent standing still (before setting off, at a stop) plays
 * three times faster, so the dot spends its time moving.
 */
export type FollowClock = {start: number; end: number; marks: Array<{t: number; w: number}>};

export type Story = {
  run: StoryRunOut;
  slides: StorySlide[];
  /** The route to draw: the backbone sensor's located readings, at least 4 m apart, in time order. */
  route: RoutePoint[];
  start: LatLon | null;
  finish: LatLon | null;
  /** Every observation that passed the 5 m rule. */
  observations: StoryObservation[];
  hotspots: Hotspot[];
  /** Heat hotspots, only for runs with heat-logger data. */
  heatHotspots: Hotspot[];
  air: StoryAir | null;
  heat: StoryHeat | null;
  follow: FollowClock | null;
  startPhoto: StoryPhoto | null;
};

/* ---------- 5 m rule ---------- */

type Reading = {lat: number; lon: number; pm: number};

/** Nearest sensor reading within `maxM` of a point. Cells are ~11 m, so a 3×3 search covers 5 m. */
function readingGrid(sensors: SensorTrack[]) {
  const cell = 0.0001;
  const grid = new Map<string, Reading[]>();
  const keyOf = (lat: number, lon: number) => `${Math.floor(lat / cell)}:${Math.floor(lon / cell)}`;
  for (const sensor of sensors) {
    for (const p of sensor.points) {
      if (p.lat == null || p.lon == null) continue;
      const k = keyOf(p.lat, p.lon);
      const list = grid.get(k);
      const reading = {lat: p.lat, lon: p.lon, pm: p.pm};
      if (list) list.push(reading);
      else grid.set(k, [reading]);
    }
  }
  return (lat: number, lon: number, maxM: number): {reading: Reading; distanceM: number} | null => {
    const gy = Math.floor(lat / cell);
    const gx = Math.floor(lon / cell);
    // Longitude cells shrink away from the equator; widen the search to stay inside maxM.
    const span = Math.max(1, Math.ceil(maxM / (cell * 111_000 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))));
    let best: Reading | null = null;
    let bestDist = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -span; dx <= span; dx++) {
        for (const r of grid.get(`${gy + dy}:${gx + dx}`) ?? []) {
          const d = metres(r.lat, r.lon, lat, lon);
          if (d < bestDist) {
            bestDist = d;
            best = r;
          }
        }
      }
    }
    return best && bestDist <= maxM ? {reading: best, distanceM: bestDist} : null;
  };
}

/** Observations logged within `radiusM` of a sensor reading, with the PM2.5 measured there. */
export function observationsNearReadings(data: CompareRunData, radiusM = STORY_OBS_RADIUS_M): StoryObservation[] {
  const nearest = readingGrid(data.sensors);
  const out: StoryObservation[] = [];
  for (const o of data.observations.points) {
    const hit = nearest(o.lat, o.lon, radiusM);
    if (hit) out.push({...o, pm: hit.reading.pm, distanceM: hit.distanceM});
  }
  return out.sort((a, b) => (Number.isFinite(a.t) && Number.isFinite(b.t) ? a.t - b.t : 0));
}

/* ---------- helpers ---------- */

const photoOf = (p: StoryPhotoOut): StoryPhoto => ({id: p.id, src: p.image_url, caption: p.caption});

export const obsKey = (o: {id: number; lat: number; lon: number}) => `${o.id}:${o.lat}:${o.lon}`;

function tagCounts(items: StoryObservation[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const item of items) for (const tag of item.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

/** Photos first, then the ones with a written note, then the rest. */
function cardOrder(a: StoryObservation, b: StoryObservation) {
  const score = (o: StoryObservation) => (o.photo ? 2 : 0) + (o.description?.trim() ? 1 : 0);
  return score(b) - score(a);
}

function formatDate(date: string | null): string | null {
  if (!date) return null;
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
}

export function durationText(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60 ? `${minutes % 60} min` : ''}`.trim();
}

/** The route: the backbone sensor's located readings, GPS jumps (> 10 m/s) dropped, at least 4 m apart. */
function routeOf(data: CompareRunData): RoutePoint[] {
  const sensor = backboneSensor(data);
  if (!sensor) return [];
  // Heat: the logger paired with this AirBeam, or else any logger (they walk together).
  const own = sensor.heat.length ? sensor.heat : data.sensors.flatMap((s) => s.heat);
  const heat = [...own].sort((a, b) => a.t - b.t);
  let h = 0;
  const heatAt = (t: number): number | null => {
    if (!heat.length) return null;
    while (h < heat.length - 1 && Math.abs(heat[h + 1].t - t) <= Math.abs(heat[h].t - t)) h++;
    const near = heat[h];
    if (Math.abs(near.t - t) > 60_000) return null;
    const value = heatIndexC(near.temp, near.hum);
    return Number.isFinite(value) ? value : null;
  };
  const out: RoutePoint[] = [];
  for (const p of sensor.points) {
    if (p.lat == null || p.lon == null) continue;
    const prev = out[out.length - 1];
    if (prev) {
      const d = metres(prev.lat, prev.lon, p.lat, p.lon);
      const dt = Math.max(1, (p.t - prev.t) / 1000);
      if (d / dt > 10) continue;
      // Standing still: keep one point a minute so the clock still moves.
      if (d < 4 && p.t - prev.t < 60_000) continue;
    }
    out.push({lat: p.lat, lon: p.lon, pm: p.pm, t: p.t, hi: heatAt(p.t)});
  }
  return out;
}

const SLOW = 1 / 3;

function followClockOf(route: RoutePoint[], air: StoryAir): FollowClock | null {
  if (route.length < 2) return null;
  const start = Math.min(air.start, route[0].t);
  const end = Math.max(air.end, route[route.length - 1].t);
  const marks: Array<{t: number; w: number}> = [{t: start, w: 0}];
  let w = 0;
  if (route[0].t > start) {
    w += (route[0].t - start) * SLOW;
    marks.push({t: route[0].t, w});
  }
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const dt = Math.max(0, b.t - a.t);
    const speed = metres(a.lat, a.lon, b.lat, b.lon) / Math.max(1, dt / 1000);
    w += dt * (speed < 0.3 ? SLOW : 1);
    marks.push({t: b.t, w});
  }
  if (end > route[route.length - 1].t) {
    w += (end - route[route.length - 1].t) * SLOW;
    marks.push({t: end, w});
  }
  return w > 0 ? {start, end, marks: marks.map((m) => ({t: m.t, w: m.w / w}))} : null;
}

/** The run clock (epoch ms) at `q` (0–1) of the follow animation. */
export function followTime(clockFn: FollowClock, q: number): number {
  const {marks} = clockFn;
  const x = Math.max(0, Math.min(1, q));
  let lo = 0;
  let hi = marks.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (marks[mid].w <= x) lo = mid;
    else hi = mid;
  }
  const a = marks[lo];
  const b = marks[hi];
  const f = b.w > a.w ? (x - a.w) / (b.w - a.w) : 0;
  return a.t + f * (b.t - a.t);
}

/** Index of the last route point at or before `t`. */
export function routeIndexAt(route: RoutePoint[], t: number): number {
  let lo = 0;
  let hi = route.length - 1;
  if (!route.length || t <= route[0].t) return 0;
  if (t >= route[hi].t) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (route[mid].t <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

/* ---------- the story ---------- */

export function buildStory(story: RunStoryOut, data: CompareRunData): Story {
  const {run} = story;
  const route = routeOf(data);
  const start: LatLon | null = route.length ? [route[0].lat, route[0].lon] : null;
  const finish: LatLon | null = route.length ? [route[route.length - 1].lat, route[route.length - 1].lon] : null;

  const bySlot = (slot: StoryPhotoOut['slot']) => story.photos.filter((p) => p.slot === slot).map(photoOf);
  const startPhotos = bySlot('start_group');
  const processPhotos = bySlot('process');
  const finishPhotos = bySlot('end_group');

  const near = observationsNearReadings(data);
  const nearByKey = new Map(near.map((o) => [obsKey(o), o]));

  const window = runWindow(data);
  const distanceM = data.hotspots?.routeM ?? (run.distance_km ? run.distance_km * 1000 : null);
  const distance = distanceM ? kmText(distanceM) : null;

  const air: StoryAir | null =
    data.pm && window
      ? {
          mean: data.pm.mean,
          aboveWho: data.pm.aboveWho,
          readings: data.pm.count,
          sensors: data.sensors.length,
          start: window.start,
          end: window.end,
          series: binMedians(
            data.sensors.flatMap((s) => s.points),
            60_000,
          ),
        }
      : null;

  const heat: StoryHeat | null = data.heatIndex
    ? {
        typical: data.heatIndex.typical,
        max: data.heatIndex.max,
        minutes: data.heatIndex.minutes,
        loggers: data.heatIndex.loggers,
        readings: data.heatIndex.readings,
        series: binMedians(
          data.sensors.flatMap((s) => s.heat.map((p) => ({t: p.t, pm: heatIndexC(p.temp, p.hum)}))).filter((p) => Number.isFinite(p.pm)),
          60_000,
        ),
      }
    : null;
  const heatHotspots = heat ? (data.heatHotspots?.hotspots ?? []).slice(0, STORY_MAX_HOTSPOTS) : [];

  const slides: StorySlide[] = [];
  let section = 0;
  const sectionSlide = (id: string, chapter: Chapter, title: string, text: string, photo: StoryPhoto | null) => {
    section += 1;
    slides.push({id, kind: 'section', chapter, duration: SLIDE_MS.section, number: String(section).padStart(2, '0'), title, text, photo});
  };

  // Cover
  const coverLine = [
    formatDate(run.date),
    run.participant_count > 0 ? `${run.participant_count} Cityzens` : null,
    distance,
  ].filter(Boolean);
  slides.push({
    id: 'cover',
    kind: 'cover',
    chapter: 'start',
    duration: SLIDE_MS.cover,
    photo: startPhotos[0] ?? processPhotos[0] ?? null,
    eyebrow: ['Lived experience', run.hub_name, run.project_name].filter(Boolean).join(' · '),
    line: coverLine.join(' · '),
  });

  // 01 Our route
  sectionSlide('section-route', 'route', 'Our route', 'Where we walked, and the air along the way.', processPhotos[1] ?? processPhotos[0] ?? startPhotos[0] ?? null);
  const routeFacts = [
    window ? `${clock(window.start)}–${clock(window.end)} (${durationText(window.end - window.start)})` : null,
    data.sensors.length ? `${data.sensors.length} air sensor${data.sensors.length === 1 ? '' : 's'}` : null,
  ].filter(Boolean);
  slides.push({
    id: 'route',
    kind: 'route',
    chapter: 'route',
    duration: SLIDE_MS.route,
    title: distance ? `${distance} on foot` : 'Our route',
    text: run.description?.trim() || (routeFacts.length ? routeFacts.join(' · ') : null),
  });

  // 02 Our lived experience: one photo per slide
  if (processPhotos.length) {
    sectionSlide('section-lived', 'lived', 'Our lived experience', 'The walk, as the Cityzens lived it.', processPhotos[processPhotos.length > 3 ? 3 : 0]);
    processPhotos.forEach((photo, index) => {
      slides.push({id: `photo-${photo.id}`, kind: 'photo', chapter: 'lived', duration: SLIDE_MS.photo, photo, index, total: processPhotos.length});
    });
  }

  // 03 Data at a glance
  const hotspots = (data.hotspots?.hotspots ?? []).slice(0, STORY_MAX_HOTSPOTS);
  const usedInHotspots = new Set<string>();
  if (air) {
    sectionSlide('section-data', 'data', 'Data at a glance', 'What the sensors recorded, minute by minute.', null);
    slides.push({id: 'follow', kind: 'follow', chapter: 'data', duration: SLIDE_MS.follow});

    // 04 Identified hotspots: a title page, then one slide each
    const hotspotSlides: StorySlide[] = [];
    hotspots.forEach((h, index) => {
      const logged = hotspotObservations(data, h)
        .map((o) => nearByKey.get(obsKey(o)))
        .filter((o): o is StoryObservation => Boolean(o));
      logged.forEach((o) => usedInHotspots.add(obsKey(o)));
      const photos = logged.filter((o) => o.photo).sort(cardOrder).slice(0, STORY_HOTSPOT_PHOTOS);
      hotspotSlides.push({
        id: `hotspot-${h.rank}`,
        kind: 'hotspot',
        measure: 'pm',
        chapter: 'hotspots',
        duration: SLIDE_MS.hotspot + HOTSPOT_PHOTO_MS * Math.max(1, photos.length),
        hotspot: h,
        index,
        total: hotspots.length,
        photos,
        tags: tagCounts(logged),
        logged: logged.length,
      });
    });
    const firstPhoto = hotspotSlides.flatMap((s) => (s.kind === 'hotspot' ? s.photos : []))[0];
    sectionSlide(
      'section-hotspots',
      'hotspots',
      'Identified hotspots',
      hotspots.length === 1
        ? 'One stretch of the route where the air was much worse than along the rest of it.'
        : hotspots.length
          ? `${hotspots.length} stretches of the route where the air was much worse than along the rest of it.`
          : 'Stretches of the route where the air was much worse than along the rest of it.',
      firstPhoto?.photo ? {id: firstPhoto.id, src: firstPhoto.photo, caption: null} : null,
    );
    slides.push(...hotspotSlides);
    if (!hotspots.length) {
      slides.push({id: 'no-hotspots', kind: 'no-hotspots', measure: 'pm', chapter: 'hotspots', duration: SLIDE_MS.noHotspots, typical: data.hotspots?.typical ?? null});
    }

    // Every observation on one page: what's working and what needs fixing, taking turns.
    const withPhoto = near.filter((o) => o.photo && o.kind !== 'neutral');
    const fresh = (o: StoryObservation) => !usedInHotspots.has(obsKey(o));
    const ordered = (kind: 'positive' | 'negative') =>
      withPhoto.filter((o) => o.kind === kind).sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || cardOrder(a, b));
    const pos = ordered('positive');
    const neg = ordered('negative');
    const cards: StoryObservation[] = [];
    for (let i = 0; cards.length < STORY_SAW_PHOTOS && (i < pos.length || i < neg.length); i++) {
      if (pos[i]) cards.push(pos[i]);
      if (neg[i] && cards.length < STORY_SAW_PHOTOS) cards.push(neg[i]);
    }
    if (cards.length) {
      slides.push({
        id: 'saw',
        kind: 'saw',
        chapter: 'data',
        duration: SLIDE_MS.saw + SAW_PHOTO_MS * cards.length,
        total: near.length,
        positive: near.filter((o) => o.kind === 'positive').length,
        negative: near.filter((o) => o.kind === 'negative').length,
        cards,
      });
    }
  }

  // 05 Heat on our route: only when heat loggers were carried.
  if (heat) {
    const heatSlides: StorySlide[] = [];
    heatHotspots.forEach((h, index) => {
      const logged = hotspotObservations(data, h)
        .map((o) => nearByKey.get(obsKey(o)))
        .filter((o): o is StoryObservation => Boolean(o));
      const photos = logged.filter((o) => o.photo).sort(cardOrder).slice(0, STORY_HOTSPOT_PHOTOS);
      heatSlides.push({
        id: `heat-hotspot-${h.rank}`,
        kind: 'hotspot',
        measure: 'heat',
        chapter: 'heat',
        duration: SLIDE_MS.hotspot + HOTSPOT_PHOTO_MS * Math.max(1, photos.length),
        hotspot: h,
        index,
        total: heatHotspots.length,
        photos,
        tags: tagCounts(logged),
        logged: logged.length,
      });
    });
    const firstPhoto = heatSlides.flatMap((s) => (s.kind === 'hotspot' ? s.photos : []))[0];
    sectionSlide(
      'section-heat',
      'heat',
      'Heat on our route',
      'How hot the walk felt in the shade, and where it felt hottest.',
      firstPhoto?.photo ? {id: firstPhoto.id, src: firstPhoto.photo, caption: null} : processPhotos[2] ?? null,
    );
    slides.push({id: 'heat-glance', kind: 'heat-glance', chapter: 'heat', duration: SLIDE_MS.heatGlance});
    slides.push(...heatSlides);
    if (!heatHotspots.length) {
      slides.push({
        id: 'no-heat-hotspots',
        kind: 'no-hotspots',
        measure: 'heat',
        chapter: 'heat',
        duration: SLIDE_MS.noHotspots,
        typical: data.heatHotspots?.typical ?? heat.typical,
      });
    }
  }

  // Finish
  if (finishPhotos.length) {
    slides.push({id: 'finish', kind: 'finish', chapter: 'finish', duration: SLIDE_MS.finish, photo: finishPhotos[0], time: window ? clock(window.end) : null});
  }
  const facts = [
    run.participant_count > 0 ? {label: 'Cityzens ran', value: String(run.participant_count)} : null,
    distance ? {label: 'route walked', value: distance} : null,
    air ? {label: 'readings taken', value: air.readings.toLocaleString('en-GB')} : null,
    near.length ? {label: 'observations logged', value: String(near.length)} : null,
  ].filter((fact): fact is {label: string; value: string} => Boolean(fact));
  slides.push({id: 'thanks', kind: 'thanks', chapter: 'finish', duration: SLIDE_MS.thanks, facts});

  return {
    run,
    slides,
    route,
    start,
    finish,
    observations: near,
    hotspots,
    heatHotspots,
    air,
    heat,
    follow: air ? followClockOf(route, air) : null,
    startPhoto: startPhotos[0] ?? null,
  };
}

/** Plain-words verdict for a PM2.5 level, e.g. "Moderate · 2.3× the WHO daily guideline". */
export function airVerdict(value: number): {band: string; color: string; text: string; tint: string; who: string} {
  const band = pm25Band(value);
  const ratio = value / WHO_PM25_24H;
  const who = ratio >= 1.1 ? `${ratio.toFixed(1)}× the WHO daily guideline` : ratio >= 0.9 ? 'About the WHO daily guideline' : 'Within the WHO daily guideline';
  return {band: band.label, color: band.color, text: band.text, tint: band.tint, who};
}

/**
 * A hotspot against the WHO daily guideline: the big number, the words beside
 * it, and a shorter version for the pop-up. "At its worst" is the hotspot's
 * dirtiest 100 m piece (its peak).
 */
export function hotspotWho(peak: number): {big: string; text: string; short: string} {
  const ratio = peak / WHO_PM25_24H;
  if (ratio >= 1.1) return {big: `${ratio.toFixed(1)}×`, text: 'the WHO daily guideline at its worst', short: 'the WHO guideline at its worst'};
  return {big: `${Math.round(peak)}`, text: 'µg/m³ at its worst, within the WHO daily guideline', short: 'µg/m³ at its worst'};
}

/** One line on the walk as a whole against the WHO daily guideline, to set a hotspot in context. */
export function walkWhoText(mean: number): string {
  const ratio = mean / WHO_PM25_24H;
  if (ratio >= 1.1) return `The whole walk averaged ${ratio.toFixed(1)}× the WHO daily guideline.`;
  if (ratio >= 0.9) return 'The whole walk averaged about the WHO daily guideline.';
  return 'The whole walk averaged within the WHO daily guideline.';
}

/* ---------- heat ---------- */

/** Air hotspot names are keyed by rank, heat hotspot names by 1000 + rank. */
export const hotspotNameKey = (measure: StoryMeasure, rank: number) => (measure === 'heat' ? 1000 + rank : rank);

export function storyHotspots(story: Story, measure: StoryMeasure): Hotspot[] {
  return measure === 'heat' ? story.heatHotspots : story.hotspots;
}

/** How hot it felt, e.g. "Extreme caution · felt like 34.6 °C". */
export function heatVerdict(value: number): {band: string; color: string; text: string; tint: string} {
  const band = heatBand(value);
  return {band: band.label, color: band.color, text: band.text, tint: band.tint};
}

/** Route colour for a point: PM2.5 band, or heat level (grey where no heat was logged). */
export function routeColor(p: RoutePoint, measure: StoryMeasure): string {
  if (measure === 'heat') return p.hi == null ? '#a3aec0' : heatBand(p.hi).color;
  return pm25Band(p.pm).color;
}

/** One line on the walk as a whole, to set a heat hotspot in context. */
export function walkHeatText(heat: StoryHeat): string {
  return `The whole walk mostly felt like ${heat.typical.toFixed(1)} °C (${heatBand(heat.typical).label}).`;
}
