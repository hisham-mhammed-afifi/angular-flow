import { expect, test } from '../fixtures/test';

type Bench = { setCount(n: number): void; setOnlyVisible(v: boolean): void; selectAll(): void };
const bench = <T>(page: import('@playwright/test').Page, fn: (b: Bench) => T) =>
  page.evaluate(`(${fn.toString()})(window.ngFlowBench)`) as Promise<T>;

// Plan §2.10 V1–V3: the stress page (1000 nodes) with and without `onlyRenderVisibleElements`. The fps floor (V4) is in perf.spec.ts.
test.describe('onlyRenderVisibleElements', () => {
  test('V1 only the nodes in view are rendered, and the set changes when the view pans', async ({ flow, page }) => {
    await flow.goto('/stress');
    await expect(flow.nodes).toHaveCount(1000, { timeout: 15_000 }); // everything is in view after fitView
    await page.getByLabel('onlyRenderVisibleElements').check();
    await expect(flow.minimapNodes).toHaveCount(1000);

    const pane = (await flow.pane.boundingBox())!;
    const topLeft = { x: pane.x + pane.width * 0.5, y: pane.y + 40 }; // the stats panel covers the very corner
    for (let i = 0; i < 20 && (await flow.viewport()).zoom <= 0.8; i++) {
      await flow.wheelZoom(-600, topLeft);
      await flow.waitViewportIdle();
    }
    expect((await flow.viewport()).zoom).toBeGreaterThan(0.8);
    const count = await flow.nodes.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(300);
    await expect(flow.minimapNodes).toHaveCount(1000); // the minimap still shows every node

    const idsOf = () => flow.nodes.evaluateAll((els) => els.map((el) => el.getAttribute('data-id')!).sort());
    const before = await idsOf();
    await flow.panBy(-700, 0, await flow.emptyPoint());
    await flow.waitViewportIdle();
    await expect.poll(async () => (await idsOf()).join()).not.toBe(before.join());
    expect(await flow.nodes.count()).toBeLessThan(300);
  });

  test('V2 deleting every node with the option on empties the data and logs no errors', async ({ flow, page }) => {
    await flow.goto('/stress');
    await expect(flow.minimapNodes).toHaveCount(1000, { timeout: 15_000 });
    await page.getByLabel('onlyRenderVisibleElements').check();
    await bench(page, (b) => b.selectAll());
    await expect(flow.root.locator('.xy-flow__node.selected').first()).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // the delete key is ignored while a checkbox has focus
    await page.keyboard.press('Delete');
    await expect(flow.minimapNodes).toHaveCount(0, { timeout: 15_000 });
    await expect(flow.nodes).toHaveCount(0);
    await expect(flow.edges).toHaveCount(0);
    // the `guard` fixture fails the test on any console error
  });

  test('V3 switching between 500, 1000 and 2000 nodes renders that many', async ({ flow, page }) => {
    await flow.goto('/stress');
    const panel = page.getByTestId('stress-panel');
    for (const n of [500, 2000, 1000]) {
      await panel.getByRole('button', { name: String(n), exact: true }).click();
      await expect(flow.minimapNodes).toHaveCount(n, { timeout: 20_000 });
      await expect(flow.nodes).toHaveCount(n, { timeout: 20_000 }); // option off: every node is in the DOM
      await flow.waitViewportIdle();
    }
  });
});
