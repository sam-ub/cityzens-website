/**
 * Draws the story map's slides onto a 1920×1080 canvas, frame by frame, for
 * "Download video". It follows the live player (RunStoryMap) slide for slide:
 * same order, timings, colours and animations. Where the player flies the
 * map between views, the video crossfades.
 *
 * Pure drawing: assets (photos, map tiles, icons, fonts) are loaded first by
 * make-video.ts and passed in.
 */
import {PM25_BANDS, pm25Band} from '@/lib/aqi';
import {HEAT_BANDS, HEAT_INDEX_NOTE, heatBand} from '@/lib/heat-index';
import {WHO_PM25_24H} from '@/lib/runs/compare-data';
import type {Hotspot} from '@/lib/runs/hotspots';
import {clock, kmText} from '@/lib/runs/report-analysis';
import {
  CHAPTER_LABEL,
  FOLLOW_MS,
  followTime,
  HOTSPOT_PHOTO_MS,
  hotspotWho,
  hotspotNameKey,
  routeColor,
  walkHeatText,
  walkWhoText,
  obsKey,
  ROUTE_DRAW_MS,
  routeIndexAt,
  SAW_PHOTO_MS,
  STORY_OBS_RADIUS_M,
  type LatLon,
  type RoutePoint,
  type Story,
  type StoryMeasure,
  type StoryObservation,
  type StorySlide,
} from '@/lib/runs/story';

export const VIDEO_W = 1920;
export const VIDEO_H = 1080;
export const VIDEO_FPS = 30;
/** Slides fade into each other over this long (ms), as in the player. */
export const FADE_MS = 900;

const CYAN = '#25A9E0';
const DEEP = '#0D4F6C';
const NAVY = '#011343';
const ORANGE = '#F3722E';
const SALMON = '#FF9B6B';
const RED = '#DC3B2A';
const TILE = 256;

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Drawable = CanvasImageSource & {width: number; height: number};

export function makeCanvas(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function context(canvas: OffscreenCanvas | HTMLCanvasElement): Ctx {
  const ctx = canvas.getContext('2d') as Ctx | null;
  if (!ctx) throw new Error('This browser cannot draw the video.');
  return ctx;
}

/* ---------- map views ---------- */

export type Insets = {top: number; right: number; bottom: number; left: number};

/** A map view: Web Mercator zoom and the world-pixel position of the frame's top-left corner. */
export type MapView = {zoom: number; ox: number; oy: number};

const worldX = (lon: number, z: number) => ((lon + 180) / 360) * TILE * 2 ** z;
const worldY = (lat: number, z: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE * 2 ** z;
};

export function project(view: MapView, lat: number, lon: number): [number, number] {
  return [worldX(lon, view.zoom) - view.ox, worldY(lat, view.zoom) - view.oy];
}

/** Fit points inside the frame, clear of the slide's panels (same trimming as the live map). */
export function fitView(points: LatLon[], insets: Insets, maxZoom: number, pad = 56): MapView {
  const lats = points.map((p) => p[0]).sort((a, b) => a - b);
  const lons = points.map((p) => p[1]).sort((a, b) => a - b);
  const q = points.length > 40 ? 0.01 : 0;
  const at = (list: number[], f: number) => list[Math.min(list.length - 1, Math.floor(f * (list.length - 1)))];
  const minLat = at(lats, q);
  const maxLat = at(lats, 1 - q);
  const minLon = at(lons, q);
  const maxLon = at(lons, 1 - q);
  const x0 = worldX(minLon, 0);
  const x1 = worldX(maxLon, 0);
  const y0 = worldY(maxLat, 0);
  const y1 = worldY(minLat, 0);
  const availW = VIDEO_W - insets.left - insets.right - pad * 2;
  const availH = VIDEO_H - insets.top - insets.bottom - pad * 2;
  const raw = Math.min(maxZoom, Math.log2(availW / Math.max(1e-9, x1 - x0)), Math.log2(availH / Math.max(1e-9, y1 - y0)));
  const zoom = Math.max(2, Math.floor(raw * 4) / 4);
  const cx = ((x0 + x1) / 2) * 2 ** zoom;
  const cy = ((y0 + y1) / 2) * 2 ** zoom;
  const rectCx = insets.left + (VIDEO_W - insets.left - insets.right) / 2;
  const rectCy = insets.top + (VIDEO_H - insets.top - insets.bottom) / 2;
  return {zoom, ox: cx - rectCx, oy: cy - rectCy};
}

/** The tiles a view needs: [z, x, y, drawX, drawY, size]. */
export function viewTiles(view: MapView): Array<[number, number, number, number, number, number]> {
  const zt = Math.max(0, Math.min(19, Math.round(view.zoom)));
  const s = 2 ** (view.zoom - zt);
  const ox = view.ox / s;
  const oy = view.oy / s;
  const n = 2 ** zt;
  const out: Array<[number, number, number, number, number, number]> = [];
  for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + VIDEO_W / s) / TILE); tx++) {
    for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + VIDEO_H / s) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      out.push([zt, ((tx % n) + n) % n, ty, (tx * TILE - ox) * s, (ty * TILE - oy) * s, TILE * s]);
    }
  }
  return out;
}

/* ---------- assets ---------- */

export type VideoAssets = {
  /** Photos by their original URL. */
  photos: Map<string, Drawable>;
  /** Blurred copies of portrait photos, for the background behind them. */
  blurred: Map<string, Drawable>;
  logo: Drawable | null;
  /** Map backgrounds, one per view key ('route', 'follow', 'hotspot-1'…), with their views. */
  maps: Map<string, {view: MapView; base: Drawable}>;
  /** Observation icons by observation key. */
  icons: Map<string, Drawable>;
  fonts: {display: string; body: string};
  hotspotNames: Record<number, string | null>;
};

export const VIDEO_INSETS: Record<'route' | 'follow' | 'hotspot', Insets> = {
  route: {top: 130, right: 90, bottom: 150, left: 760},
  follow: {top: 140, right: 70, bottom: 460, left: 580},
  hotspot: {top: 130, right: 740, bottom: 150, left: 90},
};

/* ---------- drawing helpers ---------- */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
const expoOut = (p: number) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/** Titles rise into place, as in the player: fade over 0.7 s, settle over 1 s. */
function rise(t: number, delay: number) {
  return {a: clamp01((t - delay) / 700), dy: 40 * (1 - expoOut(clamp01((t - delay) / 1000)))};
}

function font(ctx: Ctx, family: string, size: number, weight = 400, italic = false) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;
}

function spacing(ctx: Ctx, px: number) {
  if ('letterSpacing' in ctx) (ctx as {letterSpacing: string}).letterSpacing = `${px}px`;
}

function wrap(ctx: Ctx, text: string, maxW: number, maxLines = 99): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxW || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return lines;
}

function lines(ctx: Ctx, list: string[], x: number, y: number, lineH: number) {
  list.forEach((line, i) => ctx.fillText(line, x, y + i * lineH));
}

