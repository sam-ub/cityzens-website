import Image from 'next/image';
import {cn} from '@/lib/utils';
import {anton} from '@/lib/fonts';

/* A tilted wall of photo columns that drift up and down at different speeds,
   with the odd placard quote mixed in. Every photo keeps its own shape (a
   landscape photo gets a landscape tile, a portrait one a portrait tile), so
   nothing is cropped away. Each photo appears in one column only; a column
   repeats itself just to loop. On large screens the wall fills the right-hand
   side of its (relative, overflow-hidden) parent; on small screens it is a band
   under the copy. Hovering pauses it. Pure CSS, so it renders on the server. */

export type WallItem =
  | {
      kind: 'photo';
      id: string;
      src: string;
      alt: string;
      title?: string;
      /** Width ÷ height of the photo, so its tile matches its shape. Defaults to 3:2. */
      ratio?: number;
      /** False for hosts next/image is not set up for. */
      optimize?: boolean;
    }
  | {kind: 'quote'; id: string; text: string; meta: string; tone: 'cyan' | 'ink' | 'white'};

const COLUMNS = 4;
const DEFAULT_RATIO = 3 / 2;
const QUOTE_RATIO = 280 / 270;
/** A column (at 280px wide) must be at least this tall so a tile never shows twice on screen at once. */
const MIN_COLUMN = 900;
const GAP = 20;
const DURATIONS = [46, 58, 52, 64];
const QUOTE_TONES = {
  cyan: 'bg-cyan text-[#04121C]',
  ink: 'bg-[#140A04] text-white',
  white: 'bg-white text-[#140A04]',
} as const;

const ratioOf = (item: WallItem) => (item.kind === 'quote' ? QUOTE_RATIO : item.ratio ?? DEFAULT_RATIO);
const heightOf = (column: WallItem[]) => column.reduce((sum, item) => sum + 280 / ratioOf(item) + GAP, 0);

/** Deals items into columns in order, so a hand-arranged list keeps its arrangement. */
function toColumns(items: WallItem[]): WallItem[][] {
  const columns: WallItem[][] = Array.from({length: COLUMNS}, () => []);
  items.forEach((item, i) => columns[Math.floor((i * COLUMNS) / items.length)].push(item));
  return columns.filter((column) => column.length);
}

function Tile({item, hidden}: {item: WallItem; hidden: boolean}) {
  const shape = 'mb-3 w-full shrink-0 rounded-2xl shadow-[0_18px_36px_rgba(20,10,4,0.35)] lg:mb-5';
  const style = {aspectRatio: String(ratioOf(item))};

  if (item.kind === 'quote') {
    return (
      <blockquote
        aria-hidden={hidden || undefined}
        className={cn('cz-tw-item m-0 flex flex-col justify-between p-4 lg:p-5', shape, QUOTE_TONES[item.tone])}
        style={style}
      >
        <span className={cn(anton.className, 'text-xl uppercase leading-[1.04] lg:text-[30px]')}>“{item.text}”</span>
        <span className="text-[11px] font-bold lg:text-xs">{item.meta}</span>
      </blockquote>
    );
  }
  return (
    <figure aria-hidden={hidden || undefined} className={cn('cz-tw-item relative m-0 overflow-hidden bg-[#140A04]', shape)} style={style}>
      {item.optimize === false ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.src} alt={hidden ? '' : item.alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Image
          src={item.src}
          alt={hidden ? '' : item.alt}
          fill
          quality={85}
          sizes="(min-width: 1536px) 320px, (min-width: 1024px) 280px, 190px"
          className="object-cover"
        />
      )}
      {item.title ? (
        <figcaption className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/75 to-transparent px-3.5 pb-3 pt-9 text-xs font-extrabold leading-snug text-white lg:text-sm">
          {item.title}
        </figcaption>
      ) : null}
    </figure>
  );
}

export function TiltedPhotoWall({
  items,
  columns: given,
  className,
}: {
  items?: WallItem[];
  /** Columns arranged by hand. Without them, `items` are dealt into four columns. */
  columns?: WallItem[][];
  className?: string;
}) {
  const columns = (given ?? toColumns(items ?? [])).map((column) => {
    // A short column (only a few photos to show) repeats until it is tall enough to loop cleanly.
    const out = [...column];
    while (column.length && heightOf(out) < MIN_COLUMN) out.push(...column);
    return out;
  });
  if (!columns.length) return null;

  return (
    <div
      className={cn(
        'cz-tw relative h-[440px] overflow-hidden lg:absolute lg:inset-y-0 lg:left-[calc(50%-160px)] lg:right-0 lg:h-auto',
        className,
      )}
    >
      <style>{`
        @keyframes cz-tw-up { from { transform: translateY(0); } to { transform: translateY(-50%); } }
        @keyframes cz-tw-down { from { transform: translateY(-50%); } to { transform: translateY(0); } }
        .cz-tw-col { animation: cz-tw-up 50s linear infinite; }
        .cz-tw-col.cz-tw-rev { animation-name: cz-tw-down; }
        .cz-tw:hover .cz-tw-col { animation-play-state: paused; }
        .cz-tw-item { transition: transform .35s cubic-bezier(.16,1,.3,1); }
        .cz-tw-item:hover { transform: scale(1.04); z-index: 2; }
      `}</style>

      <div className="absolute left-1/2 top-1/2 flex h-[170%] -translate-x-1/2 -translate-y-1/2 rotate-[8deg] items-start gap-3 lg:left-10 lg:translate-x-0 lg:gap-5">
        {columns.map((column, c) => (
          <div
            key={c}
            className={cn('cz-tw-col flex w-[190px] shrink-0 flex-col lg:w-[280px] 2xl:w-[320px]', c % 2 === 1 && 'cz-tw-rev')}
            style={{animationDuration: `${DURATIONS[c % DURATIONS.length]}s`}}
          >
            {/* Rendered twice so the -50% slide loops without a jump; the copy is hidden from assistive tech. */}
            {[0, 1].map((copy) =>
              column.map((item, r) => <Tile key={`${copy}-${r}-${item.id}`} item={item} hidden={copy === 1} />),
            )}
          </div>
        ))}
      </div>

      {/* The wall melts into the section instead of ending at a hard edge. */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden w-56 bg-gradient-to-r from-orange to-transparent lg:block" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-orange to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-orange to-transparent" />
    </div>
  );
}
