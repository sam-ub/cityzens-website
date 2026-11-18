/**
 * Blog helpers shared by the public pages and the dashboard, plus the mapping
 * from the blog API (cityzen_backend app/modules/blog) to the `BlogPost`
 * shape the screens use.
 */
import {hubs} from '@/data/hubs';
import type {BlogAuthor, BlogCategory, BlogPost, BlogStatus} from '@/data/blog';
import {apiFetch, BLOG, isApiError, type BlogCategoryKey, type BlogHubOut, type BlogPostCardOut, type BlogPostOut, type BlogPostPublicOut} from '@/lib/api';

/** How long the public blog may show a cached list before asking the API again. */
const PUBLIC_REVALIDATE_SECONDS = 60;

/** Published posts, newest first. Empty (not an error page) when the API can't be reached. */
export async function getPublishedPosts(limit = 100): Promise<BlogPost[]> {
  try {
    const posts = await apiFetch<BlogPostCardOut[]>(`${BLOG.published}?limit=${limit}`, {next: {revalidate: PUBLIC_REVALIDATE_SECONDS}});
    return posts.map(fromApi);
  } catch (error) {
    console.error('[blog] could not load published posts', error);
    return [];
  }
}

export async function getPublishedPost(slug: string): Promise<BlogPost | null> {
  try {
    return fromApi(await apiFetch<BlogPostPublicOut>(BLOG.bySlug(slug), {next: {revalidate: PUBLIC_REVALIDATE_SECONDS}}));
  } catch (error) {
    if (!isApiError(error) || error.status !== 404) console.error('[blog] could not load post', slug, error);
    return null;
  }
}

// ---------------------------------------------------------------- API mapping

/** The API stores category keys; the screens show these labels. */
const CATEGORY_LABEL: Record<BlogCategoryKey, BlogCategory> = {
  lived_experience: 'Lived experience',
  citizen_science: 'Citizen science',
  field_notes: 'Field notes',
  hubs: 'Hubs',
  climate: 'Cityzens for climate',
};

export function categoryKey(label: BlogCategory): BlogCategoryKey {
  return (Object.keys(CATEGORY_LABEL) as BlogCategoryKey[]).find((key) => CATEGORY_LABEL[key] === label) ?? 'lived_experience';
}

const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin',
  hub_supervisor: 'Supervisor',
  comms: 'Cityzens team',
  hub_coordinator: 'Hub coordinator',
  run_leader: 'Run leader',
  run_tracker: 'Run tracker',
  runner: 'Cityzen',
};

/** The blog names hubs by our local id (its city page) when it knows the city, else by the city itself. */
function hubKey(hub: BlogHubOut | null): string | null {
  if (!hub) return null;
  const city = (hub.city ?? '').toLowerCase();
  const name = (hub.name ?? '').toLowerCase();
  const local = hubs.find((h) => (city && h.city.toLowerCase() === city) || (name && h.name.toLowerCase() === name));
  return local?.id ?? hub.city ?? hub.name ?? null;
}

/** Any API post (card, public or dashboard) as a `BlogPost`. */
export function fromApi(post: BlogPostCardOut | BlogPostPublicOut | BlogPostOut): BlogPost {
  const full = 'status' in post ? post : null;
  const body = 'body' in post ? post.body : '';
  const run = 'run' in post ? post.run : null;
  return {
    id: String(post.id),
    slug: post.slug,
    title: post.title,
    summary: post.summary,
    body,
    cover: post.cover_url ?? '',
    category: CATEGORY_LABEL[post.category] ?? 'Lived experience',
    tags: post.tags,
    hubId: hubKey(post.hub),
    authorId: post.author.id == null ? '' : String(post.author.id),
    author: {
      name: post.author.name,
      initials: post.author.initials,
      role: ROLE_LABEL[post.author.role ?? ''] ?? 'Cityzen',
      color: '#25A9E0',
      bio: post.author.bio ?? '',
    },
    run: run ? {id: run.id, title: run.title ?? 'Run', date: run.date ?? '', cityzens: run.participant_count, km: run.distance_km} : null,
    status: full?.status ?? 'published',
    createdAt: full?.created_at ?? post.published_at ?? '',
    updatedAt: full?.updated_at ?? post.published_at ?? '',
    submittedAt: full?.submitted_at ?? null,
    reviewedAt: full?.reviewed_at ?? null,
    publishedAt: post.published_at,
    reviewNote: full?.review_note ?? null,
    reviewerName: full?.reviewer_name ?? null,
    featured: post.featured,
    reads: post.read_count,
    readMinutes: post.read_minutes,
    wordCount: post.word_count,
    consentConfirmedAt: full?.consent_confirmed_at ?? null,
    canEdit: full?.can_edit,
    canReview: full?.can_review,
  };
}

