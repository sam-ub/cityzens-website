/**
 * "Download video" for the story map: draws every frame of the story off
 * screen (render.ts) and encodes it to an MP4 in the browser with WebCodecs.
 * No screen recording and no permission prompt; the file never leaves the
 * browser.
 *
 * Photos come through /api/story-image (they don't send CORS headers, and a
 * canvas that has drawn a cross-site image without CORS can't be encoded).
 * Map tiles come straight from OpenStreetMap, which does send them.
 */
import {ArrayBufferTarget, Muxer} from 'mp4-muxer';
import {anton} from '@/lib/fonts';
import {BASEMAP_TILE_URL} from '@/lib/maps/basemap';
import {observationIconSvg} from '@/lib/observation-icons';
import {obsKey, type LatLon, type Story} from '@/lib/runs/story';
import {
  context,
  drawFrame,
  fitView,
  makeCanvas,
  timeline,
  VIDEO_FPS,
  VIDEO_H,
  VIDEO_INSETS,
  VIDEO_W,
  viewTiles,
  type Drawable,
  type MapView,
  type VideoAssets,
} from './render';

/** Average bitrate. The story is mostly still photos and slow moves, so this keeps 1080p sharp at ~35 MB a minute. */
const BITRATE = 5_000_000;

export type VideoProgress = {phase: 'loading' | 'drawing' | 'finishing'; done: number};

export class VideoUnsupportedError extends Error {
  constructor() {
    super('This browser can’t make videos. Try Chrome or Edge on a computer.');
    this.name = 'VideoUnsupportedError';
  }
}

export function canMakeVideo(): boolean {
  return typeof window !== 'undefined' && typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

/** H.264 plays everywhere (PowerPoint, phones, TVs); VP9 only where H.264 can't be encoded. */
async function pickCodec(): Promise<{codec: string; mux: 'avc' | 'vp9'} | null> {
  const tries: Array<[string, 'avc' | 'vp9']> = [
    ['avc1.640028', 'avc'],
    ['avc1.4d0028', 'avc'],
    ['avc1.420028', 'avc'],
    ['vp09.00.40.08', 'vp9'],
  ];
  for (const [codec, mux] of tries) {
    try {
      const support = await VideoEncoder.isConfigSupported({codec, width: VIDEO_W, height: VIDEO_H, bitrate: BITRATE, framerate: VIDEO_FPS});
      if (support.supported) return {codec, mux};
    } catch {
      // Try the next one.
    }
  }
  return null;
}

const viaProxy = (src: string) => (src.startsWith('/') ? src : `/api/story-image?url=${encodeURIComponent(src)}`);

async function loadBitmap(url: string, signal: AbortSignal): Promise<ImageBitmap | null> {
  try {
    const response = await fetch(url, {signal});
    if (!response.ok) return null;
    return await createImageBitmap(await response.blob());
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }
}

async function eachLimited<T>(items: T[], limit: number, run: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({length: Math.min(limit, items.length)}, async () => {
      while (next < items.length) {
        const item = items[next++];
        await run(item);
      }
    }),
  );
}

function blurredCopy(img: Drawable): Drawable {
  const w = 480;
  const h = Math.round((img.height / img.width) * w);
  const canvas = makeCanvas(w, h);
  const ctx = context(canvas);
  ctx.filter = 'blur(14px) brightness(0.55)';
  ctx.drawImage(img, -20, -20, w + 40, h + 40);
  return canvas;
}

async function svgImage(svg: string): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

async function loadFonts(): Promise<{display: string; body: string}> {
  const display = anton.style.fontFamily;
  const body = getComputedStyle(document.body).getPropertyValue('--font-sans').trim() || 'Inter, system-ui, sans-serif';
  const wanted = [`400 100px ${display}`, ...[400, 500, 600, 700, 800].map((w) => `${w} 20px ${body}`), `italic 400 20px ${body}`];
  await Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => [])));
  return {display, body};
}

