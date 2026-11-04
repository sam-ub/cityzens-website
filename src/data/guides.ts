/**
 * The how-to guides shown under Resources (and, for the guides that are for
 * everyone, on public /guides pages). Text lives in the `Guides` messages so
 * it is translated; this file only says what each guide contains and where
 * its screenshots and highlights are.
 *
 * Screenshots are 800×500 captures of the live site in /public/guides. Every
 * box and pin is in that 800×500 space, so retaking a screenshot only means
 * nudging its numbers here.
 */

export type GuideSlug = 'join-a-run' | 'create-a-run' | 'data-portal' | 'generate-a-report';
export type GuideAudience = 'everyone' | 'leaders';
export type TourId = 'data-portal' | 'report';

/** A highlight box: [x, y, width, height] in the 800×500 screenshot. */
export type Box = [number, number, number, number];
/** A numbered pin: [number, x, y]. */
export type Pin = [number, number, number];

/** Drawn screens for the join guide, used until there is an open run to screenshot. */
export type GuideIllustration = 'runs' | 'account' | 'join' | 'form' | 'whatsapp';

export type GuideStep = {
  /** Message key under `Guides.guides.<slug>.steps`, and the step's anchor. */
  id: string;
  image?: string;
  illustration?: GuideIllustration;
  /** Show only this part of the screenshot: [x, y, width, height]. */
  crop?: Box;
  boxes?: Box[];
  pins?: Pin[];
  /** Numbered notes under the picture (`k1`, `k2`…), matching the pins. */
  keys?: number;
  tip?: boolean;
  warn?: boolean;
};

export type Guide = {
  slug: GuideSlug;
  audience: GuideAudience;
  minutes: number;
  /** Guides anyone can read without signing in (also at /guides/<slug>). */
  isPublic: boolean;
  tour?: {id: TourId; href: string};
  /** The page the guide is about, for the "Open …" button. */
  appHref: string;
  thumb: {image: string; crop: Box};
  steps: GuideStep[];
  /** Number of common problems (`p1`, `p2`…). */
  problems: number;
  next?: GuideSlug;
};

export const SHOT_W = 800;
export const SHOT_H = 500;

const DP = '/guides/data-portal';
const CR = '/guides/create-a-run';
const GR = '/guides/generate-a-report';

