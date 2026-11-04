import {pm25Band} from '@/lib/aqi';
import type {BriefExportReport, BriefExportStat, BriefFacts} from '@/lib/api';
import type {CompareRunData, PmPoint} from '@/lib/runs/compare-data';
import {HOTSPOT_SETTINGS} from '@/lib/runs/hotspots';
import {
  backboneSensor,
  binMedians,
  clock,
  hotspotObservations,
  runSummary,
  runWindow,
  sensorSummary,
  type DataCheck,
} from '@/lib/runs/report-analysis';
import {
  glanceTiles,
  hotspotCardText,
  hotspotWindows,
  linkedText,
  methodLines,
  plainWords,
  sensorChartRange,
} from './RunReportSections';
import {CHART_BIN_MS} from './SensorPmChart';
import {checkText, fmt0, fmt1, type Translate} from './shared';

/** Map points per sensor, and along the hotspot route. */
const TRACK_POINTS = 1200;
const ROUTE_POINTS = 2500;
const LINE_POINTS = 300;
/** Hotspots drawn on the map, and given a card. */
const MAP_HOTSPOTS = 40;
const HOTSPOT_CARDS = 6;

const r1 = (value: number) => Math.round(value * 10) / 10;
const r6 = (value: number) => Math.round(value * 1e6) / 1e6;

function thin<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const step = (items.length - 1) / (max - 1);
  return Array.from({length: max}, (_, i) => items[Math.round(i * step)]);
}

function track(points: PmPoint[], max: number): Array<[number, number, number]> {
  const located = points.filter((p) => p.lat != null && p.lon != null);
  return thin(located, max).map((p) => [r6(p.lat!), r6(p.lon!), r1(p.pm)]);
}

/**
 * Everything the report page works out in the browser, as the PowerPoint
 * export takes it, so the download shows the same sections as the screen.
 */