function truncate(ctx: Ctx, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** object-fit: cover, zoomed by `scale` around the centre, focused at `posY`. */
function cover(ctx: Ctx, img: Drawable, x: number, y: number, w: number, h: number, scale = 1, posY = 0.5) {
  const ratio = Math.max(w / img.width, h / img.height) * scale;
  const dw = img.width * ratio;
  const dh = img.height * ratio;
  const dx = x + (w - dw) / 2;
  // posY 0 shows the top of the photo, 1 the bottom, 0.5 the middle.
  const dy = y + (h - dh) * posY;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function contain(ctx: Ctx, img: Drawable, x: number, y: number, w: number, h: number, scale = 1) {
  const ratio = Math.min(w / img.width, h / img.height) * scale;
  const dw = img.width * ratio;
  const dh = img.height * ratio;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** A full-screen photo with the slow zoom; portrait photos sit on a blurred copy. */
function fullPhoto(ctx: Ctx, A: VideoAssets, src: string, t: number, posY = 0.4) {
  const img = A.photos.get(src);
  ctx.fillStyle = DEEP;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  if (!img) return;
  const kb = 1 + 0.08 * clamp01(t / 9000);
  if (img.height > img.width * 1.05) {
    const blur = A.blurred.get(src);
    if (blur) cover(ctx, blur, 0, 0, VIDEO_W, VIDEO_H, 1.1);
    contain(ctx, img, 0, 0, VIDEO_W, VIDEO_H, kb);
  } else {
    cover(ctx, img, 0, 0, VIDEO_W, VIDEO_H, kb, posY);
  }
}

function scrim(ctx: Ctx, strong: boolean) {
  const g = ctx.createLinearGradient(0, 0, 0, VIDEO_H);
  const c = (a: number) => `rgba(13,79,108,${a})`;
  if (strong) {
    g.addColorStop(0, c(0.35));
    g.addColorStop(0.26, c(0));
    g.addColorStop(0.46, c(0.15));
    g.addColorStop(1, c(0.92));
  } else {
    g.addColorStop(0, c(0.35));
    g.addColorStop(0.22, c(0));
    g.addColorStop(0.52, c(0));
    g.addColorStop(1, c(0.85));
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
}

function eyebrow(ctx: Ctx, A: VideoAssets, text: string, x: number, y: number, color: string, maxW = 1600, size = 17) {
  font(ctx, A.fonts.body, size, 700);
  spacing(ctx, size * 0.16);
  ctx.fillStyle = color;
  const list = wrap(ctx, text.toUpperCase(), maxW);
  lines(ctx, list, x, y, size * 1.5);
  spacing(ctx, 0);
  return list.length * size * 1.5;
}

function chip(ctx: Ctx, A: VideoAssets, text: string, x: number, y: number, bg: string, fg: string, dot?: string, size = 18) {
  font(ctx, A.fonts.body, size, 600);
  const pad = size * 0.8;
  const dotW = dot ? size * 0.8 : 0;
  const w = ctx.measureText(text).width + pad * 2 + dotW;
  const h = size * 2.1;
  rounded(ctx, x, y, w, h, h / 2, bg);
  if (dot) {
    ctx.beginPath();
    ctx.arc(x + pad + size * 0.3, y + h / 2, size * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = dot;
    ctx.fill();
  }
  ctx.fillStyle = fg;
  ctx.fillText(text, x + pad + dotW, y + (h - size) / 2 - size * 0.05);
  return w;
}

function legend(ctx: Ctx, A: VideoAssets, x: number, y: number, maxW: number, color = 'rgba(1,19,67,0.75)') {
  font(ctx, A.fonts.body, 16, 400);
  let cx = x;
  let cy = y;
  for (const band of PM25_BANDS.slice(0, 5)) {
    const label = band.label === 'Unhealthy for Sensitive Groups' ? 'Sensitive groups' : band.label;
    const w = 26 + ctx.measureText(label).width;
    if (cx + w > x + maxW) {
      cx = x;
      cy += 26;
    }
    rounded(ctx, cx, cy + 6, 20, 7, 3.5, band.color);
    ctx.fillStyle = color;
    ctx.fillText(label, cx + 26, cy);
    cx += w + 18;
  }
  return cy + 22 - y;
}

/* ---------- map layers ---------- */

function mapBase(ctx: Ctx, A: VideoAssets, key: string) {
  const map = A.maps.get(key);
  ctx.fillStyle = '#eef1f4';
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  if (!map) return null;
  ctx.drawImage(map.base, 0, 0);
  ctx.save();
  font(ctx, A.fonts.body, 14, 400);
  const credit = '© OpenStreetMap contributors';
  const w = ctx.measureText(credit).width + 16;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(VIDEO_W - w, VIDEO_H - 24, w, 24);
  ctx.fillStyle = 'rgba(1,19,67,0.7)';
  ctx.fillText(credit, VIDEO_W - w + 8, VIDEO_H - 20);
  ctx.restore();
  return map.view;
}

function metres(a: RoutePoint, b: RoutePoint) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

/** The route drawn up to `upto`, coloured by PM2.5 (or heat level), on a white halo. */
function trail(ctx: Ctx, view: MapView, route: RoutePoint[], upto: number, measure: StoryMeasure = 'pm') {
  if (upto < 1) return;
  const pts = route.slice(0, upto + 1).map((p) => project(view, p.lat, p.lon));
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 18;
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0 || metres(route[i - 1], route[i]) > 150) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.lineWidth = 9;
  let color = '';
  for (let i = 1; i < pts.length; i++) {
    if (metres(route[i - 1], route[i]) > 150) continue;
    const c = routeColor(route[i], measure);
    if (c !== color) {
      if (color) ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = c;
      ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
      color = c;
    }
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  if (color) ctx.stroke();
  ctx.restore();
}

function tipDot(ctx: Ctx, A: VideoAssets, x: number, y: number, color: string, t: number, label: string | null) {
  const phase = (t % 1600) / 1600;
  ctx.beginPath();
  ctx.arc(x, y, 14 + 26 * phase, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.5 * (1 - phase);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  if (label) {
    font(ctx, A.fonts.body, 20, 700);
    const w = ctx.measureText(label).width + 26;
    rounded(ctx, x + 22, y - 64, w, 40, 12, DEEP);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + 35, y - 54);
  }
}

function startPin(ctx: Ctx, A: VideoAssets, story: Story, view: MapView) {
  const pin = (at: LatLon, text: string, photo: Drawable | null, bg: string) => {
    const [x, y] = project(view, at[0], at[1]);
    if (photo) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y - 78, 52, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(1,19,67,0.35)';
      ctx.shadowBlur = 20;
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y - 78, 46, 0, Math.PI * 2);
      ctx.clip();
      cover(ctx, photo, x - 46, y - 124, 92, 92);
      ctx.restore();
    }
    font(ctx, A.fonts.body, 15, 700);
    const w = ctx.measureText(text).width + 22;
    rounded(ctx, x - w / 2, y - 18, w, 30, 15, bg);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x - w / 2 + 11, y - 10);
  };
  const {start, finish} = story;
  if (!start) return;
  const loop = finish != null && metres({lat: start[0], lon: start[1], pm: 0, t: 0, hi: null}, {lat: finish[0], lon: finish[1], pm: 0, t: 0, hi: null}) < 60;
  const photo = story.startPhoto ? A.photos.get(story.startPhoto.src) ?? null : null;
  pin(start, loop ? 'Start & finish' : 'Start', photo, DEEP);
  if (finish && !loop) pin(finish, 'Finish', null, '#2EA35B');
}

/* ---------- chrome ---------- */

function chrome(ctx: Ctx, A: VideoAssets, story: Story, slide: StorySlide) {
  if (A.logo && slide.kind !== 'thanks') {
    const h = 58;
    const w = (A.logo.width / A.logo.height) * (h - 12);
    rounded(ctx, 44, 36, w + 12, h, 10, '#ffffff');
    ctx.drawImage(A.logo, 50, 42, w, h - 12);
  }
  font(ctx, A.fonts.body, 19, 600);
  const name = truncate(ctx, story.run.name || 'Story map', 460);
  const chapter = CHAPTER_LABEL[slide.chapter];
  font(ctx, A.fonts.body, 19, 700);
  const nameW = ctx.measureText(name).width;
  font(ctx, A.fonts.body, 19, 400);
  const restW = ctx.measureText(`  ·  ${chapter}`).width;
  const w = nameW + restW + 44;
  const x = VIDEO_W - 44 - w;
  rounded(ctx, x, 42, w, 46, 23, 'rgba(255,255,255,0.95)');
  ctx.fillStyle = NAVY;
  font(ctx, A.fonts.body, 19, 700);
  ctx.fillText(name, x + 22, 54);
  font(ctx, A.fonts.body, 19, 400);
  ctx.fillStyle = 'rgba(1,19,67,0.8)';
  ctx.fillText(`  ·  ${chapter}`, x + 22 + nameW, 54);
}

/* ---------- slides ---------- */

function drawCover(ctx: Ctx, A: VideoAssets, story: Story, slide: Extract<StorySlide, {kind: 'cover'}>, t: number) {
  if (slide.photo) fullPhoto(ctx, A, slide.photo.src, t, 0.3);
  else {
    ctx.fillStyle = DEEP;
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  }
  scrim(ctx, true);
  const x = 96;
  font(ctx, A.fonts.display, 168);
  const title = wrap(ctx, (story.run.name || 'Untitled run').toUpperCase(), 1560);
  const lineY = VIDEO_H - 140;
  const titleY = lineY - 36 - title.length * 152;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  const r3 = rise(t, 850);
  ctx.globalAlpha = r1.a;
  eyebrow(ctx, A, slide.eyebrow, x, titleY - 48 + r1.dy, SALMON);
  ctx.globalAlpha = r2.a;
  ctx.fillStyle = '#ffffff';
  font(ctx, A.fonts.display, 168);
  lines(ctx, title, x, titleY + r2.dy, 152);
  ctx.globalAlpha = r3.a;
  font(ctx, A.fonts.body, 30, 400);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(slide.line, x, lineY + r3.dy);
  ctx.globalAlpha = 1;
}

function drawSection(ctx: Ctx, A: VideoAssets, slide: Extract<StorySlide, {kind: 'section'}>, t: number) {
  ctx.fillStyle = CYAN;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  const photo = slide.photo ? A.photos.get(slide.photo.src) : null;
  if (photo) {
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.globalCompositeOperation = 'luminosity';
    cover(ctx, photo, 0, 0, VIDEO_W, VIDEO_H, 1 + 0.08 * clamp01(t / 9000));
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, 0, VIDEO_W, 0);
  g.addColorStop(0, CYAN);
  g.addColorStop(0.55, 'rgba(37,169,224,0.82)');
  g.addColorStop(1, 'rgba(37,169,224,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

  const x = 150;
  font(ctx, A.fonts.display, 236);
  const title = wrap(ctx, slide.title.toUpperCase(), 1640);
  font(ctx, A.fonts.body, 34, 500);
  const sub = wrap(ctx, slide.text, 1100);
  const blockH = 96 + 24 + title.length * 206 + 22 + 10 + 30 + sub.length * 48;
  const top = (VIDEO_H - blockH) / 2;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  const r3 = rise(t, 850);
  ctx.globalAlpha = r1.a;
  font(ctx, A.fonts.display, 100);
  ctx.fillStyle = NAVY;
  ctx.fillText(slide.number, x, top + r1.dy);
  ctx.globalAlpha = r2.a;
  font(ctx, A.fonts.display, 236);
  ctx.fillStyle = '#ffffff';
  lines(ctx, title, x, top + 120 + r2.dy, 206);
  ctx.globalAlpha = 1;
  const ruleY = top + 120 + title.length * 206 + 22;
  const wipe = easeInOut(clamp01((t - 900) / 1100));
  if (wipe > 0) rounded(ctx, x, ruleY, 740 * wipe, 10, 5, ORANGE);
  ctx.globalAlpha = r3.a;
  font(ctx, A.fonts.body, 34, 500);
  ctx.fillStyle = '#ffffff';
  lines(ctx, sub, x, ruleY + 40 + r3.dy, 48);
  ctx.globalAlpha = 1;
  // The orange curtain wipes away to the right.
  const curtain = easeInOut(clamp01((t - 150) / 1100));
  if (curtain < 1) {
    ctx.fillStyle = ORANGE;
    ctx.fillRect(curtain * VIDEO_W * 1.01, 0, VIDEO_W, VIDEO_H);
  }
}

function drawRoute(ctx: Ctx, A: VideoAssets, story: Story, slide: Extract<StorySlide, {kind: 'route'}>, t: number) {
  const view = mapBase(ctx, A, 'route');
  if (view) {
    const k = Math.floor(clamp01(t / ROUTE_DRAW_MS) * (story.route.length - 1));
    trail(ctx, view, story.route, k);
    startPin(ctx, A, story, view);
    const tip = story.route[k];
    const [x, y] = project(view, tip.lat, tip.lon);
    tipDot(ctx, A, x, y, ORANGE, t, null);
  }
  const r = rise(t, 350);
  ctx.globalAlpha = r.a;
  const x = 80;
  const w = 600;
  const pad = 40;
  font(ctx, A.fonts.display, 64);
  const title = wrap(ctx, slide.title.toUpperCase(), w - pad * 2);
  font(ctx, A.fonts.body, 21, 400);
  const text = slide.text ? wrap(ctx, slide.text, w - pad * 2, 4) : [];
  const h = pad + 26 + 12 + title.length * 62 + 14 + text.length * 32 + 18 + 56 + pad;
  const y = VIDEO_H - 150 - h + r.dy;
  ctx.save();
  ctx.shadowColor = 'rgba(1,19,67,0.3)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  rounded(ctx, x, y, w, h, 30, '#ffffff');
  ctx.restore();
  eyebrow(ctx, A, CHAPTER_LABEL.route, x + pad, y + pad, ORANGE);
  font(ctx, A.fonts.display, 64);
  ctx.fillStyle = NAVY;
  lines(ctx, title, x + pad, y + pad + 38, 62);
  font(ctx, A.fonts.body, 21, 400);
  ctx.fillStyle = 'rgba(1,19,67,0.75)';
  const textY = y + pad + 38 + title.length * 62 + 14;
  lines(ctx, text, x + pad, textY, 32);
  legend(ctx, A, x + pad, textY + text.length * 32 + 18, w - pad * 2);
  ctx.globalAlpha = 1;
}

function drawPhoto(ctx: Ctx, A: VideoAssets, slide: Extract<StorySlide, {kind: 'photo'}>, t: number) {
  fullPhoto(ctx, A, slide.photo.src, t);
  scrim(ctx, false);
  const x = 96;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  font(ctx, A.fonts.display, 120);
  const caption = slide.photo.caption ? wrap(ctx, slide.photo.caption.toUpperCase(), 1600, 3) : [];
  const capY = VIDEO_H - 140 - caption.length * 112;
  ctx.globalAlpha = r1.a;
  eyebrow(ctx, A, `${CHAPTER_LABEL.lived} · ${slide.index + 1} of ${slide.total}`, x, capY - 46 + r1.dy, SALMON);
  ctx.globalAlpha = r2.a;
  ctx.fillStyle = '#ffffff';
  font(ctx, A.fonts.display, 120);
  lines(ctx, caption, x, capY + r2.dy, 112);
  ctx.globalAlpha = 1;
}

function followChart(ctx: Ctx, A: VideoAssets, story: Story, time: number, X: number, Y: number, W: number, H: number) {
  const air = story.air;
  const follow = story.follow;
  if (!air || !follow) return;
  const pad = {l: 56, r: 24, t: 48, b: 38};
  const from = follow.start;
  const to = follow.end;
  const vmax = Math.max(WHO_PM25_24H * 2.5, ...air.series.map((p) => p.v)) * 1.08;
  const x = (tt: number) => X + pad.l + ((tt - from) / Math.max(1, to - from)) * (W - pad.l - pad.r);
  const y = (v: number) => Y + pad.t + (1 - Math.min(v, vmax) / vmax) * (H - pad.t - pad.b);
  font(ctx, A.fonts.body, 18, 700);
  ctx.fillStyle = NAVY;
  ctx.fillText(`PM2.5, all ${air.sensors} sensor${air.sensors === 1 ? '' : 's'}, one-minute medians`, X + pad.l, Y + 16);
  font(ctx, A.fonts.body, 15, 400);
  for (const v of [0, Math.round(vmax / 2)]) {
    ctx.strokeStyle = 'rgba(1,19,67,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X + pad.l, y(v));
    ctx.lineTo(X + W - pad.r, y(v));
    ctx.stroke();
    ctx.fillStyle = 'rgba(1,19,67,0.5)';
    ctx.textAlign = 'right';
    ctx.fillText(String(v), X + pad.l - 10, y(v) - 9);
    ctx.textAlign = 'left';
  }
  for (const h of story.hotspots) {
    ctx.fillStyle = 'rgba(220,59,42,0.09)';
    ctx.fillRect(x(h.windowStart), Y + pad.t, Math.max(3, x(h.windowEnd) - x(h.windowStart)), H - pad.t - pad.b);
    font(ctx, A.fonts.body, 14, 700);
    ctx.fillStyle = '#A52A1C';
    ctx.fillText(String(h.rank), x(h.windowStart) + 4, Y + pad.t + 4);
  }
  const path = (list: Array<{t: number; v: number}>) => {
    ctx.beginPath();
    list.forEach((p, i) => (i ? ctx.lineTo(x(p.t), y(p.v)) : ctx.moveTo(x(p.t), y(p.v))));
  };
  ctx.lineJoin = 'round';
  path(air.series);
  ctx.strokeStyle = 'rgba(1,19,67,0.15)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const played = air.series.filter((p) => p.t <= time);
  if (played.length > 1) {
    path(played);
    ctx.strokeStyle = ORANGE;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(X + pad.l, y(WHO_PM25_24H));
  ctx.lineTo(X + W - pad.r, y(WHO_PM25_24H));
  ctx.stroke();
  ctx.setLineDash([]);
  font(ctx, A.fonts.body, 15, 700);
  ctx.fillStyle = NAVY;
  ctx.textAlign = 'right';
  ctx.fillText(`WHO daily guideline · ${WHO_PM25_24H}`, X + W - pad.r, y(WHO_PM25_24H) - 24);
  ctx.textAlign = 'left';
  const cx = x(time);
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, Y + pad.t);
  ctx.lineTo(cx, Y + H - pad.b);
  ctx.stroke();
  const last = played[played.length - 1]?.v ?? air.series[0]?.v ?? 0;
  ctx.beginPath();
  ctx.arc(cx, y(last), 8, 0, Math.PI * 2);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  font(ctx, A.fonts.body, 15, 400);
  ctx.fillStyle = 'rgba(1,19,67,0.55)';
  [0, 0.33, 0.66, 1].forEach((f, i) => {
    const tt = from + f * (to - from);
    ctx.textAlign = i === 0 ? 'left' : i === 3 ? 'right' : 'center';
    ctx.fillText(clock(tt), x(tt), Y + H - 26);
  });
  ctx.textAlign = 'left';
}

function drawFollow(ctx: Ctx, A: VideoAssets, story: Story, t: number) {
  const view = mapBase(ctx, A, 'follow');
  const {air, follow} = story;
  if (!air || !follow) return;
  const time = followTime(follow, clamp01(t / FOLLOW_MS));
  const k = routeIndexAt(story.route, time);
  const p = story.route[k];
  const band = pm25Band(p?.pm ?? 0);
  if (view) {
    trail(ctx, view, story.route, k);
    startPin(ctx, A, story, view);
    const [x, y] = project(view, p.lat, p.lon);
    tipDot(ctx, A, x, y, band.color, t, `${Math.round(p.pm)} µg/m³`);
  }

  // Hotspot banner while the dot is in one.
  const inHotspot = story.hotspots.find((h) => time >= h.windowStart && time <= h.windowEnd);
  if (inHotspot) {
    const name = A.hotspotNames[inHotspot.rank];
    font(ctx, A.fonts.body, 21, 700);
    const head = `Hotspot ${inHotspot.rank}${name ? ` · ${name}` : ''}`;
    const sub = `${hotspotWho(inHotspot.peak).short} · ${kmText(inHotspot.lengthM)}`;
    font(ctx, A.fonts.display, 52);
    const big = hotspotWho(inHotspot.peak).big;
    const bigW = ctx.measureText(big).width;
    font(ctx, A.fonts.body, 21, 700);
    const w = 40 + bigW + 18 + Math.max(ctx.measureText(head).width, ctx.measureText(sub).width);
    rounded(ctx, 610, 140, w, 92, 22, '#ffffff');
    font(ctx, A.fonts.display, 52);
    ctx.fillStyle = RED;
    ctx.fillText(big, 630, 158);
    font(ctx, A.fonts.body, 21, 700);
    ctx.fillStyle = NAVY;
    ctx.fillText(head, 630 + bigW + 18, 156);
    font(ctx, A.fonts.body, 19, 400);
    ctx.fillStyle = 'rgba(1,19,67,0.65)';
    ctx.fillText(sub, 630 + bigW + 18, 186);
  }

  // Left panel: the clock and the reading at the dot.
  ctx.fillStyle = CYAN;
  ctx.fillRect(0, 0, 540, VIDEO_H);
  const x = 56;
  let y = 150;
  y += eyebrow(ctx, A, `${CHAPTER_LABEL.data} · following the walk`, x, y, NAVY, 440) + 18;
  font(ctx, A.fonts.display, 88);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clock(time), x, y);
  y += 120;
  font(ctx, A.fonts.body, 21, 500);
  ctx.fillText('PM2.5 at the dot', x, y);
  y += 36;
  font(ctx, A.fonts.display, 220);
  const value = p ? String(Math.round(p.pm)) : '–';
  ctx.fillText(value, x, y);
  const vw = ctx.measureText(value).width;
  font(ctx, A.fonts.body, 28, 600);
  ctx.fillText('µg/m³', x + vw + 14, y + 168);
  y += 238;
  const ratio = (p?.pm ?? 0) / WHO_PM25_24H;
  chip(
    ctx,
    A,
    `${band.label} · ${ratio >= 1.1 ? `${ratio.toFixed(1)}× the WHO guideline` : 'within the WHO guideline'}`,
    x,
    y,
    '#ffffff',
    NAVY,
    band.color,
    17,
  );
  const tileY = VIDEO_H - 70 - 128;
  const tile = (tx: number, big: string, small: string) => {
    rounded(ctx, tx, tileY, 205, 128, 20, 'rgba(255,255,255,0.2)');
    font(ctx, A.fonts.display, 46);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(big, tx + 20, tileY + 16);
    font(ctx, A.fonts.body, 16, 500);
    lines(ctx, wrap(ctx, small, 170), tx + 20, tileY + 74, 22);
  };
  tile(x, air.mean.toFixed(1), `µg/m³ average · ${pm25Band(air.mean).label}`);
  tile(x + 225, `${Math.round(air.aboveWho)}%`, 'of readings above WHO');

  // Chart card along the bottom, legend top right.
  ctx.save();
  ctx.shadowColor = 'rgba(1,19,67,0.25)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  rounded(ctx, 576, 744, VIDEO_W - 576 - 36, 296, 28, '#ffffff');
  ctx.restore();
  followChart(ctx, A, story, time, 588, 760, VIDEO_W - 588 - 48, 270);
  rounded(ctx, VIDEO_W - 40 - 770, 120, 770, 48, 18, 'rgba(255,255,255,0.95)');
  legend(ctx, A, VIDEO_W - 40 - 770 + 20, 134, 740);
}

function obsLabel(o: StoryObservation) {
  return o.tags.join(' · ') || (o.kind === 'positive' ? 'Positive' : o.kind === 'negative' ? 'Negative' : 'Observation');
}

/** Photos that take turns: the index on show and how far the fade from the last one is. */
function turns(t: number, count: number, every: number) {
  if (!count) return {active: -1, prev: -1, fade: 1};
  const active = Math.floor(t / every) % count;
  const fade = t < every ? 1 : clamp01((t % every) / 700);
  return {active, prev: (active - 1 + count) % count, fade};
}

function drawHotspot(ctx: Ctx, A: VideoAssets, story: Story, slide: Extract<StorySlide, {kind: 'hotspot'}>, t: number) {
  const h: Hotspot = slide.hotspot;
  const heat = slide.measure === 'heat';
  const view = mapBase(ctx, A, `${heat ? 'heat-' : ''}hotspot-${h.rank}`);
  const {active, prev, fade} = turns(t, slide.photos.length, HOTSPOT_PHOTO_MS);
  if (view) {
    trail(ctx, view, story.route, story.route.length - 1, slide.measure);
    if (h.line.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(220,59,42,0.22)';
      ctx.lineWidth = 50;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      h.line.forEach(([lat, lon], i) => {
        const [x, y] = project(view, lat, lon);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }
    slide.photos.forEach((o, i) => {
      const icon = A.icons.get(obsKey(o));
      if (!icon) return;
      const [x, y] = project(view, o.lat, o.lon);
      const s = i === active ? 50 : 30;
      ctx.drawImage(icon, x - s / 2, y - s / 2, s, s);
    });
    const [px, py] = project(view, h.pin[0], h.pin[1]);
    ctx.beginPath();
    ctx.arc(px, py, 20, 0, Math.PI * 2);
    ctx.fillStyle = ORANGE;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    font(ctx, A.fonts.body, 18, 800);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(String(h.rank), px, py - 10);
    ctx.textAlign = 'left';
  }

  // Side panel.
  const X = VIDEO_W - 690;
  ctx.save();
  ctx.shadowColor = 'rgba(1,19,67,0.25)';
  ctx.shadowBlur = 40;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(X, 0, 690, VIDEO_H);
  ctx.restore();
  const x = X + 60;
  const w = 570;
  let y = 130;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  ctx.globalAlpha = r1.a;
  y += eyebrow(ctx, A, `${CHAPTER_LABEL[slide.chapter]} · ${slide.index + 1} of ${slide.total}${slide.index === 0 && slide.total > 1 ? (heat ? ' · the hottest' : ' · the worst') : ''}`, x, y + r1.dy, ORANGE, w) + 10;
  font(ctx, A.fonts.display, 84);
  ctx.fillStyle = NAVY;
  const title = wrap(ctx, (A.hotspotNames[hotspotNameKey(slide.measure, h.rank)] || `${heat ? 'Heat hotspot' : 'Hotspot'} ${h.rank}`).toUpperCase(), w, 2);
  lines(ctx, title, x, y + r1.dy, 80);
  y += title.length * 80 + 16;
  ctx.globalAlpha = r2.a;
  font(ctx, A.fonts.display, 104);
  ctx.fillStyle = RED;
  const who = heat
    ? {big: `+${h.ratio.toFixed(1)}°`, text: 'hotter than the route around it'}
    : hotspotWho(h.peak);
  const ratio = who.big;
  ctx.fillText(ratio, x, y + r2.dy);
  const rw = ctx.measureText(ratio).width;
  font(ctx, A.fonts.body, 21, 400);
  ctx.fillStyle = 'rgba(1,19,67,0.75)';
  lines(ctx, wrap(ctx, `${who.text}, over ${kmText(h.lengthM)} around ${clock(h.windowStart)}`, w - rw - 20, 3), x + rw + 20, y + 30 + r2.dy, 30);
  y += 122;
  const peak = heat ? heatBand(h.mean) : pm25Band(h.peak);
  const unit = heat ? 'logger' : 'sensor';
  const chips: Array<[string, string, string]> = [
    heat ? [`Felt like ${h.mean.toFixed(1)} °C · ${peak.label}`, peak.tint, peak.text] : [`Peak ${h.peak.toFixed(0)} µg/m³ · ${peak.label}`, peak.tint, peak.text],
    [h.confirmed ? `Seen by ${h.seenBy.length === h.passedBy.length && h.seenBy.length > 1 ? 'all ' : ''}${h.seenBy.length} ${unit}s` : `One ${unit} only`, '#eef2f7', NAVY],
  ];
  if (h.kind === 'slowed') chips.push(['The group slowed here', '#eef2f7', NAVY]);
  let cx = x;
  for (const [text, bg, fg] of chips) {
    font(ctx, A.fonts.body, 17, 600);
    const cw = ctx.measureText(text).width + 28;
    if (cx + cw > x + w) {
      cx = x;
      y += 46;
    }
    chip(ctx, A, text, cx, y + r2.dy, bg, fg, undefined, 17);
    cx += cw + 10;
  }
  y += 62;
  const context = heat ? (story.heat ? walkHeatText(story.heat) : null) : story.air ? walkWhoText(story.air.mean) : null;
  if (context) {
    font(ctx, A.fonts.body, 18, 400);
    ctx.fillStyle = 'rgba(1,19,67,0.65)';
    ctx.fillText(truncate(ctx, context, w), x, y + r2.dy);
    y += 38;
  }
  ctx.globalAlpha = 1;

  if (slide.photos.length) {
    font(ctx, A.fonts.body, 21, 700);
    ctx.fillStyle = NAVY;
    ctx.fillText('What Cityzens saw on the spot', x, y);
    y += 40;
    const ph = Math.min(380, VIDEO_H - y - (slide.photos.length > 1 ? 150 : 60));
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, ph, 24);
    ctx.clip();
    ctx.fillStyle = NAVY;
    ctx.fillRect(x, y, w, ph);
    const drawObs = (i: number, alpha: number) => {
      const o = slide.photos[i];
      const img = o.photo ? A.photos.get(o.photo) : null;
      if (!img) return;
      ctx.globalAlpha = alpha;
      cover(ctx, img, x, y, w, ph);
      ctx.globalAlpha = 1;
    };
    if (fade < 1) drawObs(prev, 1);
    drawObs(active, fade);
    const g = ctx.createLinearGradient(0, y + ph - 90, 0, y + ph);
    g.addColorStop(0, 'rgba(1,19,67,0)');
    g.addColorStop(1, 'rgba(1,19,67,0.9)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y + ph - 90, w, 90);
    const o = slide.photos[active];
    font(ctx, A.fonts.body, 19, 700);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncate(ctx, obsLabel(o), w - 260), x + 22, y + ph - 40);
    font(ctx, A.fonts.body, 18, 400);
    ctx.textAlign = 'right';
    ctx.fillText(
      heat ? (Number.isFinite(o.t) ? clock(o.t) ?? '' : '') : `PM2.5 here ${Math.round(o.pm)}${Number.isFinite(o.t) ? ` · ${clock(o.t)}` : ''}`,
      x + w - 22,
      y + ph - 40,
    );
    ctx.textAlign = 'left';
    ctx.restore();
    y += ph + 18;
    if (slide.photos.length > 1) {
      const n = slide.photos.length;
      const tw = (w - (n - 1) * 14) / n;
      slide.photos.forEach((ob, i) => {
        const img = ob.photo ? A.photos.get(ob.photo) : null;
        const tx = x + i * (tw + 14);
        if (i === active) rounded(ctx, tx - 5, y - 5, tw + 10, 110, 16, ORANGE);
        ctx.save();
        ctx.globalAlpha = i === active ? 1 : 0.55;
        ctx.beginPath();
        ctx.roundRect(tx, y, tw, 100, 12);
        ctx.clip();
        if (img) cover(ctx, img, tx, y, tw, 100);
        ctx.restore();
      });
    }
  } else {
    font(ctx, A.fonts.body, 21, 400);
    ctx.fillStyle = 'rgba(1,19,67,0.7)';
    const text = slide.logged
      ? `Logged here: ${slide.tags
          .slice(0, 4)
          .map(([tag, count]) => `${tag.toLowerCase()} ×${count}`)
          .join(', ')}.`
      : `No app observations were logged within ${STORY_OBS_RADIUS_M} m of the sensors here.`;
    lines(ctx, wrap(ctx, text, w), x, y, 32);
  }
}

function drawNoHotspots(ctx: Ctx, A: VideoAssets, slide: Extract<StorySlide, {kind: 'no-hotspots'}>, t: number) {
  ctx.fillStyle = '#f5f7fb';
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  const x = 150;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  const r3 = rise(t, 850);
  const heat = slide.measure === 'heat';
  font(ctx, A.fonts.display, 140);
  const title = wrap(ctx, heat ? 'NO HEAT HOTSPOTS STOOD OUT' : 'NO HOTSPOTS STOOD OUT', 1500);
  font(ctx, A.fonts.body, 30, 400);
  const text = wrap(
    ctx,
    heat
      ? `No stretch of this route felt clearly hotter than the rest of it${slide.typical != null ? ` (typical feels-like ${slide.typical.toFixed(1)} °C)` : ''}. The heat was much the same all the way round.`
      : `No stretch of this route was clearly worse than the rest of it${slide.typical != null ? ` (typical level ${slide.typical.toFixed(0)} µg/m³)` : ''}. The air was much the same all the way round.`,
    1200,
  );
  const top = (VIDEO_H - (40 + title.length * 130 + 30 + text.length * 44)) / 2;
  ctx.globalAlpha = r1.a;
  eyebrow(ctx, A, CHAPTER_LABEL[slide.chapter], x, top + r1.dy, ORANGE);
  ctx.globalAlpha = r2.a;
  font(ctx, A.fonts.display, 140);
  ctx.fillStyle = NAVY;
  lines(ctx, title, x, top + 40 + r2.dy, 130);
  ctx.globalAlpha = r3.a;
  font(ctx, A.fonts.body, 30, 400);
  ctx.fillStyle = 'rgba(1,19,67,0.75)';
  lines(ctx, text, x, top + 70 + title.length * 130 + r3.dy, 44);
  ctx.globalAlpha = 1;
}

function drawSaw(ctx: Ctx, A: VideoAssets, slide: Extract<StorySlide, {kind: 'saw'}>, t: number) {
  ctx.fillStyle = '#f5f7fb';
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  const {active, prev, fade} = turns(t, slide.cards.length, SAW_PHOTO_MS);
  const tone = (o: StoryObservation) =>
    o.kind === 'positive'
      ? {ring: '#2EA35B', bg: '#E6F6EC', fg: '#1E7A45', label: 'What’s working'}
      : {ring: ORANGE, bg: '#FDEFE7', fg: '#9C4E0C', label: 'Needs fixing'};

  // Mosaic on the right; the spotlight moves from photo to photo.
  const cols = 4;
  const gx = 700;
  const gw = VIDEO_W - gx - 80;
  const gap = 28;
  const tw = (gw - gap * (cols - 1)) / cols;
  const th = tw * (4 / 3);
  const rows = Math.ceil(slide.cards.length / cols);
  const gy = (VIDEO_H - (rows * th + (rows - 1) * gap)) / 2;
  const order = slide.cards.map((_, i) => i).filter((i) => i !== active);
  if (active >= 0) order.push(active);
  for (const i of order) {
    const o = slide.cards[i];
    const img = o.photo ? A.photos.get(o.photo) : null;
    const tx = gx + (i % cols) * (tw + gap);
    const ty = gy + Math.floor(i / cols) * (th + gap);
    const on = i === active ? fade : i === prev ? 1 - fade : 0;
    const s = 1 + 0.07 * easeOut(on);
    ctx.save();
    ctx.translate(tx + tw / 2, ty + th / 2);
    ctx.scale(s, s);
    ctx.globalAlpha = 0.45 + 0.55 * on;
    rounded(ctx, -tw / 2 - 5, -th / 2 - 5, tw + 10, th + 10, 22, tone(o).ring);
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -th / 2, tw, th, 18);
    ctx.clip();
    if (img) {
      if (on < 1) ctx.filter = `grayscale(${0.5 * (1 - on)})`;
      cover(ctx, img, -tw / 2, -th / 2, tw, th);
      ctx.filter = 'none';
    }
    ctx.restore();
  }

  // Text on the left.
  const x = 80;
  const w = 560;
  font(ctx, A.fonts.display, 88);
  const title = wrap(ctx, `${slide.total} THINGS LOGGED ON THE ROUTE`, w);
  let y = (VIDEO_H - (30 + title.length * 84 + 24 + 46 + 36 + 260 + 60)) / 2;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  ctx.globalAlpha = r1.a;
  y += eyebrow(ctx, A, `${CHAPTER_LABEL.data} · what Cityzens saw`, x, y + r1.dy, ORANGE, w) + 10;
  font(ctx, A.fonts.display, 88);
  ctx.fillStyle = NAVY;
  lines(ctx, title, x, y + r1.dy, 84);
  y += title.length * 84 + 24;
  ctx.globalAlpha = r2.a;
  const cw = chip(ctx, A, `${slide.positive} what’s working`, x, y + r2.dy, '#E6F6EC', '#1E7A45', undefined, 18);
  chip(ctx, A, `${slide.negative} needs fixing`, x + cw + 10, y + r2.dy, '#FDEFE7', '#9C4E0C', undefined, 18);
  y += 46 + 36;
  ctx.globalAlpha = 1;
  const caption = (i: number, alpha: number) => {
    const o = slide.cards[i];
    if (!o) return;
    const c = tone(o);
    ctx.globalAlpha = alpha;
    let cy = y;
    chip(ctx, A, c.label, x, cy, c.bg, c.fg, undefined, 17);
    cy += 52;
    font(ctx, A.fonts.body, 34, 700);
    ctx.fillStyle = NAVY;
    const head = wrap(ctx, obsLabel(o), w, 2);
    lines(ctx, head, x, cy, 44);
    cy += head.length * 44 + 8;
    if (o.description?.trim()) {
      font(ctx, A.fonts.body, 26, 400, true);
      ctx.fillStyle = 'rgba(1,19,67,0.8)';
      const quote = wrap(ctx, `“${o.description.trim()}”`, w, 2);
      lines(ctx, quote, x, cy, 36);
      cy += quote.length * 36 + 8;
    }
    font(ctx, A.fonts.body, 20, 400);
    ctx.fillStyle = 'rgba(1,19,67,0.65)';
    ctx.fillText(`PM2.5 here ${Math.round(o.pm)} µg/m³${Number.isFinite(o.t) ? ` · ${clock(o.t)}` : ''}`, x, cy);
    ctx.globalAlpha = 1;
  };
  if (fade < 1) caption(prev, 1 - fade);
  caption(active, fade);
  font(ctx, A.fonts.body, 16, 400);
  ctx.fillStyle = 'rgba(1,19,67,0.55)';
  lines(ctx, wrap(ctx, `Each one was logged in the Cityzens app within ${STORY_OBS_RADIUS_M} m of a sensor reading.`, w), x, y + 280, 24);
}

function drawFinish(ctx: Ctx, A: VideoAssets, slide: Extract<StorySlide, {kind: 'finish'}>, t: number) {
  if (slide.photo) fullPhoto(ctx, A, slide.photo.src, t, 0.35);
  else {
    ctx.fillStyle = DEEP;
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  }
  scrim(ctx, true);
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  ctx.globalAlpha = r1.a;
  eyebrow(ctx, A, `Finish line${slide.time ? ` · ${slide.time}` : ''}`, 96, VIDEO_H - 140 - 190 - 46 + r1.dy, SALMON);
  ctx.globalAlpha = r2.a;
  font(ctx, A.fonts.display, 200);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('WE MADE IT.', 96, VIDEO_H - 140 - 190 + r2.dy);
  ctx.globalAlpha = 1;
}

function drawThanks(ctx: Ctx, A: VideoAssets, slide: Extract<StorySlide, {kind: 'thanks'}>, t: number) {
  ctx.fillStyle = CYAN;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  const x = 150;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  const r3 = rise(t, 850);
  font(ctx, A.fonts.body, 30, 500);
  const text = wrap(ctx, 'Every reading and every photo in this story was collected by young people walking their own streets.', 1100);
  const blockH = 100 + 36 + 2 * 180 + 30 + text.length * 44 + 44 + 130;
  let y = (VIDEO_H - blockH) / 2;
  ctx.globalAlpha = r1.a;
  if (A.logo) {
    const h = 100;
    const w = (A.logo.width / A.logo.height) * (h - 20);
    rounded(ctx, x, y + r1.dy, w + 20, h, 14, '#ffffff');
    ctx.drawImage(A.logo, x + 10, y + 10 + r1.dy, w, h - 20);
  }
  y += 136;
  ctx.globalAlpha = r2.a;
  font(ctx, A.fonts.display, 200);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('THANK YOU,', x, y + r2.dy);
  ctx.fillStyle = NAVY;
  ctx.fillText('CITYZENS', x, y + 180 + r2.dy);
  y += 2 * 180 + 30;
  font(ctx, A.fonts.body, 30, 500);
  ctx.fillStyle = '#ffffff';
  lines(ctx, text, x, y + r2.dy, 44);
  y += text.length * 44 + 44;
  ctx.globalAlpha = r3.a;
  if (slide.facts.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(x, y + r3.dy, Math.min(1500, slide.facts.length * 330), 2);
    slide.facts.forEach((fact, i) => {
      const fx = x + i * 330;
      font(ctx, A.fonts.display, 76);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(fact.value, fx, y + 30 + r3.dy);
      font(ctx, A.fonts.body, 21, 500);
      ctx.fillText(fact.label, fx, y + 118 + r3.dy);
    });
  }
  ctx.globalAlpha = 1;
}

/** How hot the walk felt: the heat-index summary, as on the player. */
function drawHeatGlance(ctx: Ctx, A: VideoAssets, story: Story, t: number) {
  const heat = story.heat;
  ctx.fillStyle = '#FFF7EC';
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  if (!heat) return;
  const x = 150;
  const r1 = rise(t, 350);
  const r2 = rise(t, 600);
  const r3 = rise(t, 850);
  const typical = heatBand(heat.typical);
  const top = heatBand(heat.max);
  const hot = heat.minutes.slice(2).reduce((sum, m) => sum + m, 0);
  let y = 190;
  ctx.globalAlpha = r1.a;
  y += eyebrow(ctx, A, `${CHAPTER_LABEL.heat} · how hot it felt`, x, y + r1.dy, ORANGE) + 16;
  font(ctx, A.fonts.body, 30, 500);
  ctx.fillStyle = NAVY;
  ctx.fillText('The walk mostly felt like', x, y + r1.dy);
  y += 50;
  ctx.globalAlpha = r2.a;
  font(ctx, A.fonts.display, 210);
  ctx.fillStyle = typical.text;
  const big = `${heat.typical.toFixed(1)} °C`;
  ctx.fillText(big, x, y + r2.dy);
  y += 230;
  chip(ctx, A, `${typical.label} · in the shade`, x, y + r2.dy, '#ffffff', NAVY, typical.color, 22);
  y += 90;
  ctx.globalAlpha = r3.a;
  const tile = (tx: number, value: string, label: string, color: string) => {
    rounded(ctx, tx, y + r3.dy, 360, 140, 22, '#ffffff');
    rounded(ctx, tx, y + r3.dy, 8, 140, 4, color);
    font(ctx, A.fonts.display, 62);
    ctx.fillStyle = NAVY;
    ctx.fillText(value, tx + 30, y + 18 + r3.dy);
    font(ctx, A.fonts.body, 19, 500);
    ctx.fillStyle = 'rgba(1,19,67,0.65)';
    ctx.fillText(label, tx + 30, y + 98 + r3.dy);
  };
  tile(x, `${heat.max.toFixed(1)} °C`, `hottest · ${top.label}`, top.color);
  tile(x + 390, hot >= 0.5 ? `${Math.round(hot)} min` : 'None', 'at Extreme caution or worse', hot >= 0.5 ? HEAT_BANDS[2].color : HEAT_BANDS[0].color);
  tile(x + 780, String(heat.loggers), `heat logger${heat.loggers === 1 ? '' : 's'} carried`, CYAN);
  y += 180;
  // Time at each level.
  const total = heat.minutes.reduce((sum, m) => sum + m, 0);
  const barW = 1170;
  if (total > 0) {
    let bx = x;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y + r3.dy, barW, 22, 11);
    ctx.clip();
    heat.minutes.forEach((m, i) => {
      const w = (m / total) * barW;
      ctx.fillStyle = HEAT_BANDS[i].color;
      ctx.fillRect(bx, y + r3.dy, w, 22);
      bx += w;
    });
    ctx.restore();
  }
  y += 40;
  font(ctx, A.fonts.body, 18, 500);
  let cx = x;
  HEAT_BANDS.forEach((band, i) => {
    const text = `${band.label} · ${Math.round(heat.minutes[i])} min`;
    ctx.globalAlpha = r3.a * (heat.minutes[i] >= 0.5 ? 1 : 0.45);
    rounded(ctx, cx, y + 6 + r3.dy, 16, 16, 8, band.color);
    ctx.fillStyle = NAVY;
    ctx.fillText(text, cx + 24, y + 4 + r3.dy);
    cx += ctx.measureText(text).width + 56;
  });
  ctx.globalAlpha = r3.a;
  y += 56;
  font(ctx, A.fonts.body, 19, 400);
  ctx.fillStyle = 'rgba(1,19,67,0.6)';
  lines(ctx, wrap(ctx, HEAT_INDEX_NOTE, 1200), x, y + r3.dy, 28);
  ctx.globalAlpha = 1;
}

/** One slide at `t` ms into it. */
export function drawSlide(ctx: Ctx, A: VideoAssets, story: Story, slide: StorySlide, t: number) {
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  switch (slide.kind) {
    case 'cover':
      drawCover(ctx, A, story, slide, t);
      break;
    case 'section':
      drawSection(ctx, A, slide, t);
      break;
    case 'route':
      drawRoute(ctx, A, story, slide, t);
      break;
    case 'photo':
      drawPhoto(ctx, A, slide, t);
      break;
    case 'follow':
      drawFollow(ctx, A, story, t);
      break;
    case 'hotspot':
      drawHotspot(ctx, A, story, slide, t);
      break;
    case 'no-hotspots':
      drawNoHotspots(ctx, A, slide, t);
      break;
    case 'heat-glance':
      drawHeatGlance(ctx, A, story, t);
      break;
    case 'saw':
      drawSaw(ctx, A, slide, t);
      break;
    case 'finish':
      drawFinish(ctx, A, slide, t);
      break;
    case 'thanks':
      drawThanks(ctx, A, slide, t);
      break;
  }
  chrome(ctx, A, story, slide);
  ctx.restore();
}

/** Where each slide starts in the video (ms), and the total length. */
export function timeline(story: Story) {
  const starts: number[] = [];
  let at = 0;
  for (const slide of story.slides) {
    starts.push(at);
    at += slide.duration;
  }
  return {starts, total: at};
}

/**
 * The frame at `time` ms: the current slide, faded in over the last one for
 * its first FADE_MS. `layer` is a spare canvas the size of the frame.
 */
export function drawFrame(ctx: Ctx, layerCtx: Ctx, A: VideoAssets, story: Story, starts: number[], time: number) {
  let i = starts.length - 1;
  while (i > 0 && starts[i] > time) i--;
  const t = time - starts[i];
  const slide = story.slides[i];
  if (i > 0 && t < FADE_MS) {
    const before = story.slides[i - 1];
    drawSlide(ctx, A, story, before, before.duration + t);
    drawSlide(layerCtx, A, story, slide, t);
    ctx.save();
    ctx.globalAlpha = t / FADE_MS;
    ctx.drawImage(layerCtx.canvas, 0, 0);
    ctx.restore();
  } else {
    drawSlide(ctx, A, story, slide, t);
  }
}
