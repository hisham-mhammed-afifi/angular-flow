import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env['CI'];
/** `E2E_DIST=1`: serve the prebuilt demo dists (CI builds them once and shares them) instead of `ng serve`. */
const DIST = !!process.env['E2E_DIST'];
const PORT = 4310;
const ZONE_PORT = 4311;
const SSR_PORT = 4312;

const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } };

/** A server for one build: the prebuilt dist in `E2E_DIST` mode, else `ng serve` (the SSR build is built first). */
const server = (port: number, dist: string, serve: string, build?: string) => ({
  command: DIST
    ? `node scripts/serve-dist.mjs ${dist} ${port}`
    : build
      ? `${build} && node scripts/serve-dist.mjs ${dist} ${port}`
      : `npx ng serve demo ${serve} --port ${port}`,
  url: `http://localhost:${port}`,
  reuseExistingServer: !CI,
  timeout: 360_000,
});

/**
 * Three builds of the demo (production, so the lazy `axe-core` import of dev mode never flakes):
 * - `chromium`      zoneless, every spec except the zone and SSR ones
 * - `chromium-zone` the zone.js build (`-c production,zone`), only the tests tagged `@parity`
 * - `ssr`           the static SSR build, only `ssr.spec.ts`
 * Tags: `@smoke` (PR, every browser), `@parity` (also on zone.js). See e2e/README.md.
 */
export default defineConfig({
  testDir: 'e2e/specs',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: CI ? [['github'], ['blob']] : [['list']],
  use: { trace: 'on-first-retry', video: 'retain-on-failure', screenshot: 'only-on-failure', viewport: { width: 1400, height: 900 } },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['zone.spec.ts', 'ssr.spec.ts'],
      use: { ...desktop, baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'chromium-zone',
      grep: /@parity/,
      testIgnore: 'ssr.spec.ts',
      use: { ...desktop, baseURL: `http://localhost:${ZONE_PORT}` },
    },
    {
      name: 'ssr',
      testMatch: 'ssr.spec.ts',
      use: { ...desktop, baseURL: `http://localhost:${SSR_PORT}` },
    },
  ],
  webServer: [
    server(PORT, 'dist/demo/browser', '-c production'),
    server(ZONE_PORT, 'dist/demo-zone/browser', '-c production,zone'),
    server(SSR_PORT, 'dist/demo-ssr/browser', '', 'npx ng build demo -c production,ssr'),
  ],
});
