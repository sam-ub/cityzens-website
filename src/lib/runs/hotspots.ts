/**
 * Run hotspots: the places on one run's route where PM2.5 stood out from the
 * rest of that same run.
 *
 * 1. Each sensor's track is cleaned: no position, warm-up and GPS jumps out.
 * 2. The track that covers the most ground becomes the route backbone and is
 *    cut into 100 m pieces. A sensor whose GPS hardly moved (stuck on one fix)
 *    is left out: its readings can't be placed on the route.
 *    Every other sensor's readings snap to the nearest backbone piece, so
 *    sensors are matched by place, not by time (a group spreads out).
 * 3. Each sensor gets one mean value per piece (a long stop counts once).
 *    Every level below (typical, nearby, across sensors) is a mean too.
 *    Each piece is compared with the same sensor's typical level along the
 *    route around it (2 km either side). Using the sensor's own values cancels
 *    out calibration differences; using the nearby route rather than the whole
 *    run keeps long routes (a marathon crosses very different areas) fair.
 * 4. A piece is flagged by a sensor when it is at least 1.5× that local
 *    typical level and above 12 µg/m³ (the top of Good).
 * 5. Sensors vote. Confirmed: at least two sensors and at least half of the
 *    sensors that passed agree. Single sensor: only one sensor passed.
 *    Unhealthy or worse is kept when it is still clearly above the route
 *    around it, even if the whole run was high.
 * 6. Flagged pieces that touch (or have one piece between them) merge into
 *    one hotspot of at most 1 km, ranked by how much worse than typical ×
 *    how long.
 *
 * Pure functions only: the dashboard draws the result, nothing here touches
 * the DOM.
 */

import {heatIndexC} from '@/lib/heat-index';

export const HOTSPOT_SETTINGS = {
  /** What is measured: 'pm' compares by ratio (2× the typical level), 'heat' by degrees (+2 °C). */
  measure: 'pm' as HotspotMeasure,
  /** Length of one route piece, in metres. */
  pieceM: 100,
  /** A piece is high when it is at least this many times the typical level. */
  ratio: 1.5,
  /** …and above this (µg/m³), so a clean day doesn't flag 8 vs 5. */
  floor: 12,
  /** Unhealthy or worse is kept whatever the typical level… */
  absolute: 55.4,
  /** …as long as it is at least this many times the route around it. */
  absoluteRatio: 1.25,
  /** The typical level is taken along this much route either side (m). */
  localM: 2000,
  /** Fewer pieces than this nearby (400 m of route): fall back to the sensor's whole-run level. */
  localMinPieces: 4,
  /** Ratios are taken against at least this level (µg/m³), so a very clean day doesn't give 60×. */
  baselineFloor: 10,
  /** A hotspot is never longer than this (m); longer high stretches split. */
  maxLengthM: 1000,
  /** Readings from the first minutes of each sensor are left out (warm-up). */
  warmupMs: 2 * 60_000,
  /** Faster than this between two readings is a GPS jump, not walking (m/s). */
  maxSpeed: 10,
  /** How far a reading may be from the backbone to count for a piece (m). */
  snapM: 30,
  /** A sensor needs this many readings in a piece to vote on it. */
  minReadings: 3,
  /** Observations count for a hotspot within this distance (m)… */
  obsRadiusM: 100,
  /** …and this long either side of the time the group was there. */
  obsWindowMs: 5 * 60_000,
  /** Readings above this relative humidity (%) may inflate PM2.5. */
  humidRh: 85,
  /** Minutes per piece above which the group was slow or stopped (about 0.55 m/s). */
  slowMinPerPiece: 3,
  /** A sensor needs at least this many readings on the run to take part. */
  minPoints: 20,
};

export type HotspotMeasure = 'pm' | 'heat';
export type HotspotSettings = typeof HOTSPOT_SETTINGS;

