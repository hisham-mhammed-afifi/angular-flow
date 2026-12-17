// Checks the per-file coverage floors that the test builder cannot express (it only has global thresholds).
// Reads the json-summary report written by `ng test --coverage`.
import { readFileSync } from 'node:fs';

const REPORT = 'coverage/@heshorg/angular-flow/coverage-summary.json';
const FLOORS = {
  'src/lib/flow-store.ts': 80,
  'src/lib/flow.service.ts': 80,
  'src/lib/utils.ts': 80,
};
const METRICS = ['lines', 'statements', 'functions'];

const summary = JSON.parse(readFileSync(REPORT, 'utf8'));
const byFile = new Map(Object.entries(summary).map(([path, value]) => [path.replaceAll('\\', '/'), value]));

let failed = false;
for (const [file, floor] of Object.entries(FLOORS)) {
  const key = [...byFile.keys()].find((path) => path.endsWith(`angular-flow/${file}`));
  if (!key) {
    console.error(`No coverage entry for ${file}`);
    failed = true;
    continue;
  }
  const entry = byFile.get(key);
  const row = METRICS.map((m) => `${m} ${entry[m].pct}%`).join(', ');
  const low = METRICS.filter((m) => entry[m].pct < floor);
  console.log(`${low.length ? 'FAIL' : 'ok  '} ${file}: ${row} (floor ${floor}%)`);
  if (low.length) failed = true;
}
process.exit(failed ? 1 : 0);
