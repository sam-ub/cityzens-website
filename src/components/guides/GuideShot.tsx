import {SHOT_H, SHOT_W, type Box, type Pin} from '@/data/guides';
import {cn} from '@/lib/utils';

/**
 * A guide screenshot with orange highlight boxes and numbered pins. Boxes and
 * pins are in the 800×500 screenshot's pixels and scale with the picture.
 * With `crop`, only that part of the screenshot is shown, filling the width.
 */
export function GuideShot({
  src,
  alt,
  crop,
  boxes = [],
  pins = [],
  className,
  framed = true,
}: {
  src: string;
  alt: string;
  crop?: Box;
  boxes?: Box[];
  pins?: Pin[];
  className?: string;
  framed?: boolean;
}) {
  const [cx, cy, cw, ch] = crop ?? [0, 0, SHOT_W, SHOT_H];
  // Positions as a share of the visible part, so everything scales together.
  const left = (x: number) => `${((x - cx) / cw) * 100}%`;
  const top = (y: number) => `${((y - cy) / ch) * 100}%`;
  const width = (w: number) => `${(w / cw) * 100}%`;
  const height = (h: number) => `${(h / ch) * 100}%`;
  return (
    <div
      className={cn(
        'relative w-full overflow-hidden bg-[#e9eef5]',
        framed && 'rounded-2xl border border-navy/10 shadow-[0_18px_40px_-30px_rgba(1,19,67,0.8)]',
        className,
      )}
      style={{aspectRatio: `${cw} / ${ch}`}}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        className="absolute max-w-none select-none"
        style={{left: left(0), top: top(0), width: width(SHOT_W), height: height(SHOT_H)}}
      />
      {boxes.map(([x, y, w, h], index) => (
        <span
          key={`b${index}`}
          aria-hidden
          className="absolute rounded-[10px] border-[3px] border-orange shadow-[0_0_0_4px_rgba(243,114,46,0.18)]"
          style={{left: left(x), top: top(y), width: width(w), height: height(h)}}
        />
      ))}
      {pins.map(([n, x, y]) => (
        <span
          key={`p${n}`}
          aria-hidden
          className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-orange text-[11px] font-bold text-white shadow-[0_2px_6px_rgba(1,19,67,0.35)] sm:h-7 sm:w-7 sm:text-xs"
          style={{left: left(x), top: top(y)}}
        >
          {n}
        </span>
      ))}
    </div>
  );
}