/**
 * Heat hotspots, from heat-logger readings turned into the Heat Index (°C).
 * Temperature differences are compared in degrees, not ratios: a piece is hot
 * when it is at least `ratio` °C above the typical level around it (and at
 * least Caution), or at Extreme caution or worse while still `absoluteRatio`
 * °C above its surroundings. Heat loggers log about once a minute, so pieces
 * are longer and one reading per piece is enough.
 */
export const HEAT_HOTSPOT_SETTINGS: HotspotSettings = {
  ...HOTSPOT_SETTINGS,
  measure: 'heat',
  pieceM: 200,
  ratio: 2,
  floor: 27,
  absolute: 32,
  absoluteRatio: 1,
  localMinPieces: 2,
  baselineFloor: Number.NEGATIVE_INFINITY,
  warmupMs: 0,
  minReadings: 1,
  humidRh: Number.POSITIVE_INFINITY,
  slowMinPerPiece: 6,
  minPoints: 5,
};

export type HotspotReading = {t: number; lat: number; lon: number; pm: number; rh?: number | null};

export type HotspotTrack = {
  /** Sensor identity; tracks sharing a key (several sessions) are merged. */
  key: string;
  label: string;
  points: HotspotReading[];
};

export type HotspotObservation = {
  t: number;
  lat: number;
  lon: number;
  kind: 'positive' | 'negative' | 'neutral';
  tags: string[];
};

export type HotspotKind = 'spot' | 'stretch' | 'slowed';

export type Hotspot = {
  /** 1 = worst. */
  rank: number;
  kind: HotspotKind;
  /** Most sensors that passed agree (solid line); false = one sensor only. */
  confirmed: boolean;
  /** Flagged only because the level itself was Unhealthy or worse. */
  absoluteOnly: boolean;
  /** Distance along the route, metres from the backbone's first reading. */
  startM: number;
  endM: number;
  lengthM: number;
  /**
   * How much the hotspot stood out: for PM2.5 the highest piece value ÷ the
   * typical level around it (e.g. 2.4×); for heat the °C above it (e.g. +3.1).
   */
  ratio: number;
  /** The typical level around the hotspot that `ratio` is measured against, µg/m³. */
  baseline: number;
  /** Mean of the hotspot's piece values, µg/m³. */
  mean: number;
  /** Highest piece value (a 100 m mean), µg/m³ (not a single reading). */
  peak: number;
  windowStart: number;
  windowEnd: number;
  durationMin: number;
  seenBy: string[];
  passedBy: string[];
  /** Mean relative humidity in the hotspot, if the sensors report it. */
  humidity: number | null;
  humid: boolean;
  /** The section to draw, [lat, lon]. */
  line: Array<[number, number]>;
  /** Where to put the numbered pin: the highest piece. */
  pin: [number, number];
  observations: HotspotObservation[];
};

export type RunHotspots = {
  /** PM2.5 (µg/m³) or heat (Heat Index, °C). */
  measure: HotspotMeasure;
  /** Typical level for the run: mean of the sensors' own typical levels. */
  typical: number;
  /** Length of the backbone route, metres. */
  routeM: number;
  /** Key of the sensor whose track is the backbone (draw this route under the hotspots). */
  backboneKey: string;
  /** Sensors left out of the vote, and why. */
  skipped: Array<{key: string; label: string; reason: string}>;
  sensors: Array<{key: string; label: string; typical: number; readings: number}>;
  backbone: string;
  hotspots: Hotspot[];
};

type Pt = HotspotReading & {piece: number; d?: number};
type PieceStat = {mean: number; n: number; rh: number | null; base: number};
type Sensor = {key: string; label: string; pts: Pt[]; stats: Map<number, PieceStat>; typical: number; pathM: number};

const RAD = Math.PI / 180;

function metres(aLat: number, aLon: number, bLat: number, bLon: number) {
  const x = (bLon - aLon) * RAD * Math.cos(((aLat + bLat) / 2) * RAD);
  const y = (bLat - aLat) * RAD;
  return Math.hypot(x, y) * 6_371_000;
}

