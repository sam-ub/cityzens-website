import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {load} from 'cheerio';
import sanitizeHtml from 'sanitize-html';

const LEGACY_ORIGIN = 'https://cityzens.urbanbetter.science';
const OUTPUT_PATH = resolve(process.cwd(), 'src/data/training-content.generated.json');
const MANIFEST_PATH = resolve(process.cwd(), 'src/data/training-curriculum.generated.json');
const LEGACY_EXPORT_SCRIPT = resolve(process.cwd(), 'scripts/export-legacy-training-post.ps1');
const EXPORT_BATCH_SIZE = 10;
const execFileAsync = promisify(execFile);

const COURSE_DEFINITIONS = [
  {
    id: 3372,
    trackId: 'run-tracker',
    modulePrefix: 'tracker',
    entryPostId: 3374,
    path: '/courses/201-run-trackers-contributing-to-data-collection/',
  },
  {
    id: 2999,
    trackId: 'run-leader',
    modulePrefix: 'leader',
    entryPostId: 3002,
    path: '/courses/301-run-leaders-course-framework-organising-campaigns-and-mobilising-other-cityzens-to-join-cityzens4cleanair/',
  },
];

const ALLOWED_TAGS = [
  'a', 'b', 'blockquote', 'br', 'caption', 'code', 'col', 'colgroup', 'dd', 'del', 'details',
  'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'hr', 'i', 'iframe', 'img', 'li', 'mark', 'ol', 'p', 'picture', 'pre', 's', 'small',
  'source', 'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot',
  'th', 'thead', 'tr', 'u', 'ul', 'video',
];

const SANITIZE_OPTIONS = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    blockquote: ['cite'],
    col: ['span'],
    colgroup: ['span'],
    div: ['class'],
    iframe: ['src', 'title', 'width', 'height', 'allow', 'allowfullscreen', 'loading'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'srcset', 'sizes'],
    source: ['src', 'srcset', 'type', 'media', 'sizes'],
    span: ['class'],
    td: ['colspan', 'rowspan', 'scope'],
    th: ['colspan', 'rowspan', 'scope'],
    video: ['src', 'poster', 'controls', 'preload', 'width', 'height'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'player.vimeo.com'],
  transformTags: {
    a: (tagName, attributes) => ({
      tagName,
      attribs: {
        ...attributes,
        ...(attributes.target === '_blank' ? {rel: 'noopener noreferrer'} : {}),
      },
    }),
  },
};

class CookieJar {
  #cookies = new Map();

  update(headers) {
    const values = typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : splitSetCookieHeader(headers.get('set-cookie'));

    for (const value of values) {
      const pair = value.split(';', 1)[0];
      const separator = pair.indexOf('=');
      if (separator < 1) continue;
      const name = pair.slice(0, separator).trim();
      const cookieValue = pair.slice(separator + 1).trim();
      if (/max-age=0/i.test(value) || !cookieValue) this.#cookies.delete(name);
      else this.#cookies.set(name, cookieValue);
    }
  }

