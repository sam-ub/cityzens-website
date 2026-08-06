/**
 * Validates the translated training overlays in src/data/training-i18n against
 * the English source of truth.
 *
 * The overlays are copy-only: English owns ids, ordering, quiz answer keys and
 * lesson markup. This script fails the build if a translation drifts from any
 * of those, which is the class of bug that would silently mis-score a quiz or
 * break a lesson's images and links.
 *
 * Usage: npm run validate:i18n
 */

import {readFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCALES = ['es', 'fr'];

const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8').replace(/^\uFEFF/, ''));
const curriculum = read('src/data/training-curriculum.generated.json');
const content = read('src/data/training-content.generated.json');

const problems = [];
const fail = (locale, msg) => problems.push(`[${locale}] ${msg}`);

/** Ordered list of tag names, so translated markup must mirror English exactly. */
const tagSequence = (html) =>
  [...html.matchAll(/<\/?([a-z][a-z0-9]*)\b/gi)].map((m) => m[1].toLowerCase());

/** Every href/src in document order. These must never be translated. */
const urls = (html) =>
  [...html.matchAll(/\b(?:href|src)="([^"]*)"/gi)].map((m) => m[1]);

/** Catches an accidental slip into an unrelated writing system. */
const foreignScript = (text) => text.match(/[\u0400-\u04FF\u4E00-\u9FFF\u0600-\u06FF]/g);

for (const locale of LOCALES) {
  const meta = {};
  for (const track of ['run-tracker', 'run-leader']) {
    const path = `src/data/training-i18n/${locale}/meta-${track}.json`;
    if (!existsSync(join(root, path))) {
      fail(locale, `missing ${path}`);
      continue;
    }
    Object.assign(meta, read(path).modules ?? {});
  }

  // 1. Every curriculum item needs a translated title.
  let titles = 0;
  for (const track of curriculum.tracks) {
    for (const module of track.modules) {
      const copy = meta[module.id];
      if (!copy) {
        fail(locale, `module ${module.id} has no translation`);
        continue;
      }
      if (!copy.title) fail(locale, `module ${module.id} has no title`);
      for (const item of module.items) {
        const itemCopy = copy.items?.[item.currentItemId];
        if (!itemCopy?.title) fail(locale, `item ${item.currentItemId} has no title`);
        else titles++;
      }
    }
  }

  // 2. Quiz questions must keep their ids and option counts, because the
  //    answer key is a numeric index that lives only in the English source.
  let questions = 0;
  for (const track of content.tracks) {
    for (const module of track.modules) {
      for (const item of module.items) {
        if (!item.questions?.length) continue;
        const itemCopy = meta[module.id]?.items?.[item.currentItemId];
        if (!itemCopy?.questions) {
          fail(locale, `quiz ${item.currentItemId} has no translated questions`);
          continue;
        }
        const byId = new Map(itemCopy.questions.map((q) => [q.id, q]));
        for (const question of item.questions) {
          const translated = byId.get(question.id);
          if (!translated) {
            fail(locale, `question ${question.id} missing`);
          } else if (translated.options.length !== question.options.length) {
            fail(
              locale,
              `question ${question.id} has ${translated.options.length} options, English has ${question.options.length}`,
            );
          } else {
            questions++;
          }
        }
      }
    }
  }

  // 3. Lesson bodies must preserve markup and URLs exactly.
  let lessons = 0;
  let pending = 0;
  for (const track of content.tracks) {
    for (const module of track.modules) {
      const path = `src/data/training-i18n/${locale}/lessons/${module.id}.json`;
      if (!existsSync(join(root, path))) {
        fail(locale, `missing ${path}`);
        continue;
      }
      const bodies = read(path);
      const expected = module.items.filter((i) => i.contentHtml);

      for (const key of Object.keys(bodies)) {
        if (!expected.some((i) => i.currentItemId === key)) {
          fail(locale, `${module.id}: unknown lesson id "${key}"`);
        }
      }

      for (const item of expected) {
        const translated = bodies[item.currentItemId];
        if (!translated) {
          pending++;
          continue;
        }
        const id = item.currentItemId;
        const enTags = tagSequence(item.contentHtml).join(',');
        const trTags = tagSequence(translated).join(',');
        if (enTags !== trTags) fail(locale, `${id}: HTML tag structure differs from English`);

        const enUrls = urls(item.contentHtml).join('|');
        const trUrls = urls(translated).join('|');
        if (enUrls !== trUrls) fail(locale, `${id}: href/src values differ from English`);

        const slip = foreignScript(translated);
        if (slip) fail(locale, `${id}: unexpected characters "${[...new Set(slip)].join('')}"`);

        lessons++;
      }
    }
  }

  const total = lessons + pending;
  console.log(
    `${locale}: titles ${titles}/137, questions ${questions}/45, ` +
      `lesson bodies ${lessons}/${total}${pending ? ` (${pending} still English)` : ''}`,
  );
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log('\nAll translation overlays are consistent with the English source.');
