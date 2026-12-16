import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env['CI'];
const PORT = 4310;
const ZONE_PORT = 4311;

/**
 * Two builds of the demo: the default one is zoneless, `zone` adds zone.js (`ng serve demo -c zone`).
 * The zone project only runs `zone.spec.ts`.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { trace: 'retain-on-failure', viewport: { width: 1400, height: 900 } },
  projects: [
    {
      name: 'zoneless',
      testIgnore: 'zone.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 }, baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'zone',
      testMatch: 'zone.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 }, baseURL: `http://localhost:${ZONE_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npx ng serve demo -c production --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !CI,
      timeout: 240_000,
    },
    {
      command: `npx ng serve demo -c production,zone --port ${ZONE_PORT}`,
      url: `http://localhost:${ZONE_PORT}`,
      reuseExistingServer: !CI,
      timeout: 240_000,
    },
  ],
});
