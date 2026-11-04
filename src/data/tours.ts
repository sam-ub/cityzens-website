/**
 * The interactive tours. Each stop points at an element marked with
 * `data-tour="<target>"`, never at a position or a label, so a redesign only
 * breaks a stop if the marker is removed. `npm run check:tours` fails when a
 * target below has no marker left in the code.
 *
 * Stops whose element isn't on screen are skipped, so one tour covers several
 * states of a page (e.g. the portal before and after a run is opened).
 * Text: `Guides.tours.<tour>.<key>.title` / `.text`.
 */
import type {GuideSlug, TourId} from '@/data/guides';

export type TourStop = {target: string; key: string};

export type Tour = {
  id: TourId;
  stops: TourStop[];
  /** The written guide, linked from the last stop. */
  guide: GuideSlug;
  /**
   * Shown on the last stop when stops were skipped because part of the page
   * isn't open yet (`Guides.tours.<tour>.more.<when>`), keyed by a stop's
   * target: the first skipped stop listed here decides the hint.
   */
  moreWhenMissing?: Record<string, string>;
};

export const TOURS: Record<TourId, Tour> = {
  'data-portal': {
    id: 'data-portal',
    guide: 'data-portal',
    stops: [
      {target: 'portal-mode', key: 'mode'},
      {target: 'portal-filters', key: 'filters'},
      {target: 'portal-overview', key: 'overview'},
      {target: 'portal-timeline', key: 'timeline'},
      {target: 'portal-runs', key: 'runs'},
      {target: 'portal-agent', key: 'agent'},
      {target: 'portal-kpis', key: 'kpis'},
      {target: 'portal-route', key: 'route'},
      {target: 'portal-hotspots', key: 'hotspots'},
      {target: 'portal-chart', key: 'chart'},
      {target: 'portal-actions', key: 'actions'},
      {target: 'portal-compare-report', key: 'compareReport'},
    ],
    moreWhenMissing: {'portal-kpis': 'openRun'},
  },
  report: {
    id: 'report',
    guide: 'generate-a-report',
    stops: [
      {target: 'report-mode', key: 'mode'},
      {target: 'report-run', key: 'run'},
      {target: 'report-generate', key: 'generate'},
      {target: 'report-edit', key: 'edit'},
      {target: 'report-hotspots', key: 'hotspots'},
      {target: 'report-download', key: 'download'},
    ],
    moreWhenMissing: {'report-edit': 'generate'},
  },
};