export const GUIDES: Guide[] = [
  {
    slug: 'join-a-run',
    audience: 'everyone',
    minutes: 3,
    isPublic: true,
    appHref: '/runs',
    thumb: {image: `${DP}/explore.jpg`, crop: [190, 60, 500, 250]},
    steps: [
      {id: 'find', illustration: 'runs'},
      {id: 'account', illustration: 'account', keys: 2},
      {id: 'join', illustration: 'join'},
      {id: 'form', illustration: 'form', keys: 4},
      {id: 'whatsapp', illustration: 'whatsapp'},
      {id: 'day', tip: true},
    ],
    problems: 3,
    next: 'data-portal',
  },
  {
    slug: 'create-a-run',
    audience: 'leaders',
    minutes: 8,
    isPublic: false,
    appHref: '/dashboard/runs?tab=create',
    thumb: {image: `${CR}/route.jpg`, crop: [190, 60, 340, 170]},
    steps: [
      {id: 'open', image: `${CR}/form.jpg`, boxes: [[338, 60, 76, 28], [570, 160, 205, 222]], pins: [[1, 342, 64], [2, 574, 164]], keys: 2},
      {id: 'details', image: `${CR}/form.jpg`, boxes: [[193, 168, 342, 46], [193, 222, 342, 88], [193, 318, 342, 50]], pins: [[1, 197, 172], [2, 197, 226], [3, 197, 322]], keys: 3},
      {id: 'when', image: `${CR}/form.jpg`, boxes: [[193, 375, 342, 47], [193, 430, 342, 46]], pins: [[1, 197, 379], [2, 197, 434]], keys: 2},
      {id: 'hub', image: `${CR}/details.jpg`, boxes: [[191, 90, 338, 44], [191, 140, 338, 46], [191, 193, 338, 45]], pins: [[1, 195, 94], [2, 195, 144], [3, 195, 197]], keys: 3},
      {id: 'sensors', image: `${CR}/details.jpg`, boxes: [[191, 245, 338, 250], [426, 270, 92, 22]], pins: [[1, 195, 249], [2, 430, 274]], keys: 2},
      {id: 'route', image: `${CR}/route.jpg`, boxes: [[191, 83, 338, 42], [191, 129, 338, 243], [191, 410, 230, 24]], pins: [[1, 195, 87], [2, 195, 133], [3, 195, 414]], keys: 3},
      {id: 'submit', image: `${CR}/route.jpg`, boxes: [[191, 440, 126, 28]], pins: [[1, 195, 444]], tip: true},
    ],
    problems: 5,
    next: 'data-portal',
  },
  {
    slug: 'data-portal',
    audience: 'everyone',
    minutes: 6,
    isPublic: true,
    tour: {id: 'data-portal', href: '/data?tour=1'},
    appHref: '/data',
    thumb: {image: `${DP}/run.jpg`, crop: [48, 52, 500, 250]},
    steps: [
      {id: 'open', image: `${DP}/explore.jpg`, boxes: [[10, 115, 158, 30]], pins: [[1, 22, 130]], keys: 1},
      {id: 'hub', image: `${DP}/explore.jpg`, boxes: [[10, 190, 160, 46], [190, 6, 470, 36], [190, 445, 600, 50]], pins: [[1, 22, 200], [2, 200, 14], [3, 200, 452]], keys: 3},
      {id: 'pick', image: `${DP}/runs.jpg`, boxes: [[12, 255, 146, 190]], pins: [[1, 22, 270]], tip: true},
      {id: 'read', image: `${DP}/run.jpg`, boxes: [[55, 2, 485, 50], [48, 58, 642, 50], [412, 140, 133, 56], [48, 348, 500, 147]], pins: [[1, 62, 10], [2, 56, 66], [3, 420, 148], [4, 56, 356]], keys: 4},
      {id: 'hotspots', image: `${DP}/hotspots.jpg`, boxes: [[412, 216, 129, 20], [556, 136, 234, 164], [330, 385, 102, 85]], pins: [[1, 420, 226], [2, 564, 144], [3, 338, 392]], keys: 3, tip: true},
      {id: 'compare', image: `${DP}/compare.jpg`, boxes: [[60, 18, 380, 48], [60, 82, 360, 24], [506, 24, 66, 26], [58, 324, 732, 41]], pins: [[1, 66, 24], [2, 66, 88], [3, 514, 32], [4, 66, 330]], keys: 4},
      {id: 'share', image: `${DP}/run.jpg`, crop: [400, 0, 400, 110], boxes: [[540, 14, 250, 32]], pins: [[1, 548, 20]]},
      {id: 'ask', image: `${DP}/agent.jpg`, boxes: [[10, 150, 218, 36], [12, 225, 216, 118], [12, 355, 216, 40]], pins: [[1, 20, 158], [2, 20, 232], [3, 20, 362]], keys: 3, warn: true},
    ],
    problems: 5,
    next: 'generate-a-report',
  },
  {
    slug: 'generate-a-report',
    audience: 'leaders',
    minutes: 6,
    isPublic: false,
    tour: {id: 'report', href: '/dashboard/report?tour=1'},
    appHref: '/dashboard/report',
    thumb: {image: `${GR}/report.jpg`, crop: [80, 30, 680, 340]},
    steps: [
      {id: 'open', image: `${GR}/choose.jpg`, boxes: [[12, 116, 156, 28], [12, 150, 156, 142], [12, 300, 156, 30]], pins: [[1, 18, 122], [2, 18, 156], [3, 18, 306]], keys: 3},
      {id: 'read', image: `${GR}/report.jpg`, boxes: [[100, 126, 474, 38], [100, 234, 638, 80], [658, 58, 80, 24]], pins: [[1, 106, 132], [2, 106, 240], [3, 664, 62]], keys: 3},
      {id: 'sensors', image: `${GR}/sensors.jpg`, boxes: [[98, 20, 316, 410], [432, 252, 296, 40]], pins: [[1, 104, 26], [2, 438, 258]], keys: 2},
      {id: 'hotspots', image: `${GR}/hotspots.jpg`, boxes: [[98, 110, 642, 280], [98, 400, 642, 100]], pins: [[1, 104, 116], [2, 104, 406]], keys: 2},
      {id: 'edit', image: `${GR}/edit.jpg`, boxes: [[96, 46, 316, 86], [426, 46, 314, 86], [134, 204, 606, 84]], pins: [[1, 102, 52], [2, 432, 52], [3, 140, 210]], keys: 3},
      {id: 'download', image: `${GR}/download.jpg`, boxes: [[424, 260, 314, 48], [348, 423, 142, 32]], pins: [[1, 430, 266], [2, 354, 429]], keys: 2},
      {id: 'comparePick', image: `${GR}/compare-pick.jpg`, boxes: [[12, 116, 156, 28], [12, 258, 156, 166], [12, 430, 150, 60]], pins: [[1, 18, 122], [2, 18, 264], [3, 18, 436]], keys: 3},
      {id: 'compareRead', image: `${GR}/compare-evidence.jpg`, boxes: [[98, 50, 642, 390]], pins: [[1, 104, 56]], tip: true},
    ],
    problems: 4,
    next: 'create-a-run',
  },
];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((guide) => guide.slug === slug);
}

/** Where a guide is read: inside the dashboard, or the public page for public guides. */
export function guideHref(slug: GuideSlug, where: 'dashboard' | 'public' = 'dashboard') {
  const guide = getGuide(slug);
  return where === 'public' && guide?.isPublic ? `/guides/${slug}` : `/dashboard/resources/guides/${slug}`;
}