async function loadAssets(
  story: Story,
  hotspotNames: Record<number, string | null>,
  signal: AbortSignal,
  progress: (done: number) => void,
): Promise<VideoAssets> {
  const photos = new Map<string, Drawable>();
  const blurred = new Map<string, Drawable>();
  const icons = new Map<string, Drawable>();
  const maps = new Map<string, {view: MapView; base: Drawable}>();

  // Every photo the slides use.
  const photoUrls = new Set<string>();
  if (story.startPhoto) photoUrls.add(story.startPhoto.src);
  for (const slide of story.slides) {
    if ((slide.kind === 'cover' || slide.kind === 'section' || slide.kind === 'finish') && slide.photo) photoUrls.add(slide.photo.src);
    if (slide.kind === 'photo') photoUrls.add(slide.photo.src);
    if (slide.kind === 'hotspot') slide.photos.forEach((o) => o.photo && photoUrls.add(o.photo));
    if (slide.kind === 'saw') slide.cards.forEach((o) => o.photo && photoUrls.add(o.photo));
  }

  // The map views, as the player frames them.
  const routePoints = story.route.map((p): LatLon => [p.lat, p.lon]);
  const views: Array<[string, MapView]> = [
    ['route', fitView(routePoints, VIDEO_INSETS.route, 18)],
    ['follow', fitView(routePoints, VIDEO_INSETS.follow, 18)],
  ];
  for (const slide of story.slides) {
    if (slide.kind !== 'hotspot') continue;
    const points: LatLon[] = [...slide.hotspot.line, ...slide.photos.map((o): LatLon => [o.lat, o.lon])];
    views.push([`${slide.measure === 'heat' ? 'heat-' : ''}hotspot-${slide.hotspot.rank}`, fitView(points.length ? points : routePoints, VIDEO_INSETS.hotspot, 18)]);
  }
  const tiles = new Map<string, ImageBitmap | null>();
  for (const [, view] of views) for (const [z, x, y] of viewTiles(view)) tiles.set(`${z}/${x}/${y}`, null);

  const total = photoUrls.size + tiles.size + 1;
  let done = 0;
  const tick = () => progress(++done / total);

  const [fonts, logo] = await Promise.all([loadFonts(), loadBitmap('/logos/cityzens_logo.png', signal)]);
  tick();

  await eachLimited([...photoUrls], 4, async (url) => {
    const img = await loadBitmap(viaProxy(url), signal);
    if (img) {
      photos.set(url, img);
      if (img.height > img.width * 1.05) blurred.set(url, blurredCopy(img));
    }
    tick();
  });

  await eachLimited([...tiles.keys()], 6, async (key) => {
    const [z, x, y] = key.split('/');
    tiles.set(key, await loadBitmap(BASEMAP_TILE_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y), signal));
    tick();
  });

  for (const [key, view] of views) {
    const canvas = makeCanvas(VIDEO_W, VIDEO_H);
    const ctx = context(canvas);
    ctx.fillStyle = '#eef1f4';
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    for (const [z, x, y, dx, dy, size] of viewTiles(view)) {
      const tile = tiles.get(`${z}/${x}/${y}`);
      // Overlap a hair so scaled tiles don't leave seams.
      if (tile) ctx.drawImage(tile, Math.floor(dx), Math.floor(dy), Math.ceil(size) + 1, Math.ceil(size) + 1);
    }
    maps.set(key, {view, base: canvas});
  }

  for (const slide of story.slides) {
    if (slide.kind !== 'hotspot') continue;
    for (const o of slide.photos) {
      const img = await svgImage(observationIconSvg(o.kind, o.tags, 60));
      if (img) icons.set(obsKey(o), img);
    }
  }

  return {photos, blurred, logo, maps, icons, fonts, hotspotNames};
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function makeStoryVideo(
  story: Story,
  hotspotNames: Record<number, string | null>,
  onProgress: (progress: VideoProgress) => void,
  signal: AbortSignal,
): Promise<Blob> {
  if (!canMakeVideo()) throw new VideoUnsupportedError();
  const codec = await pickCodec();
  if (!codec) throw new VideoUnsupportedError();

  onProgress({phase: 'loading', done: 0});
  const assets = await loadAssets(story, hotspotNames, signal, (done) => onProgress({phase: 'loading', done}));

  const canvas = makeCanvas(VIDEO_W, VIDEO_H);
  const ctx = context(canvas);
  const layerCtx = context(makeCanvas(VIDEO_W, VIDEO_H));

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {codec: codec.mux, width: VIDEO_W, height: VIDEO_H, frameRate: VIDEO_FPS},
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      failure = error;
    },
  });
  encoder.configure({codec: codec.codec, width: VIDEO_W, height: VIDEO_H, bitrate: BITRATE, framerate: VIDEO_FPS});

  const {starts, total} = timeline(story);
  const frames = Math.ceil((total / 1000) * VIDEO_FPS);
  const frameUs = 1_000_000 / VIDEO_FPS;
  try {
    for (let i = 0; i < frames; i++) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      if (failure) throw failure;
      drawFrame(ctx, layerCtx, assets, story, starts, (i * 1000) / VIDEO_FPS);
      const frame = new VideoFrame(canvas, {timestamp: Math.round(i * frameUs), duration: Math.round(frameUs)});
      encoder.encode(frame, {keyFrame: i % (VIDEO_FPS * 2) === 0});
      frame.close();
      // Keep the encoder's queue short so memory stays flat, and let the page breathe.
      while (encoder.encodeQueueSize > 6) await pause(4);
      if (i % 15 === 0) {
        onProgress({phase: 'drawing', done: i / frames});
        await pause(0);
      }
    }
    onProgress({phase: 'finishing', done: 1});
    await encoder.flush();
    if (failure) throw failure;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  muxer.finalize();
  return new Blob([muxer.target.buffer], {type: 'video/mp4'});
}
