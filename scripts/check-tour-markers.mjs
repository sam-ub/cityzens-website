#!/usr/bin/env node
/**
 * Fails when a tour stop in src/data/tours.ts points at a `data-tour` marker
 * that no longer exists in the code (e.g. after a redesign), or when a stop
 * has no text in one of the languages. Run with `npm run check:tours`.
 */
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const toursSrc = readFileSync(join(root, 'src/data/tours.ts'), 'utf8');

const tours = {};
// Each stop: {target: 'x', key: 'y'}, grouped by the tour id that precedes it.
let current = null;
for (const line of toursSrc.split('\n')) {
  const id = line.match(/^\s+id: '([\w-]+)'/);
  if (id) current = tours[id[1]] = {stops: [], more: []};
  const stop = line.match(/\{target: '([\w-]+)', key: '(\w+)'\}/);
  if (stop && current) current.stops.push({target: stop[1], key: stop[2]});
  const more = line.match(/moreWhenMissing: \{(.*)\}/);
  if (more && current) current.more = [...more[1].matchAll(/: '(\w+)'/g)].map((m) => m[1]);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}
const markers = new Set();
for (const file of walk(join(root, 'src'))) {
  for (const m of readFileSync(file, 'utf8').matchAll(/data-tour="([\w-]+)"/g)) markers.add(m[1]);
}

const problems = [];
for (const [id, tour] of Object.entries(tours)) {
  for (const stop of tour.stops) {
    if (!markers.has(stop.target)) problems.push(`${id}: no data-tour="${stop.target}" marker in src/`);
  }
}
for (const locale of ['en', 'es', 'fr']) {
  const messages = JSON.parse(readFileSync(join(root, `messages/${locale}.json`), 'utf8'));
  for (const [id, tour] of Object.entries(tours)) {
    const text = messages.Guides?.tours?.[id] ?? {};
    for (const stop of tour.stops) {
      if (!text[stop.key]?.title || !text[stop.key]?.text) problems.push(`${locale}: Guides.tours.${id}.${stop.key} is missing`);
    }
    for (const when of tour.more) {
      if (!text.more?.[when]) problems.push(`${locale}: Guides.tours.${id}.more.${when} is missing`);
    }
  }
}

const count = Object.values(tours).reduce((sum, tour) => sum + tour.stops.length, 0);
if (problems.length) {
  console.error(`Tour check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Tours OK: ${Object.keys(tours).length} tours, ${count} stops, all markers and texts found.`);
