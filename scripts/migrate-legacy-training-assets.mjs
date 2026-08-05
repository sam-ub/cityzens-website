import {createHash} from 'node:crypto';
import {access, mkdir, readFile, writeFile} from 'node:fs/promises';
import {basename, resolve} from 'node:path';
import {load} from 'cheerio';

const ROOT = process.cwd();
const CONTENT_PATH = resolve(ROOT, 'src/data/training-content.generated.json');
const PUBLIC_ROOT = resolve(ROOT, 'public/training/legacy');
const LEGACY_UPLOADS = 'https://cityzens.urbanbetter.science/wp-content/uploads/';
const CONCURRENCY = 4;

function safeFilename(sourceUrl) {
  const url = new URL(sourceUrl);
  const original = decodeURIComponent(basename(url.pathname)).replace(/[^a-zA-Z0-9._-]+/g, '-');
  const hash = createHash('sha256').update(sourceUrl).digest('hex').slice(0, 12);
  return `${hash}-${original || 'asset'}`;
}

function collectContentUrls(contentHtml) {
  const $ = load(`<div>${contentHtml ?? ''}</div>`);
  const urls = [];
  $('[src], [href], [poster]').each((_, element) => {
    const node = $(element);
    for (const attribute of ['src', 'href', 'poster']) {
      const value = node.attr(attribute);
      if (value?.startsWith(LEGACY_UPLOADS)) urls.push(value);
    }
    const srcset = node.attr('srcset');
    if (srcset) {
      for (const candidate of srcset.split(',')) {
        const value = candidate.trim().split(/\s+/, 1)[0];
        if (value.startsWith(LEGACY_UPLOADS)) urls.push(value);
      }
    }
  });
  return urls;
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function downloadAsset(sourceUrl, targetPath, attempt = 1) {
  if (await exists(targetPath)) return;
  try {
    const response = await fetch(sourceUrl, {
      headers: {'user-agent': 'Cityzens migration audit/1.0'},
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const content = Buffer.from(await response.arrayBuffer());
    if (!content.length) throw new Error('received an empty response');
    await writeFile(targetPath, content);
  } catch (error) {
    if (attempt >= 4) throw new Error(`Failed to migrate ${sourceUrl}: ${error.message}`);
    await new Promise((resolvePromise) => setTimeout(resolvePromise, attempt * 2000));
    return downloadAsset(sourceUrl, targetPath, attempt + 1);
  }
}

async function mapWithConcurrency(values, concurrency, mapper) {
  let cursor = 0;
  async function worker() {
    while (cursor < values.length) {
      const index = cursor;
      cursor += 1;
      await mapper(values[index], index);
    }
  }
  await Promise.all(Array.from({length: Math.min(concurrency, values.length)}, worker));
}

const content = JSON.parse(await readFile(CONTENT_PATH, 'utf8'));
const items = content.tracks.flatMap((track) => track.modules.flatMap((module) => module.items));
const sourceUrls = new Set();

for (const item of items) {
  for (const url of collectContentUrls(item.contentHtml)) sourceUrls.add(url);
  for (const image of item.images ?? []) if (image.src.startsWith(LEGACY_UPLOADS)) sourceUrls.add(image.src);
  for (const link of item.links ?? []) if (link.href.startsWith(LEGACY_UPLOADS)) sourceUrls.add(link.href);
}

await mkdir(PUBLIC_ROOT, {recursive: true});
const mappings = new Map([...sourceUrls].map((sourceUrl) => {
  const filename = safeFilename(sourceUrl);
  return [sourceUrl, {publicUrl: `/training/legacy/${filename}`, targetPath: resolve(PUBLIC_ROOT, filename)}];
}));

await mapWithConcurrency([...mappings], CONCURRENCY, async ([sourceUrl, mapping], index) => {
  await downloadAsset(sourceUrl, mapping.targetPath);
  console.log(`Migrated asset ${index + 1}/${mappings.size}`);
});

for (const item of items) {
  for (const [sourceUrl, mapping] of mappings) {
    if (item.contentHtml?.includes(sourceUrl)) item.contentHtml = item.contentHtml.split(sourceUrl).join(mapping.publicUrl);
  }
  item.images = item.images?.map((image) => ({...image, src: mappings.get(image.src)?.publicUrl ?? image.src}));
  item.links = item.links?.map((link) => ({...link, href: mappings.get(link.href)?.publicUrl ?? link.href}));
}

await writeFile(CONTENT_PATH, `${JSON.stringify(content, null, 2)}\n`, 'utf8');
console.log(`Migrated and rewrote ${mappings.size} legacy training assets.`);