function mean(values: number[]) {
  if (!values.length) return Number.NaN;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function cleanTrack(points: HotspotReading[], S: HotspotSettings): Pt[] {
  const located = points
    .filter(
      (p) =>
        Number.isFinite(p.t) &&
        Number.isFinite(p.pm) &&
        p.pm > 0 &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lon) &&
        (p.lat !== 0 || p.lon !== 0)
    )
    .sort((a, b) => a.t - b.t);
  if (!located.length) return [];
  const t0 = located[0].t;
  const out: Pt[] = [];
  for (const p of located) {
    if (p.t - t0 < S.warmupMs) continue;
    const prev = out[out.length - 1];
    if (prev) {
      const dt = (p.t - prev.t) / 1000;
      if (dt <= 0) continue;
      if (metres(prev.lat, prev.lon, p.lat, p.lon) / dt > S.maxSpeed) continue;
    }
    out.push({...p, piece: -1});
  }
  return out;
}

/** Grid of backbone vertices for fast nearest lookups (~55 m cells). */
function vertexGrid(vertices: Array<{lat: number; lon: number; d: number}>, snapM: number) {
  const cell = 0.0005;
  const grid = new Map<string, Array<{lat: number; lon: number; d: number}>>();
  const keyOf = (lat: number, lon: number) => `${Math.floor(lat / cell)}:${Math.floor(lon / cell)}`;
  for (const v of vertices) {
    const k = keyOf(v.lat, v.lon);
    const list = grid.get(k);
    if (list) list.push(v);
    else grid.set(k, [v]);
  }
  return (lat: number, lon: number) => {
    const gy = Math.floor(lat / cell);
    const gx = Math.floor(lon / cell);
    let best: {d: number} | null = null;
    let bestDist = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const v of grid.get(`${gy + dy}:${gx + dx}`) ?? []) {
          const dist = metres(v.lat, v.lon, lat, lon);
          if (dist < bestDist) {
            bestDist = dist;
            best = v;
          }
        }
      }
    }
    return best && bestDist <= snapM ? best.d : null;
  };
}