export function buildExportReport(
  t: Translate,
  {
    facts,
    data,
    names,
    checks,
    metrics,
    timeLabel,
    distanceLabel,
  }: {
    facts: BriefFacts;
    data: CompareRunData;
    names: Array<string | null> | undefined;
    checks: DataCheck[];
    metrics: BriefExportStat[];
    timeLabel: string | null;
    distanceLabel: string | null;
  },
): BriefExportReport {
  const summary = runSummary(data);
  const span = runWindow(data);
  const range = span ? sensorChartRange(span) : null;
  const backbone = backboneSensor(data);
  const result = data.hotspots;
  const windows = hotspotWindows(data);
  const words = summary ? plainWords(t, summary, data, names) : null;
  const linked = linkedText(t, data, names);

  return {
    glance: glanceTiles(t, summary, data, names).map(({label, value, unit, note}) => ({
      label,
      value: unit && value !== '—' ? `${value} ${unit}` : value,
      note,
    })),
    time_label: timeLabel,
    distance_label: distanceLabel,
    checks: checks.length
      ? {title: t('report.checks.title', {count: checks.length}), items: checks.map((check) => checkText(t, check))}
      : null,
    metrics,
    plain:
      summary && words
        ? {
            title: t('report.plain.title'),
            text: words.text,
            mix: summary.mix.map(r1),
            mix_label: words.mixLabel,
            health_title: t('report.health.title'),
            health: words.health,
            note: words.whatIsPm,
          }
        : null,
    sensors: data.sensors.map((sensor) => {
      const stats = sensorSummary(sensor);
      const first = sensor.points[0];
      const last = sensor.points[sensor.points.length - 1];
      return {
        name: sensor.name,
        subtitle: `${first && last ? `${clock(first.t)}–${clock(last.t)} · ` : ''}${sensor.points.length.toLocaleString()} ${t('report.readings')}`,
        stats: [
          {label: t('report.stat.mean'), value: fmt1(stats?.mean)},
          {label: t('report.stat.median'), value: fmt1(stats?.median)},
          {label: t('report.stat.peak'), value: fmt0(stats?.max)},
          {label: t('report.stat.good'), value: stats ? `${Math.round(stats.mix[0])}%` : '—'},
        ],
        notes: [
          ...checks.filter((check) => check.sensorKey === sensor.key).map((check) => checkText(t, check)),
          ...(sensor === backbone && data.sensors.length > 1 && result ? [t('report.sensorCards.backbone')] : []),
        ],
        chart: binMedians(sensor.points, CHART_BIN_MS).map((p): [number, number] => [p.t, r1(p.v)]),
        track: track(sensor.points, TRACK_POINTS),
      };
    }),
    chart_start: range?.[0] ?? null,
    chart_end: range?.[1] ?? null,
    windows: windows.map((w) => ({start: w.from, end: w.to, rank: w.rank})),
    sensor_caption: `${t('report.sensorCards.caption')}${windows.length ? ` ${t('report.sensorCards.captionHotspots')}` : ''}`,
    hotspots: result
      ? {
          eyebrow: t('report.hotspots.eyebrow'),
          title: t('report.hotspots.title'),
          intro: `${t('report.hotspots.intro', {
            piece: HOTSPOT_SETTINGS.pieceM,
            typical: fmt1(result.typical),
            ratio: HOTSPOT_SETTINGS.ratio,
            floor: HOTSPOT_SETTINGS.floor,
          })} ${
            result.sensors.length > 1
              ? t('report.hotspots.vote', {count: result.sensors.length})
              : t('report.hotspots.oneSensor')
          }`,
          map_title: `${t('report.hotspots.mapTitle')} · ${t('report.hotspots.mapSubtitle', {count: result.sensors.length})}`,
          legend: [
            t('report.hotspots.legendConfirmed'),
            t('report.hotspots.legendSingle'),
            t('report.hotspots.legendRoutePm'),
            t('report.hotspots.legendColour'),
          ],
          route: track(backbone?.points ?? [], ROUTE_POINTS),
          shapes: result.hotspots.slice(0, MAP_HOTSPOTS).map((h) => ({
            rank: h.rank,
            colour: pm25Band(h.mean).color,
            confirmed: h.confirmed,
            line: thin(h.line, LINE_POINTS).map(([lat, lon]): [number, number] => [r6(lat), r6(lon)]),
            pin: [r6(h.pin[0]), r6(h.pin[1])],
          })),
          items: result.hotspots.slice(0, HOTSPOT_CARDS).map((h) => {
            const text = hotspotCardText(t, h, names);
            return {
              rank: h.rank,
              name: text.name,
              where: text.where,
              tags: [text.kind, text.confirmation],
              confirmed: h.confirmed,
              levels: [text.ratio, text.avg, text.peak],
              details: [
                {label: t('report.hotspots.when'), value: text.when},
                {label: t('report.hotspots.saw'), value: text.saw},
                ...(text.humid ? [{label: t('report.hotspots.humidity'), value: text.humid}] : []),
              ],
              photos: hotspotObservations(data, h)
                .filter((o) => o.photo)
                .slice(0, 2)
                .map((o) => o.photo!),
            };
          }),
          none: result.hotspots.length
            ? null
            : t('report.hotspots.none', {
                piece: HOTSPOT_SETTINGS.pieceM,
                ratio: HOTSPOT_SETTINGS.ratio,
                typical: fmt1(result.typical),
              }),
          more:
            result.hotspots.length > HOTSPOT_CARDS
              ? t('report.hotspots.exportMore', {shown: HOTSPOT_CARDS, count: result.hotspots.length})
              : null,
        }
      : null,
    heat_missing: facts.heat?.has_data ? null : t('report.noHeat'),
    linked: linked ? {title: t('report.linked.title'), items: [linked]} : null,
    analysts: {
      eyebrow: t('report.analysts.eyebrow'),
      title: t('report.analysts.title'),
      columns: [
        t('report.sensor'),
        t('report.analysts.recorded'),
        t('report.analysts.readings'),
        t('report.stat.mean'),
        t('report.stat.median'),
        'P95',
        t('report.stat.max'),
      ],
      rows: data.sensors.map((sensor) => {
        const s = sensorSummary(sensor);
        const first = sensor.points[0];
        const last = sensor.points[sensor.points.length - 1];
        const extras = [
          sensor === backbone && data.sensors.length > 1 ? t('report.analysts.backbone') : null,
          sensor.sessions > 1 ? t('report.analysts.sessions', {count: sensor.sessions}) : null,
        ].filter(Boolean);
        return [
          extras.length ? `${sensor.name} (${extras.join(', ')})` : sensor.name,
          first && last ? `${clock(first.t)}–${clock(last.t)}` : '—',
          sensor.stored < sensor.readings
            ? t('report.analysts.ofReported', {stored: sensor.stored.toLocaleString(), reported: sensor.readings.toLocaleString()})
            : sensor.points.length.toLocaleString(),
          fmt1(s?.mean),
          fmt1(s?.median),
          fmt0(s?.p95),
          fmt0(s?.max),
        ];
      }),
      methods_title: t('report.analysts.methods'),
      methods: methodLines(t, data),
    },
  };
}
