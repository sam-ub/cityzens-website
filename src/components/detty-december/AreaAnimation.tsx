'use client';

import {useEffect, useRef, useState} from 'react';
import {Pause, Play} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {
  gradientCss,
  imageUrl,
  rangeFor,
  type AreaOut,
  type ColourScale,
  type GeoJsonGeometry,
  type Layer,
  type LayerImages,
} from '@/lib/detty-december';

const BOX_W = 1000;
const BOX_H = 625; // 16:10

type View = {west: number; north: number; spanLon: number; spanLat: number};

/** A 16:10 window around the area, padded, in degrees. */
function viewFor(area: AreaOut): View {
  const [[s, w], [n, e]] = area.bounds;
  const cos = Math.cos((((s + n) / 2) * Math.PI) / 180);
  let spanLat = Math.max(n - s, 0.004) * 1.3;
  let spanLon = Math.max(e - w, 0.004 / cos) * 1.3;
  // Widen whichever side is short so the window is 16:10 on the ground.
  if (spanLon * cos < spanLat * (BOX_W / BOX_H)) spanLon = (spanLat * (BOX_W / BOX_H)) / cos;
  else spanLat = (spanLon * cos) / (BOX_W / BOX_H);
  return {west: (w + e) / 2 - spanLon / 2, north: (s + n) / 2 + spanLat / 2, spanLon, spanLat};
}

function rings(geometry: GeoJsonGeometry): number[][][] {
  const c = geometry.coordinates as number[][][] | number[][][][];
  if (geometry.type === 'Polygon') return c as number[][][];
  if (geometry.type === 'MultiPolygon') return (c as number[][][][]).flat();
  return [];
}

/** The chosen area's own slice of the heat images, played year by year (the
    same images as the big map, cropped with CSS so nothing extra loads). */
export function AreaAnimation({
  area,
  images,
  layer,
  scale,
  yearIndex,
  playing,
  onTogglePlay,
  onPickYear,
}: {
  area: AreaOut;
  images: LayerImages;
  layer: Layer;
  scale: ColourScale;
  yearIndex: number;
  playing: boolean;
  onTogglePlay: () => void;
  onPickYear: (index: number) => void;
}) {
  const t = useTranslations('DettyDecember');
  const view = viewFor(area);
  const [[S, W], [N, E]] = images[layer].bounds;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const imageStyle = {
    left: `${((W - view.west) / view.spanLon) * 100}%`,
    top: `${((view.north - N) / view.spanLat) * 100}%`,
    width: `${((E - W) / view.spanLon) * 100}%`,
    height: `${((N - S) / view.spanLat) * 100}%`,
  };
  // Show each 30 m cell as a crisp square once it is bigger than a few pixels.
  const cellsAcross = view.spanLon / ((E - W) / (layer === 'lst' ? 6078 : 331 * 5));
  const crisp = width / cellsAcross > 2.5;
  const px = (lon: number) => ((lon - view.west) / view.spanLon) * BOX_W;
  const py = (lat: number) => ((view.north - lat) / view.spanLat) * BOX_H;
  const outline = rings(area.geometry)
    .map((ring) => ring.map(([lon, lat], i) => `${i ? 'L' : 'M'}${px(lon).toFixed(1)},${py(lat).toFixed(1)}`).join('') + 'Z')
    .join('');
  const [lo, hi] = rangeFor(images, layer, yearIndex, scale);

  return (
    <div>
      <div ref={box} className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#c9d7e6]">
        {images.years.map((year, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${layer}-${scale}-${year}`}
            src={imageUrl(layer, year, scale)}
            alt=""
            draggable={false}
            className="absolute max-w-none select-none transition-opacity duration-500"
            style={{...imageStyle, opacity: i === yearIndex ? 1 : 0, imageRendering: crisp ? 'pixelated' : 'auto'}}
          />
        ))}
        <svg viewBox={`0 0 ${BOX_W} ${BOX_H}`} className="absolute inset-0 h-full w-full" aria-hidden>
          <path d={outline} fill="none" stroke="#ffffff" strokeWidth={7} strokeOpacity={0.85} strokeLinejoin="round" />
          <path d={outline} fill="none" stroke="#011343" strokeWidth={3} strokeDasharray="12 9" strokeLinejoin="round" />
        </svg>
        <div className="absolute left-3 top-3 rounded-lg bg-navy/85 px-2.5 py-1 font-display text-lg font-bold tabular-nums text-white">
          {images.years[yearIndex]}
        </div>
        <button
          type="button"
          onClick={onTogglePlay}
          className="absolute bottom-3 left-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-orange px-3.5 text-sm font-semibold text-white shadow-md hover:bg-orange-600"
        >
          {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          {playing ? t('controls.pause') : t('controls.play')}
        </button>
      </div>
      <ScaleBar stops={images.stops} lo={lo} hi={hi} className="mt-2" />
      <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label={t('controls.year')}>
        {images.years.map((year, i) => (
          <button
            key={year}
            type="button"
            onClick={() => onPickYear(i)}
            aria-pressed={i === yearIndex}
            className={
              i === yearIndex
                ? 'min-h-[32px] rounded-full bg-navy px-2.5 text-xs font-semibold text-white'
                : 'min-h-[32px] rounded-full bg-navy/5 px-2.5 text-xs font-semibold text-navy/70 hover:bg-navy/10'
            }
          >
            {year}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The colour ramp with its low, middle and high values, as in the GIS legends. */
export function ScaleBar({
  stops,
  lo,
  hi,
  className,
}: {
  stops: LayerImages['stops'];
  lo: number;
  hi: number;
  className?: string;
}) {
  const fmt = (v: number) => (hi - lo < 3 ? v.toFixed(2) : v.toFixed(1));
  return (
    <div className={className}>
      <div className="h-2.5 rounded-full" style={{background: gradientCss(stops)}} />
      <div className="mt-1 flex justify-between text-[10.5px] tabular-nums text-navy/65">
        <span>{fmt(lo)}°C</span>
        <span>{fmt((lo + hi) / 2)}</span>
        <span>{fmt(hi)}°C</span>
      </div>
    </div>
  );
}