export function findRunHotspots(
  tracks: HotspotTrack[],
  observations: HotspotObservation[] = [],
  S: HotspotSettings = HOTSPOT_SETTINGS
): RunHotspots | null {
  const byRatio = S.measure !== 'heat';

  // One sensor = one track, however many sessions it recorded.
  const byKey = new Map<string, {label: string; points: HotspotReading[]}>();
  for (const track of tracks) {
    const existing = byKey.get(track.key);
    if (existing) existing.points.push(...track.points);
    else byKey.set(track.key, {label: track.label, points: [...track.points]});
  }
  const sensors: Sensor[] = [...byKey]
    .map(([key, {label, points}]) => ({
      key,
      label,
      pts: cleanTrack(points, S),
      stats: new Map<number, PieceStat>(),
      typical: Number.NaN,
      pathM: 0,
    }))
    .filter((s) => s.pts.length >= S.minPoints);
  for (const sensor of sensors) {
    for (let i = 1; i < sensor.pts.length; i++) {
      const a = sensor.pts[i - 1];
      const b = sensor.pts[i];
      sensor.pathM += metres(a.lat, a.lon, b.lat, b.lon);
    }
  }
  if (!sensors.length) return null;

  // Backbone: the track that covers the most ground, measured along its own path.
  const backbone = sensors.reduce((a, b) => (b.pathM > a.pathM ? b : a));
  // A sensor that barely moved while the group walked has a stuck GPS fix.
  const skipped: RunHotspots['skipped'] = [];
  for (let i = sensors.length - 1; i >= 0; i--) {
    const sensor = sensors[i];
    if (sensor !== backbone && sensor.pathM < 0.25 * backbone.pathM) {
      skipped.push({key: sensor.key, label: sensor.label, reason: 'its GPS position hardly moved'});
      sensors.splice(i, 1);
    }
  }
  let routeM = 0;
  const vertices: Array<{lat: number; lon: number; d: number}> = [];
  backbone.pts.forEach((p, i) => {
    if (i) {
      const prev = backbone.pts[i - 1];
      routeM += metres(prev.lat, prev.lon, p.lat, p.lon);
    }
    p.d = routeM;
    if (!vertices.length || routeM - vertices[vertices.length - 1].d >= 5) {
      vertices.push({lat: p.lat, lon: p.lon, d: routeM});
    }
  });
  const pieceCount = Math.max(1, Math.ceil(routeM / S.pieceM));
  const pieceOf = (d: number) => Math.min(pieceCount - 1, Math.floor(d / S.pieceM));
  backbone.pts.forEach((p) => (p.piece = pieceOf(p.d ?? 0)));

  const nearest = vertexGrid(vertices, S.snapM);
  for (const sensor of sensors) {
    if (sensor === backbone) continue;
    for (const p of sensor.pts) {
      const d = nearest(p.lat, p.lon);
      p.piece = d == null ? -1 : pieceOf(d);
    }
  }

  // One mean per sensor per piece, then each sensor's typical level.
  for (const sensor of sensors) {
    const grouped = new Map<number, Pt[]>();
    for (const p of sensor.pts) {
      if (p.piece < 0) continue;
      const list = grouped.get(p.piece);
      if (list) list.push(p);
      else grouped.set(p.piece, [p]);
    }
    grouped.forEach((list, piece) => {
      if (list.length < S.minReadings) return;
      const rh = list.map((p) => Number(p.rh)).filter((v) => Number.isFinite(v) && v > 0);
      sensor.stats.set(piece, {
        mean: mean(list.map((p) => p.pm)),
        n: list.length,
        rh: rh.length ? mean(rh) : null,
        base: Number.NaN,
      });
    });
    sensor.typical = mean([...sensor.stats.values()].map((s) => s.mean));

    // The typical level along the route around each piece.
    const reach = Math.round(S.localM / S.pieceM);
    const indices = [...sensor.stats.keys()].sort((a, b) => a - b);
    sensor.stats.forEach((stat, piece) => {
      const near: number[] = [];
      for (const other of indices) {
        if (other < piece - reach) continue;
        if (other > piece + reach) break;
        near.push(sensor.stats.get(other)!.mean);
      }
      const local = near.length >= S.localMinPieces ? mean(near) : sensor.typical;
      stat.base = Math.max(Number.isFinite(local) ? local : sensor.typical, S.baselineFloor);
    });
  }
  const voters = sensors.filter((s) => Number.isFinite(s.typical) && s.typical > 0);
  if (!voters.length) return null;

  type Piece = {
    index: number;
    status: 'none' | 'confirmed' | 'single' | 'absolute';
    passed: Sensor[];
    flagged: Sensor[];
    ratio: number;
    value: number;
    base: number;
    rh: number | null;
  };
  const pieces: Piece[] = [];
  for (let index = 0; index < pieceCount; index++) {
    const passed = voters.filter((s) => s.stats.has(index));
    const flagged = passed.filter((s) => {
      const stat = s.stats.get(index)!;
      return byRatio
        ? stat.mean >= S.ratio * stat.base && stat.mean > S.floor
        : stat.mean >= stat.base + S.ratio && stat.mean >= S.floor;
    });
    const values = passed.map((s) => s.stats.get(index)!.mean);
    const value = values.length ? mean(values) : 0;
    const base = passed.length ? mean(passed.map((s) => s.stats.get(index)!.base)) : 0;
    let status: Piece['status'] = 'none';
    if (flagged.length >= 2 && flagged.length >= passed.length / 2) status = 'confirmed';
    else if (passed.length === 1 && flagged.length === 1) status = 'single';
    else if (
      values.length &&
      (byRatio ? value > S.absolute && value >= S.absoluteRatio * base : value >= S.absolute && value >= base + S.absoluteRatio)
    )
      status = 'absolute';
    const rhs = passed.map((s) => s.stats.get(index)!.rh).filter((v): v is number => v != null);
    pieces.push({
      index,
      status,
      passed,
      flagged,
      ratio: passed.length
        ? mean(passed.map((s) => (byRatio ? s.stats.get(index)!.mean / s.stats.get(index)!.base : s.stats.get(index)!.mean - s.stats.get(index)!.base)))
        : 0,
      value,
      base,
      rh: rhs.length ? mean(rhs) : null,
    });
  }

  // Merge touching pieces (one quiet piece between two high ones still joins),
  // but never past the length cap: a long high stretch becomes several hotspots.
  const maxPieces = Math.max(1, Math.floor(S.maxLengthM / S.pieceM));
  const groups: Piece[][] = [];
  for (const piece of pieces) {
    if (piece.status === 'none') continue;
    const current = groups[groups.length - 1];
    const last = current?.[current.length - 1];
    const fits = current && piece.index - current[0].index + 1 <= maxPieces;
    if (current && last && fits && piece.index - last.index <= 2) current.push(piece);
    else groups.push([piece]);
  }

  const hotspots = groups.map((group) => {
    const from = group[0].index;
    const to = group[group.length - 1].index;
    const span = pieces.slice(from, to + 1).filter((p) => p.passed.length);
    const top = span.reduce((a, b) => (b.value > a.value ? b : a), span[0]);
    const ratio = Math.max(...span.map((p) => p.ratio));
    const lengthM = (to - from + 1) * S.pieceM;

    // When the group was there: the backbone's longest continuous pass
    // (a route that loops back passes the same pieces twice).
    const inside = backbone.pts.filter((p) => p.piece >= from && p.piece <= to);
    const passes: Pt[][] = [];
    for (const p of inside) {
      const pass = passes[passes.length - 1];
      if (pass && p.t - pass[pass.length - 1].t < 3 * 60_000) pass.push(p);
      else passes.push([p]);
    }
    const main = passes.reduce((a, b) => (b.length > a.length ? b : a), passes[0] ?? []);
    const windowStart = main[0]?.t ?? Number.NaN;
    const windowEnd = main[main.length - 1]?.t ?? Number.NaN;
    const durationMin = Number.isFinite(windowStart) ? (windowEnd - windowStart) / 60_000 : 0;

    const line: Array<[number, number]> = main.map((p) => [p.lat, p.lon]);
    const pinPoint = main.find((p) => p.piece === top.index) ?? main[Math.floor(main.length / 2)];
    const pin: [number, number] = pinPoint ? [pinPoint.lat, pinPoint.lon] : line[0];

    const confirmed = group.some((p) => p.status === 'confirmed');
    const absoluteOnly = group.every((p) => p.status === 'absolute');
    const seenBy = [...new Set(group.flatMap((p) => p.flagged.map((s) => s.label)))];
    const passedBy = [...new Set(span.flatMap((p) => p.passed.map((s) => s.label)))];
    const rhs = span.map((p) => p.rh).filter((v): v is number => v != null);
    const humidity = rhs.length ? Math.round(mean(rhs)) : null;

    const pieceMinutes = durationMin / (to - from + 1);
    // One piece on its own is a spot; more is a stretch.
    const kind: HotspotKind =
      pieceMinutes > S.slowMinPerPiece ? 'slowed' : to === from ? 'spot' : 'stretch';

    const matched = observations.filter((o) => {
      if (!Number.isFinite(windowStart)) return false;
      if (o.t < windowStart - S.obsWindowMs || o.t > windowEnd + S.obsWindowMs) return false;
      return line.some(([lat, lon]) => metres(lat, lon, o.lat, o.lon) <= S.obsRadiusM);
    });

    return {
      rank: 0,
      kind,
      confirmed: confirmed || (absoluteOnly && passedBy.length > 1),
      absoluteOnly,
      startM: from * S.pieceM,
      endM: Math.min(routeM, (to + 1) * S.pieceM),
      lengthM,
      ratio,
      baseline: mean(span.map((p) => p.base)),
      mean: span.reduce((a, p) => a + p.value, 0) / span.length,
      peak: top.value,
      windowStart,
      windowEnd,
      durationMin,
      seenBy: seenBy.length ? seenBy : passedBy,
      passedBy,
      humidity,
      humid: humidity != null && humidity > S.humidRh,
      line,
      pin,
      observations: matched.sort((a, b) => a.t - b.t),
      score: Math.max(byRatio ? ratio - 1 : ratio, 0.25) * lengthM,
    };
  });

  hotspots.sort((a, b) => b.score - a.score);
  return {
    measure: S.measure,
    typical: mean(voters.map((s) => s.typical)),
    routeM,
    sensors: voters.map((s) => ({key: s.key, label: s.label, typical: s.typical, readings: s.pts.length})),
    backbone: backbone.label,
    backboneKey: backbone.key,
    skipped,
    hotspots: hotspots.map(({score: _score, ...h}, i) => ({...h, rank: i + 1})),
  };
}