  header() {
    return [...this.#cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  has(nameFragment) {
    return [...this.#cookies.keys()].some((name) => name.includes(nameFragment));
  }
}

function splitSetCookieHeader(value) {
  if (!value) return [];
  return value.split(/,(?=\s*[^;,=]+=[^;,]+)/g);
}

function normalizeText(value) {
  return value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function absoluteUrl(value) {
  if (!value) return null;
  return new URL(value, LEGACY_ORIGIN).href;
}

function sanitizeFragment(value) {
  return sanitizeHtml(value ?? '', SANITIZE_OPTIONS).trim();
}

function getEmbeddableVideoUrl(value) {
  try {
    const url = new URL(value);
    if (url.hostname === 'youtu.be') return `https://www.youtube.com/embed/${url.pathname.slice(1)}`;
    if (url.hostname.endsWith('youtube.com')) {
      const videoId = url.searchParams.get('v') ?? url.pathname.match(/\/(?:embed|shorts)\/([^/]+)/)?.[1];
      return videoId ? `https://www.youtube.com/embed/${videoId}` : value;
    }
    if (url.hostname.endsWith('vimeo.com')) {
      const videoId = url.pathname.match(/\/(\d+)/)?.[1];
      return videoId ? `https://player.vimeo.com/video/${videoId}` : value;
    }
    return value;
  } catch {
    return value;
  }
}

function expandLegacyEmbeds(value) {
  return String(value ?? '').replace(/\[embed\]\s*(https?:\/\/[^\s[]+)\s*\[\/embed\]/gi, (_, url) => {
    const embedUrl = getEmbeddableVideoUrl(url.trim());
    return `<figure><iframe src="${embedUrl}" title="Legacy course video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></figure>`;
  });
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function parseArguments() {
  const args = process.argv.slice(2);
  const options = {track: null, limit: null, cacheDir: null};
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--track') options.track = args[index + 1];
    if (args[index] === '--limit') options.limit = Number.parseInt(args[index + 1], 10);
    if (args[index] === '--cache-dir') options.cacheDir = args[index + 1];
  }
  return options;
}

async function requestWithSession(jar, input, init = {}, redirectCount = 0) {
  if (redirectCount > 10) throw new Error(`Too many redirects while requesting ${input}`);

  const headers = new Headers(init.headers);
  headers.set('accept', 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8');
  headers.set('user-agent', 'Cityzens migration audit/1.0');
  const cookie = jar.header();
  if (cookie) headers.set('cookie', cookie);

  const response = await fetch(input, {
    ...init,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(120_000),
  });
  jar.update(response.headers);

  if ([301, 302, 303, 307, 308].includes(response.status)) {
    const location = response.headers.get('location');
    if (!location) return response;
    const nextUrl = new URL(location, input).href;
    const shouldGet = response.status === 303 || ([301, 302].includes(response.status) && init.method === 'POST');
    return requestWithSession(jar, nextUrl, shouldGet ? {method: 'GET'} : init, redirectCount + 1);
  }

  return response;
}

async function requestHtml(jar, url, attempt = 1) {
  try {
    const response = await requestWithSession(jar, url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const html = await response.text();
    if (/wp-login\.php/i.test(response.url) || /id=["']loginform["']/i.test(html)) {
      throw new Error('the legacy session was redirected to login');
    }
    return {html, finalUrl: response.url};
  } catch (error) {
    if (attempt >= 3) throw new Error(`Failed to fetch ${url}: ${error.message}`);
    await new Promise((resolvePromise) => setTimeout(resolvePromise, attempt * 1500));
    return requestHtml(jar, url, attempt + 1);
  }
}

async function login(attempt = 1) {
  const email = process.env.LEGACY_CITYZENS_EMAIL;
  const password = process.env.LEGACY_CITYZENS_PASSWORD;
  if (!email || !password) {
    throw new Error('Set LEGACY_CITYZENS_EMAIL and LEGACY_CITYZENS_PASSWORD before running the migration.');
  }

  try {
    const jar = new CookieJar();
    await requestWithSession(jar, `${LEGACY_ORIGIN}/wp-login.php`);
    const form = new URLSearchParams({
      log: email,
      pwd: password,
      'wp-submit': 'Log In',
      redirect_to: `${LEGACY_ORIGIN}/`,
      testcookie: '1',
    });
    const response = await requestWithSession(jar, `${LEGACY_ORIGIN}/wp-login.php`, {
      method: 'POST',
      headers: {'content-type': 'application/x-www-form-urlencoded'},
      body: form,
    });
    const html = await response.text();
    if (!jar.has('wordpress_logged_in') || /login_error/i.test(html)) {
      throw new Error('The legacy Cityzens login was rejected.');
    }
    return jar;
  } catch (error) {
    if (attempt >= 5 || /login was rejected/i.test(error.message)) throw error;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, attempt * 2000));
    return login(attempt + 1);
  }
}

function parseXmlRpcValue($, valueElement) {
  const value = $(valueElement);
  const typedValue = value.children().first();
  if (!typedValue.length) return value.text();

  const type = typedValue[0].tagName.toLowerCase();
  if (['string', 'datetime.iso8601', 'base64'].includes(type)) return typedValue.text();
  if (['int', 'i4', 'double'].includes(type)) return Number(typedValue.text());
  if (type === 'boolean') return typedValue.text() === '1';
  if (type === 'nil') return null;
  if (type === 'array') {
    return typedValue.children('data').first().children('value').toArray()
      .map((element) => parseXmlRpcValue($, element));
  }
  if (type === 'struct') {
    const result = {};
    typedValue.children('member').each((_, memberElement) => {
      const member = $(memberElement);
      const name = member.children('name').first().text();
      const memberValue = member.children('value').first();
      result[name] = parseXmlRpcValue($, memberValue);
    });
    return result;
  }
  return typedValue.text();
}

async function requestLegacyPosts(postIds, attempt = 1) {
  try {
    const {stdout} = await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      LEGACY_EXPORT_SCRIPT,
      '-PostIds',
      postIds.join(','),
    ], {
      env: process.env,
      maxBuffer: 20 * 1024 * 1024,
      timeout: 300_000,
      windowsHide: true,
    });
    const $ = load(stdout, {xmlMode: true});
    const responseValue = $('methodResponse > params > param > value, methodResponse > fault > value').first();
    if (!responseValue.length) throw new Error('the XML-RPC response did not contain a value');
    const result = parseXmlRpcValue($, responseValue);
    if ($('methodResponse > fault').length) throw new Error(result.faultString ?? 'unknown XML-RPC fault');
    const posts = Array.isArray(result) ? result.map((entry) => Array.isArray(entry) ? entry[0] : entry) : [];
    const fault = posts.find((post) => post?.faultString);
    if (fault) throw new Error(fault.faultString);
    if (posts.length !== postIds.length) {
      throw new Error(`expected ${postIds.length} posts but received ${posts.length}`);
    }
    return posts;
  } catch (error) {
    if (attempt >= 2) throw new Error(`Failed to export legacy posts ${postIds.join(', ')}: ${error.message}`);
    await new Promise((resolvePromise) => setTimeout(resolvePromise, attempt * 2000));
    return requestLegacyPosts(postIds, attempt + 1);
  }
}

function parseCurriculum(html, course) {
  const $ = load(html);
  const modules = [];

  $('.tutor-course-single-sidebar-wrapper .tutor-course-topic').each((moduleIndex, moduleElement) => {
    const moduleNode = $(moduleElement);
    const titleNode = moduleNode.find('.tutor-course-topic-title').first().clone();
    titleNode.find('.tutor-course-topic-title-info').remove();
    const title = normalizeText(titleNode.text());
    const description = normalizeText(moduleNode.find('.tooltip-txt').first().text());
    const topicClass = moduleNode.attr('class') ?? '';
    const legacyTopicId = Number.parseInt(topicClass.match(/tutor-course-topic-(\d+)/)?.[1] ?? '', 10) || null;
    const moduleId = `${course.modulePrefix}-${String(moduleIndex + 1).padStart(2, '0')}`;
    const items = [];

    moduleNode.find('.tutor-course-topic-item').each((itemIndex, itemElement) => {
      const itemNode = $(itemElement);
      const anchor = itemNode.find('a[href]').first();
      const href = absoluteUrl(anchor.attr('href'));
      if (!href || !/^https:\/\/cityzens\.urbanbetter\.science\/courses\//.test(href)) return;
      const legacyLessonId = Number.parseInt(anchor.attr('data-lesson-id') ?? '', 10) || null;
      const legacyQuizId = Number.parseInt(anchor.attr('data-quiz-id') ?? '', 10) || null;
      const kind = legacyQuizId || /\/quizzes\//.test(href) ? 'quiz' : 'lesson';
      const title = normalizeText(itemNode.find('.tutor-course-topic-item-title').first().text());
      const duration = normalizeText(itemNode.find('.tutor-course-topic-item-duration').first().text()) || null;
      items.push({
        currentItemId: `${moduleId}-${String(itemIndex + 1).padStart(2, '0')}`,
        legacyId: legacyQuizId ?? legacyLessonId,
        kind,
        title,
        duration,
        sourceUrl: href.split('?')[0],
      });
    });

    if (title && items.length) modules.push({id: moduleId, legacyTopicId, title, description, items});
  });

  return modules;
}

function extractItemContent(post, item) {
  const contentHtml = sanitizeFragment(expandLegacyEmbeds(post.post_content));
  const assetRoot = load(`<div>${contentHtml}</div>`);
  const images = [];
  const videos = [];
  const links = [];
  const legacyMeta = (Array.isArray(post.custom_fields) ? post.custom_fields : [])
    .filter((field) => /video|duration|attachment|source/i.test(field.key ?? ''))
    .filter((field) => String(field.value ?? '').length <= 20_000)
    .map((field) => ({key: field.key, value: field.value}));

  assetRoot('img').each((_, element) => {
    const node = assetRoot(element);
    const src = absoluteUrl(node.attr('src'));
    if (src) images.push({src, alt: normalizeText(node.attr('alt') ?? '')});
  });
  assetRoot('iframe, video, source').each((_, element) => {
    const node = assetRoot(element);
    const src = absoluteUrl(node.attr('src'));
    if (src) videos.push({src, title: normalizeText(node.attr('title') ?? item.title)});
  });
  assetRoot('a[href]').each((_, element) => {
    const node = assetRoot(element);
    const href = absoluteUrl(node.attr('href'));
    if (href) links.push({href, label: normalizeText(node.text()) || href});
  });

  const searchableMedia = [post.post_content, ...legacyMeta.map((field) => String(field.value))]
    .join(' ')
    .replace(/\\\//g, '/');
  for (const match of searchableMedia.matchAll(/https?:\/\/[^\s"'<>\[\]]+/g)) {
    const src = match[0].replace(/[),.;]+$/, '');
    if (/youtu(?:\.be|be\.com)|vimeo\.com|\.(?:mp4|webm|mov)(?:\?|$)/i.test(src)) {
      videos.push({src, title: item.title});
    }
  }

  return {
    sourcePostType: post.post_type,
    sourceTitle: normalizeText(post.post_title ?? ''),
    contentHtml,
    images: unique(images.map((image) => JSON.stringify(image))).map((image) => JSON.parse(image)),
    videos: unique(videos.map((video) => JSON.stringify(video))).map((video) => JSON.parse(video)),
    links: unique(links.map((link) => JSON.stringify(link))).map((link) => JSON.parse(link)),
  };
}

function compactTrainingItem(item) {
  return {
    currentItemId: item.currentItemId,
    legacyId: item.legacyId,
    kind: item.kind,
    title: item.title,
    duration: item.duration ?? null,
    sourceUrl: item.sourceUrl,
    ...(item.sourcePostType ? {sourcePostType: item.sourcePostType} : {}),
    ...(item.sourceTitle ? {sourceTitle: item.sourceTitle} : {}),
    ...(item.contentHtml ? {contentHtml: item.contentHtml} : {}),
    ...(item.images?.length ? {images: item.images} : {}),
    ...(item.videos?.length ? {videos: item.videos} : {}),
    ...(item.links?.length ? {links: item.links} : {}),
  };
}

async function mapWithConcurrency(values, concurrency, mapper) {
  const results = new Array(values.length);
  let cursor = 0;

  async function worker() {
    while (cursor < values.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await mapper(values[index], index);
    }
  }

  await Promise.all(Array.from({length: Math.min(concurrency, values.length)}, worker));
  return results;
}

async function migrateCourse(course, legacyTrack, limit) {
  console.log(`Reading ${course.trackId} curriculum from the verified legacy manifest...`);
  const modules = legacyTrack.modules;
  const curriculumItems = modules.flatMap((module) => module.items.map((item) => ({...item, moduleId: module.id})));
  if (!modules.length || !curriculumItems.length) throw new Error(`No curriculum found for ${course.trackId}.`);

  const selectedItems = limit ? curriculumItems.slice(0, limit) : curriculumItems;
  if (selectedItems.some((item) => !item.legacyId)) throw new Error(`Missing a legacy post ID in ${course.trackId}.`);
  const exportedPosts = [];
  for (let index = 0; index < selectedItems.length; index += EXPORT_BATCH_SIZE) {
    const batch = selectedItems.slice(index, index + EXPORT_BATCH_SIZE);
    exportedPosts.push(...await requestLegacyPosts(batch.map((item) => item.legacyId)));
    console.log(`[${course.trackId}] exported ${Math.min(index + batch.length, selectedItems.length)}/${selectedItems.length} posts`);
  }
  const records = selectedItems.map((item, index) => ({
    ...item,
    ...extractItemContent(exportedPosts[index], item),
  })).map(compactTrainingItem);

  const itemById = new Map(records.map((item) => [item.currentItemId, item]));
  return {
    id: course.trackId,
    legacyCourseId: course.id,
    sourceUrl: `${LEGACY_ORIGIN}${course.path}`,
    modules: modules.map((module) => ({
      ...module,
      items: module.items.map((item) => itemById.get(item.currentItemId) ?? item),
    })),
  };
}

async function importCachedPages(cacheDir, manifest) {
  const existing = JSON.parse(await readFile(OUTPUT_PATH, 'utf8').catch(() => '{"tracks":[]}'));
  const existingItems = new Map(
    (existing.tracks ?? []).flatMap((track) => track.modules.flatMap((module) => module.items))
      .map((item) => [item.currentItemId, compactTrainingItem(item)]),
  );
  const manifestItems = manifest.tracks.flatMap((track) =>
    track.modules.flatMap((module) => module.items.map((item) => ({item, trackId: track.id}))),
  );
  const manifestByLegacyId = new Map(manifestItems.map((entry) => [entry.item.legacyId, entry]));
  const importedItems = new Map();
  const files = (await readdir(resolve(cacheDir), {withFileTypes: true}))
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.html'));

  for (const file of files) {
    const html = await readFile(resolve(cacheDir, file.name), 'utf8');
    const $ = load(html);
    const activeLink = $('.tutor-course-topic-item.is-active a[data-lesson-id], .tutor-course-topic-item.is-active a[data-quiz-id]').first();
    const legacyId = Number.parseInt(activeLink.attr('data-lesson-id') ?? activeLink.attr('data-quiz-id') ?? '', 10);
    const entry = manifestByLegacyId.get(legacyId);
    const lessonBody = $('.tutor-lesson-wrapper').first();
    if (!entry || entry.item.kind !== 'lesson' || !lessonBody.length) continue;

    const content = extractItemContent({
      post_type: 'lesson',
      post_title: normalizeText(activeLink.text()) || entry.item.title,
      post_content: lessonBody.html() ?? '',
      post_excerpt: '',
      custom_fields: [],
    }, entry.item);
    importedItems.set(entry.item.currentItemId, compactTrainingItem({...entry.item, ...content}));
    console.log(`Imported cached lesson ${entry.item.currentItemId} from ${file.name}`);
  }

  const tracks = manifest.tracks.map((track) => ({
    ...track,
    modules: track.modules.map((module) => ({
      ...module,
      items: module.items.map((item) => importedItems.get(item.currentItemId) ?? existingItems.get(item.currentItemId) ?? compactTrainingItem(item)),
    })),
  }));
  await mkdir(dirname(OUTPUT_PATH), {recursive: true});
  await writeFile(OUTPUT_PATH, `${JSON.stringify({schemaVersion: 1, source: LEGACY_ORIGIN, tracks}, null, 2)}\n`, 'utf8');
  console.log(`Merged ${importedItems.size} cached lessons into the deployable training content.`);
}

async function main() {
  const options = parseArguments();
  const manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
  if (options.cacheDir) {
    await importCachedPages(options.cacheDir, manifest);
    return;
  }
  const selectedCourses = COURSE_DEFINITIONS.filter((course) => !options.track || course.trackId === options.track);
  if (!selectedCourses.length) throw new Error(`Unknown track: ${options.track}`);
  if (!process.env.LEGACY_CITYZENS_EMAIL || !process.env.LEGACY_CITYZENS_PASSWORD) {
    throw new Error('Set LEGACY_CITYZENS_EMAIL and LEGACY_CITYZENS_PASSWORD before running the migration.');
  }

  console.log('Loaded the authenticated legacy curriculum manifest. Credentials will not be written to the migration output.');

  const tracks = [];
  for (const course of selectedCourses) {
    const legacyTrack = manifest.tracks.find((track) => track.id === course.trackId);
    if (!legacyTrack) throw new Error(`The legacy manifest is missing ${course.trackId}.`);
    tracks.push(await migrateCourse(course, legacyTrack, options.limit));
  }

  const output = {
    schemaVersion: 1,
    source: LEGACY_ORIGIN,
    tracks,
  };
  await mkdir(dirname(OUTPUT_PATH), {recursive: true});
  await writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  const modules = tracks.reduce((total, track) => total + track.modules.length, 0);
  const items = tracks.reduce((total, track) => total + track.modules.reduce((sum, module) => sum + module.items.length, 0), 0);
  const populated = tracks.reduce((total, track) => total + track.modules.reduce(
    (sum, module) => sum + module.items.filter((item) => item.contentHtml || item.videos?.length || item.kind === 'quiz').length,
    0,
  ), 0);
  console.log(`Wrote ${tracks.length} tracks, ${modules} modules and ${items} items (${populated} populated) to ${OUTPUT_PATH}.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
