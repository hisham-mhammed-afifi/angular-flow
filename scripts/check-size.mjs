// Bundle size check: gzips every `fesm2022/*.mjs` of the built library and compares it with `size-budget.json`.
// Run `npm run build:lib` first. Exits with 1 when a file is over its budget or has no budget.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist/hesh/angular-flow/fesm2022';
const budget = JSON.parse(readFileSync('size-budget.json', 'utf8')).gzipBytes;

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;
let failed = false;
const rows = [];

for (const file of readdirSync(DIST).filter((f) => f.endsWith('.mjs')).sort()) {
  const size = gzipSync(readFileSync(join(DIST, file)), { level: 9 }).length;
  const limit = budget[file];
  const status = limit === undefined ? 'NO BUDGET' : size > limit ? 'OVER' : 'ok';
  if (status !== 'ok') failed = true;
  rows.push(`${status.padEnd(9)} ${file.padEnd(36)} ${kb(size).padStart(9)} / ${limit === undefined ? '-' : kb(limit)}`);
}

console.log('Gzipped size of the library bundles:\n' + rows.join('\n'));
if (failed) {
  console.error('\nA bundle is over budget. Reduce it, or raise the budget in size-budget.json on purpose.');
  process.exit(1);
}