export type HotspotRepeat = {runId: number; rank: number; distanceM: number};

/**
 * Hotspots that come back on other runs: two hotspot sections count as the
 * same place when they pass within `maxM` metres of each other. Keyed
 * `${runId}:${rank}`.
 */
export function findRepeatHotspots(
  runs: Array<{runId: number; hotspots: Hotspot[]}>,
  maxM = 50
): Map<string, HotspotRepeat[]> {
  const out = new Map<string, HotspotRepeat[]>();
  const pad = maxM / 111_000;
  const thin = (line: Array<[number, number]>) => {
    const step = Math.max(1, Math.floor(line.length / 80));
    return line.filter((_, i) => i % step === 0 || i === line.length - 1);
  };
  const shapes = runs.map((run) => ({
    runId: run.runId,
    items: run.hotspots.map((h) => {
      const pts = thin(h.line.length ? h.line : [h.pin]);
      const lats = pts.map((p) => p[0]);
      const lons = pts.map((p) => p[1]);
      return {
        rank: h.rank,
        pts,
        box: [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lons) - pad, Math.max(...lons) + pad],
      };
    }),
  }));
  for (let a = 0; a < shapes.length; a++) {
    for (let b = a + 1; b < shapes.length; b++) {
      for (const ha of shapes[a].items) {
        for (const hb of shapes[b].items) {
          const [s1, n1, w1, e1] = ha.box;
          const [s2, n2, w2, e2] = hb.box;
          if (s1 > n2 || s2 > n1 || w1 > e2 || w2 > e1) continue;
          let best = Infinity;
          for (const p of ha.pts) {
            for (const q of hb.pts) {
              const d = metres(p[0], p[1], q[0], q[1]);
              if (d < best) best = d;
            }
          }
          if (best > maxM) continue;
          const add = (runId: number, rank: number, other: HotspotRepeat) => {
            const key = `${runId}:${rank}`;
            out.set(key, [...(out.get(key) ?? []), other]);
          };
          add(shapes[a].runId, ha.rank, {runId: shapes[b].runId, rank: hb.rank, distanceM: best});
          add(shapes[b].runId, hb.rank, {runId: shapes[a].runId, rank: ha.rank, distanceM: best});
        }
      }
    }
  }
  return out;
}

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** One row per hotspot, for analysts. */
export function hotspotsToCsv(result: RunHotspots, names: string[] = []): string {
  const heat = result.measure === 'heat';
  const u = heat ? 'heat_index_c' : 'pm25';
  const piece = heat ? HEAT_HOTSPOT_SETTINGS.pieceM : HOTSPOT_SETTINGS.pieceM;
  const head = [
    'rank', 'place', 'kind', 'confirmed', 'start_m', 'end_m', 'length_m', heat ? 'degrees_above_typical' : 'ratio_to_typical',
    `typical_nearby_${u}`, `typical_run_${u}`, `mean_${u}`, `peak_${u}_${piece}m`, 'window_start', 'window_end', 'duration_min',
    'seen_by', 'passed_by', 'humidity_pct', 'observations', 'pin_lat', 'pin_lon',
  ];
  const iso = (t: number) => (Number.isFinite(t) ? new Date(t).toISOString() : '');
  const rows = result.hotspots.map((h) => [
    h.rank, names[h.rank - 1] ?? '', h.kind, h.confirmed ? 'yes' : 'one sensor', Math.round(h.startM),
    Math.round(h.endM), h.lengthM, h.ratio.toFixed(2), h.baseline.toFixed(1), result.typical.toFixed(1), h.mean.toFixed(1),
    h.peak.toFixed(1), iso(h.windowStart), iso(h.windowEnd), h.durationMin.toFixed(1),
    h.seenBy.join(' '), h.passedBy.join(' '), h.humidity ?? '',
    h.observations.map((o) => o.tags.join('/') || o.kind).join('; '), h.pin[0].toFixed(6), h.pin[1].toFixed(6),
  ]);
  return [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

/** Hotspot sections as GeoJSON LineStrings (lon, lat order). */
export function hotspotsToGeoJson(result: RunHotspots, names: string[] = []) {
  return {
    type: 'FeatureCollection',
    properties: {
      measure: result.measure,
      [result.measure === 'heat' ? 'typical_heat_index_c' : 'typical_pm25']: result.typical,
      route_m: Math.round(result.routeM),
      settings: result.measure === 'heat' ? HEAT_HOTSPOT_SETTINGS : HOTSPOT_SETTINGS,
    },
    features: result.hotspots.map((h) => ({
      type: 'Feature',
      geometry: {type: 'LineString', coordinates: h.line.map(([lat, lon]) => [lon, lat])},
      properties: {
        rank: h.rank,
        place: names[h.rank - 1] ?? null,
        kind: h.kind,
        confirmed: h.confirmed,
        length_m: h.lengthM,
        ...(result.measure === 'heat'
          ? {
              degrees_above_typical: +h.ratio.toFixed(2),
              typical_nearby_heat_index_c: +h.baseline.toFixed(1),
              mean_heat_index_c: +h.mean.toFixed(1),
              [`peak_heat_index_c_${HEAT_HOTSPOT_SETTINGS.pieceM}m`]: +h.peak.toFixed(1),
            }
          : {
              ratio_to_typical: +h.ratio.toFixed(2),
              typical_nearby_pm25: +h.baseline.toFixed(1),
              mean_pm25: +h.mean.toFixed(1),
              [`peak_pm25_${HOTSPOT_SETTINGS.pieceM}m`]: +h.peak.toFixed(1),
            }),
        seen_by: h.seenBy,
        passed_by: h.passedBy,
        humidity_pct: h.humidity,
        observations: h.observations.length,
      },
    })),
  };
}

export type HeatTrackPoint = {t: number; lat: number; lon: number; temp: number; hum: number};

/** Heat hotspots from heat-logger tracks: each reading becomes its Heat Index, then the same method with the heat rules. */
export function findRunHeatHotspots(
  tracks: Array<{key: string; label: string; points: HeatTrackPoint[]}>,
  observations: HotspotObservation[] = []
): RunHotspots | null {
  const withIndex: HotspotTrack[] = tracks
    .map((track) => ({
      key: track.key,
      label: track.label,
      points: track.points
        .map((p) => ({t: p.t, lat: p.lat, lon: p.lon, pm: heatIndexC(p.temp, p.hum), rh: p.hum}))
        .filter((p) => Number.isFinite(p.pm)),
    }))
    .filter((track) => track.points.length);
  return withIndex.length ? findRunHotspots(withIndex, observations, HEAT_HOTSPOT_SETTINGS) : null;
}
