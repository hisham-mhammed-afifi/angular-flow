// SSR smoke test: `ng build demo -c production,ssr` prerenders some demo pages in real Node (no jsdom).
// This checks that the HTML they produced contains the flow, its nodes and edges.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'dist/demo-ssr/browser';
const PAGES = {
  basic: ['xy-flow__renderer', 'xy-flow__node', 'xy-flow__edge'],
  chatbot: ['xy-flow__renderer', 'xy-flow__node'],
  components: ['xy-flow__renderer', 'xy-flow__node'],
  theming: ['xy-flow__renderer', 'xy-flow__node'],
};

let failed = false;
for (const [page, markers] of Object.entries(PAGES)) {
  const file = join(ROOT, page, 'index.html');
  if (!existsSync(file)) {
    console.error(`FAIL ${page}: ${file} was not prerendered`);
    failed = true;
    continue;
  }
  const html = readFileSync(file, 'utf8');
  const missing = markers.filter((m) => !html.includes(m));
  console.log(`${missing.length ? 'FAIL' : 'ok  '} ${page}${missing.length ? `: missing ${missing.join(', ')}` : ''}`);
  if (missing.length) failed = true;
}
process.exit(failed ? 1 : 0);
