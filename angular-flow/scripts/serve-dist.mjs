// A tiny static server for the e2e tests: `node scripts/serve-dist.mjs <dir> <port>`.
// Serves a built demo with the same fallback a static host would use: a file, then `<dir>/index.html`, then the SPA
// shell (`index.csr.html` for the SSR build, `index.html` otherwise). No dependencies.
import { createServer } from 'node:http';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const [dir, portArg] = process.argv.slice(2);
const port = Number(portArg);
if (!dir || !port) {
  console.error('usage: node scripts/serve-dist.mjs <dir> <port>');
  process.exit(2);
}
const root = resolve(dir);
if (!existsSync(root)) {
  console.error(`serve-dist: ${root} does not exist. Build it first (ng build demo [-c production,zone | -c production,ssr]).`);
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const isFile = (p) => existsSync(p) && statSync(p).isFile();

function resolveFile(pathname) {
  const target = normalize(join(root, decodeURIComponent(pathname)));
  if (target !== root && !target.startsWith(root + sep)) return null;
  if (isFile(target)) return target;
  const index = join(target, 'index.html');
  if (isFile(index)) return index;
  // Not a file: a client-side route (or a missing asset, which must stay a 404).
  if (extname(pathname)) return null;
  for (const shell of ['index.csr.html', 'index.html']) {
    if (isFile(join(root, shell))) return join(root, shell);
  }
  return null;
}

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const file = resolveFile(pathname);
  if (!file) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`serving ${root} on http://localhost:${port}`));
