import { expect, test } from '../fixtures/test';

interface BenchResult {
  name: string;
  avgFps: number;
  p95FrameMs: number;
  worstFrameMs: number;
  extra?: string;
}

/**
 * Loose floors, for a software-rendered headless Chromium on a shared CI runner. They catch a collapse (a 5–10× regression),
 * not a drift: the numbers of a real run are in docs/PERFORMANCE.md (drag one node about 50 fps, pan about 50 fps).
 * Each entry is the name prefix of a scenario of `ngFlowBench.run()`; the first three are frame rates, the last two are milliseconds.
 */
const FLOORS: { prefix: string; minFps?: number; maxMs?: number }[] = [
  { prefix: 'drag 1 node', minFps: 15 },
  { prefix: 'drag all selected', minFps: 2 },
  { prefix: 'pan (fit-view zoom)', minFps: 10 },
  { prefix: 'pan (zoom 1)', minFps: 15 },
  { prefix: 'update all nodes', maxMs: 3_000 },
  { prefix: 'full re-render', maxMs: 8_000 },
];

// Plan §2.10 V4. Nightly only (`perf` project): a PR never fails on frame rates.
test.describe('performance floor', () => {
  test.setTimeout(120_000);

  test('V4 the scripted run of the stress page stays above the floors', { tag: '@perf' }, async ({ flow, page }, testInfo) => {
    await flow.goto('/stress');
    await expect(flow.nodes.first()).toBeVisible();
    const results = (await page.evaluate(() => (window as unknown as { ngFlowBench: { run(): Promise<unknown> } }).ngFlowBench.run())) as BenchResult[];

    const table = results.map((r) => ({ ...r, value: r.extra ? `${r.worstFrameMs} ms` : `${r.avgFps} fps (p95 ${r.p95FrameMs} ms)` }));
    await testInfo.attach('perf-results.json', { body: JSON.stringify(results, null, 2), contentType: 'application/json' });
    // The job summary and the trend artifact are written by the nightly workflow from this file.
    await import('node:fs/promises').then(async (fs) => {
      await fs.mkdir('perf-results', { recursive: true });
      await fs.writeFile('perf-results/stress.json', JSON.stringify({ date: new Date().toISOString(), results }, null, 2));
    });
    console.log(table.map((r) => `${r.name}: ${r.value}`).join('\n'));

    expect(results.length).toBe(FLOORS.length);
    for (const floor of FLOORS) {
      const r = results.find((x) => x.name.startsWith(floor.prefix));
      expect(r, `a result for "${floor.prefix}"`).toBeDefined();
      if (floor.minFps !== undefined) expect(r!.avgFps, `${r!.name} fps`).toBeGreaterThanOrEqual(floor.minFps);
      if (floor.maxMs !== undefined) expect(r!.worstFrameMs, `${r!.name} ms`).toBeLessThanOrEqual(floor.maxMs);
    }
  });
});
