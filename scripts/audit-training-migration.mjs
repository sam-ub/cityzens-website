import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const require = createRequire(import.meta.url);
const manifest = JSON.parse(await readFile(resolve(ROOT, 'src/data/training-curriculum.generated.json'), 'utf8'));
const migrated = JSON.parse(await readFile(resolve(ROOT, 'src/data/training-content.generated.json'), 'utf8'));
const trainingSource = await readFile(resolve(ROOT, 'src/data/training.ts'), 'utf8');
const compiledTraining = ts.transpileModule(trainingSource, {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020},
}).outputText;
const trainingModule = {exports: {}};
new Function('require', 'module', 'exports', compiledTraining)(require, trainingModule, trainingModule.exports);

const currentTracks = trainingModule.exports.TRAINING_TRACKS;
const manifestItems = manifest.tracks.flatMap((track) =>
  track.modules.flatMap((module) => module.items.map((item) => ({...item, trackId: track.id, moduleId: module.id}))),
);
const migratedItems = migrated.tracks.flatMap((track) =>
  track.modules.flatMap((module) => module.items.map((item) => ({...item, trackId: track.id, moduleId: module.id}))),
);
const currentItems = currentTracks.flatMap((track) =>
  track.modules.flatMap((module) => module.items.map((item) => ({...item, trackId: track.id, moduleId: module.id}))),
);
const migratedById = new Map(migratedItems.map((item) => [item.currentItemId, item]));
const currentById = new Map(currentItems.map((item) => [item.id, item]));

function normalizeTitle(value) {
  return value.toLowerCase().replace(/&amp;/g, 'and').replace(/\band\b/g, '&').replace(/[^a-z0-9]+/g, ' ').trim();
}

const titleDifferences = manifestItems.filter((item) => {
  const current = currentById.get(item.currentItemId);
  return !current || normalizeTitle(current.title) !== normalizeTitle(item.title);
});
const missingPosts = manifestItems.filter((item) => !migratedById.get(item.currentItemId)?.sourcePostType);
const emptyLessons = manifestItems.filter((item) => {
  if (item.kind !== 'lesson') return false;
  const record = migratedById.get(item.currentItemId);
  const current = currentById.get(item.currentItemId);
  return record?.sourcePostType && !record.contentHtml && !(record.videos?.length) && !(current?.videos?.length);
});
const quizzesWithoutQuestions = manifestItems.filter((item) => {
  if (item.kind !== 'quiz') return false;
  return !(currentById.get(item.currentItemId)?.questions?.length);
});

const lines = [
  '# Training content migration audit',
  '',
  `Source: ${manifest.source}`,
  '',
  '## Coverage',
  '',
  '| Track | Legacy modules | Legacy items | Exported posts | Lesson bodies | Quizzes with questions |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',
];

for (const track of manifest.tracks) {
  const items = track.modules.flatMap((module) => module.items);
  const exported = items.filter((item) => migratedById.get(item.currentItemId)?.sourcePostType);
  const bodies = items.filter((item) => migratedById.get(item.currentItemId)?.contentHtml);
  const quizzes = items.filter((item) => item.kind === 'quiz' && currentById.get(item.currentItemId)?.questions?.length);
  lines.push(`| ${track.id} | ${track.modules.length} | ${items.length} | ${exported.length} | ${bodies.length} | ${quizzes.length} |`);
}

const legacyAssets = new Set(migratedItems.flatMap((item) => [
  ...(item.images ?? []).map((asset) => asset.src),
  ...(item.links ?? []).map((link) => link.href),
]).filter((url) => url.includes('cityzens.urbanbetter.science/wp-content/uploads/')));
const localAssets = new Set(migratedItems.flatMap((item) => [
  ...(item.images ?? []).map((asset) => asset.src),
  ...(item.links ?? []).map((link) => link.href),
]).filter((url) => url.startsWith('/training/legacy/')));

lines.push(
  '',
  '## Asset status',
  '',
  `- Legacy-hosted assets still requiring a local copy: ${legacyAssets.size}`,
  `- Assets rewritten to local training paths: ${localAssets.size}`,
  '',
  '## Outstanding items',
  '',
  `- Legacy posts not yet exported: ${missingPosts.length}`,
  `- Exported lessons without a body or video: ${emptyLessons.length}`,
  `- Quizzes without developing-site questions: ${quizzesWithoutQuestions.length}`,
  `- Developing-site titles that differ from the legacy source: ${titleDifferences.length}`,
);

if (missingPosts.length) {
  lines.push('', '### Posts awaiting export', '');
  for (const item of missingPosts) lines.push(`- ${item.currentItemId}: ${item.title} (legacy post ${item.legacyId})`);
}
if (emptyLessons.length) {
  lines.push('', '### Empty legacy lesson shells', '');
  for (const item of emptyLessons) lines.push(`- ${item.currentItemId}: ${item.title} (legacy post ${item.legacyId})`);
}
if (quizzesWithoutQuestions.length) {
  lines.push('', '### Quizzes without questions', '');
  for (const item of quizzesWithoutQuestions) lines.push(`- ${item.currentItemId}: ${item.title} (legacy quiz ${item.legacyId})`);
}
if (titleDifferences.length) {
  lines.push('', '### Source-title differences', '');
  for (const item of titleDifferences) {
    lines.push(`- ${item.currentItemId}: legacy “${item.title}”; developing “${currentById.get(item.currentItemId)?.title ?? 'missing'}”`);
  }
}

lines.push('', 'The player uses legacy titles when a source mapping is available; route slugs remain stable for compatibility.', '');
lines.push(
  '## Version-control boundary',
  '',
  '- Raw authenticated HTML, XML-RPC responses, scrape caches and migration logs are excluded from Git.',
  '- `src/data/training-curriculum.generated.json` contains the verified curriculum mapping used by the application.',
  '- `src/data/training-content.generated.json` contains sanitized, deployable lesson content—not raw page captures.',
  '',
);
await mkdir(resolve(ROOT, 'docs'), {recursive: true});
await writeFile(resolve(ROOT, 'docs/training-content-migration.md'), lines.join('\n'), 'utf8');
console.log(`Audit written: ${missingPosts.length} posts pending, ${legacyAssets.size} legacy assets pending.`);