/**
 * Photos uploaded to the blog are stored as the API's own address
 * (`https://<api>/blog/images/<key>`), which the browser can't reach directly.
 * Same-origin `/api/blog/images/<key>` goes through the proxy instead, and the
 * API redirects it to the photo.
 */
export function displayImageSrc(src: string): string {
  const marker = '/blog/images/';
  const at = src.indexOf(marker);
  if (at < 0 || src.startsWith('/api/')) return src;
  return `/api${src.slice(at)}`;
}

export function sortPublished(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
}

/** Up to `limit` other published posts, same hub first, then the newest. */
export function relatedPosts(post: BlogPost, all: BlogPost[], limit = 3): BlogPost[] {
  const others = sortPublished(all.filter((p) => p.status === 'published' && p.id !== post.id));
  const sameHub = others.filter((p) => post.hubId && p.hubId === post.hubId);
  return [...sameHub, ...others.filter((p) => !sameHub.includes(p))].slice(0, limit);
}

export type AuthorView = Pick<BlogAuthor, 'name' | 'initials' | 'role' | 'color' | 'bio'>;

/**
 * The author shown on a post: the byline the API sent. Pass `me` when the
 * signed-in user wrote it, so their own full name shows in the dashboard.
 */
export function blogAuthor(post: BlogPost, me?: {name: string; initials: string} | null): AuthorView {
  if (me) return {name: me.name, initials: me.initials, role: post.author?.role ?? 'Cityzen', color: '#25A9E0', bio: post.author?.bio ?? ''};
  return post.author ?? {name: 'A Cityzen', initials: 'CZ', role: 'Cityzen', color: '#25A9E0', bio: ''};
}

export function hubLabel(hubId: string | null): string {
  if (!hubId) return 'Network';
  return hubs.find((h) => h.id === hubId)?.city ?? hubId;
}

export function readMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function wordCount(body: string): number {
  return body.trim().split(/\s+/).filter(Boolean).length;
}

export function blogDate(iso: string | null, locale = 'en'): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(locale, {day: 'numeric', month: 'short', year: 'numeric'});
}

/** "2 hours ago", "3 days ago". */
export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export const STATUS_LABEL: Record<BlogStatus, string> = {
  draft: 'Draft',
  review: 'In review',
  changes: 'Changes requested',
  published: 'Published',
  declined: 'Declined',
};

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'post'
  );
}

// ---------------------------------------------------------------- body

export type BlogInline = {text: string; bold?: boolean; italic?: boolean; href?: string};
export type BlogBlock =
  | {kind: 'p'; parts: BlogInline[]}
  | {kind: 'h2'; text: string}
  | {kind: 'quote'; parts: BlogInline[]}
  | {kind: 'list'; items: BlogInline[][]}
  | {kind: 'olist'; items: BlogInline[][]}
  | {kind: 'image'; src: string; caption: string};

/** Links may go to a page on this site, a web page or an email address. Anything else (javascript:, data:) stays plain text. */
export function safeHref(href: string): boolean {
  if (href.startsWith('/')) return !href.startsWith('//');
  return /^(https?:\/\/|mailto:)/i.test(href);
}

