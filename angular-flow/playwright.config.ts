import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env['CI'];
/** `E2E_DIST=1`: serve the prebuilt demo dists (CI builds them once and shares them) instead of `ng serve`. */
const DIST = !!process.env['E2E_DIST'];
const PORT = 4310;
const ZONE_PORT = 4311;
const SSR_PORT = 4312;

const ENGINE_SKIP = /@perf|@visual|@touch/;
const MOBILE_GREP = /@touch|@smoke/;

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
 * Projects on the zoneless build: `firefox`, `webkit`, `mobile-chrome` (Pixel 7), `mobile-safari` (iPhone 14), `perf`, `visual`.
 * Tags: `@smoke` (PR, every browser), `@parity` (also on zone.js), `@touch` (mobile), `@desktop` (not on phones). See e2e/README.md.
 */
export default defineConfig({
  testDir: 'e2e/specs',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  // Baselines of the visual project: committed under e2e/visual-baselines (made in CI / the Linux image); PW_VISUAL_DIR points a local run elsewhere.
  snapshotPathTemplate: `${process.env['PW_VISUAL_DIR'] ?? 'e2e/visual-baselines'}/{projectName}/{arg}{ext}`,
  reporter: CI ? [['github'], ['blob']] : [['list']],
  use: { trace: 'on-first-retry', video: 'retain-on-failure', screenshot: 'only-on-failure', viewport: { width: 1400, height: 900 } },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['zone.spec.ts', 'ssr.spec.ts'],
      grepInvert: ENGINE_SKIP,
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
    // Other engines: the whole suite except perf, visual and touch (CDP touch is Chromium-only).
    {
      name: 'firefox',
      testIgnore: ['zone.spec.ts', 'ssr.spec.ts'],
      grepInvert: ENGINE_SKIP,
      use: { ...devices['Desktop Firefox'], viewport: { width: 1400, height: 900 }, baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'webkit',
      testIgnore: ['zone.spec.ts', 'ssr.spec.ts'],
      grepInvert: ENGINE_SKIP,
      use: { ...devices['Desktop Safari'], viewport: { width: 1400, height: 900 }, baseURL: `http://localhost:${PORT}` },
    },
    // Phones: the touch scenarios plus the smoke tests (the viewport is the device's, so desktop-only layout tests opt out with @desktop).
    {
      name: 'mobile-chrome',
      testIgnore: ['zone.spec.ts', 'ssr.spec.ts'],
      grep: MOBILE_GREP,
      grepInvert: /@desktop/,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'mobile-safari',
      testIgnore: ['zone.spec.ts', 'ssr.spec.ts'],
      grep: MOBILE_GREP,
      grepInvert: /@desktop/,
      use: { ...devices['iPhone 14'], baseURL: `http://localhost:${PORT}` },
    },
    // Batch 7. `perf`: the @perf tests, one worker, nightly only. `visual`: the @visual snapshots, Chromium; the baselines are
    // made and compared in the Playwright Linux image (see e2e/README.md, "Visual snapshots").
    {
      name: 'perf',
      testMatch: 'perf.spec.ts',
      grep: /@perf/,
      timeout: 120_000,
      fullyParallel: false,
      workers: 1,
      retries: 0,
      use: { ...desktop, baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'visual',
      testMatch: 'visual.spec.ts',
      grep: /@visual/,
      use: { ...desktop, baseURL: `http://localhost:${PORT}`, colorScheme: 'light', deviceScaleFactor: 1 },
    },
  ],
  webServer: [
    server(PORT, 'dist/demo/browser', '-c production'),
    server(ZONE_PORT, 'dist/demo-zone/browser', '-c production,zone'),
    server(SSR_PORT, 'dist/demo-ssr/browser', '', 'npx ng build demo -c production,ssr'),
  ],
});
