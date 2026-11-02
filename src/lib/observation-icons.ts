/**
 * Map icons for Cityzens observations: the shape says which category the
 * Cityzen tagged (the first tag when there are several), the colour says
 * whether it was a positive, negative or untagged (neutral) spot.
 *
 * The tags come from the Spotteron app and aren't defined anywhere in our
 * code, so these tables follow what is in the data. A tag missing here gets
 * the "Other" icon.
 */
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {
  Bike,
  Car,
  CircleEllipsis,
  CloudRainWind,
  CookingPot,
  Factory,
  HardHat,
  LandPlot,
  Leaf,
  MessageSquare,
  Palette,
  Recycle,
  Signpost,
  Sprout,
  Trash2,
  TreeDeciduous,
  Trees,
  TriangleAlert,
  Waves,
  type LucideIcon,
} from 'lucide-react';

export type ObservationKind = 'positive' | 'negative' | 'neutral';

export const OBSERVATION_COLORS: Record<ObservationKind, string> = {
  negative: '#dc3b2a',
  positive: '#2ea35b',
  neutral: '#858b94',
};

const NEGATIVE_ICONS: Record<string, LucideIcon> = {
  'waste management': Trash2,
  'built hazards': TriangleAlert,
  traffic: Car,
  aesthetics: Palette,
  'natural hazards': CloudRainWind,
  other: CircleEllipsis,
  'construction / dust': HardHat,
  'food / cooking': CookingPot,
  'other industrial activity': Factory,
};

const POSITIVE_ICONS: Record<string, LucideIcon> = {
  'street trees': TreeDeciduous,
  'activity infrastructure': Bike,
  aesthetics: Palette,
  'open spaces': LandPlot,
  'green open spaces': Sprout,
  'traffic control / restriction': Signpost,
  'foliage / vegetation': Leaf,
  'waste management': Recycle,
  'forest / park': Trees,
  other: CircleEllipsis,
  'food / cooking': CookingPot,
  'water body': Waves,
};

/** "Construction/Dust", "construction / dust " → "construction / dust". */
const tagKey = (tag: string) =>
  tag.toLowerCase().replace(/\s*\/\s*/g, ' / ').replace(/\s+/g, ' ').trim();

export function observationIcon(kind: ObservationKind, tags: string[]): LucideIcon {
  if (kind === 'neutral') return MessageSquare;
  const table = kind === 'negative' ? NEGATIVE_ICONS : POSITIVE_ICONS;
  const first = tags.find((tag) => tag.trim());
  return (first && table[tagKey(first)]) || CircleEllipsis;
}

const svgCache = new Map<LucideIcon, Map<string, string>>();

/**
 * The icon as an SVG string drawn in its type's colour on a transparent
 * background, for Leaflet divIcons.
 */
export function observationIconSvg(kind: ObservationKind, tags: string[], size: number): string {
  const icon = observationIcon(kind, tags);
  let byStyle = svgCache.get(icon);
  if (!byStyle) {
    byStyle = new Map();
    svgCache.set(icon, byStyle);
  }
  const key = `${kind}:${size}`;
  let svg = byStyle.get(key);
  if (!svg) {
    svg = renderToStaticMarkup(
      createElement(icon, {size, color: OBSERVATION_COLORS[kind], strokeWidth: 2.5, 'aria-hidden': true}),
    );
    byStyle.set(key, svg);
  }
  return svg;
}