/** `[text](url)` links, `**bold**` and `*italic*`; everything else is plain text (no HTML). */
export function parseInline(text: string): BlogInline[] {
  const parts: BlogInline[] = [];
  const re = /(?<!!)\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({text: text.slice(last, m.index)});
    if (m[1] != null) parts.push(safeHref(m[2]) ? {text: m[1], href: m[2]} : {text: m[1]});
    else if (m[3] != null) parts.push({text: m[3], bold: true});
    else parts.push({text: m[4], italic: true});
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({text: text.slice(last)});
  return parts;
}

const SUMMARY_MAX = 160;

/**
 * The card and link-preview summary: the opening words of the post, without
 * photos or formatting marks. The backend builds the same summary when it saves.
 */
export function excerpt(body: string, limit = SUMMARY_MAX): string {
  const text = body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/^\s*(?:#{1,6}\s+|>\s?|[-•]\s+|\d+[.)]\s+)/gm, '')
    .replace(/(?<!!)\[([^\]]+)\]\(([^)\s]+)\)/g, '$1')
    .replace(/\*/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
  // Count whole characters (code points), like the backend, so an emoji is never cut in half.
  const chars = Array.from(text);
  if (chars.length <= limit) return text;
  let cut = chars.slice(0, limit - 1).join('');
  const space = cut.lastIndexOf(' ');
  if (space > limit * 0.6) cut = cut.slice(0, space);
  return `${cut.replace(/[\s,;:.\-–—]+$/, '')}…`;
}

/** Only images from our own site, our blog uploads or other https photos (run photos on the CDN). */
export function safeImage(src: string): boolean {
  if (src.startsWith('/')) return !src.startsWith('//');
  return src.startsWith('https://') || src.includes('/blog/images/');
}

const BULLET = /^[-•]\s+/;
const NUMBER = /^\d+[.)]\s+/;

/** `- a` lines make a bulleted list, `1. a` lines a numbered one. */
function listBlock(lines: string[]): BlogBlock | null {
  if (lines.every((l) => BULLET.test(l))) return {kind: 'list', items: lines.map((l) => parseInline(l.replace(BULLET, '')))};
  if (lines.every((l) => NUMBER.test(l))) return {kind: 'olist', items: lines.map((l) => parseInline(l.replace(NUMBER, '')))};
  return null;
}

/** A line that is nothing but a photo: `![caption](src)`. */
export const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

/** One run of text lines (no photos) as a heading, quote, list or paragraph. */
function textBlocks(lines: string[], blocks: BlogBlock[]) {
  const text = lines.join('\n');
  const list = listBlock(lines);
  const tailList = lines.length > 1 ? listBlock(lines.slice(1)) : null;
  if (text.startsWith('## ')) {
    blocks.push({kind: 'h2', text: lines.join(' ').slice(3).trim()});
  } else if (lines.every((l) => l.startsWith('>'))) {
    blocks.push({kind: 'quote', parts: parseInline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))});
  } else if (list) {
    blocks.push(list);
  } else if (tailList) {
    // "Intro line:\n- a\n- b" or "Intro line:\n1. a\n2. b"
    blocks.push({kind: 'p', parts: parseInline(lines[0])});
    blocks.push(tailList);
  } else {
    blocks.push({kind: 'p', parts: parseInline(lines.join(' '))});
  }
}

export function parseBlogBody(body: string): BlogBlock[] {
  const blocks: BlogBlock[] = [];
  for (const chunk of body.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    // A photo line is a photo even without blank lines around it; the text either side keeps its own blocks.
    let run: string[] = [];
    for (const line of lines) {
      const image = IMAGE_LINE.exec(line);
      if (image && safeImage(image[2])) {
        if (run.length) textBlocks(run, blocks);
        run = [];
        blocks.push({kind: 'image', src: image[2], caption: image[1]});
      } else {
        run.push(line);
      }
    }
    if (run.length) textBlocks(run, blocks);
  }
  return blocks;
}
