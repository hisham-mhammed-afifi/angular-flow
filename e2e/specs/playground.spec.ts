import { chain, playgroundUrl, twoNodes } from '../fixtures/playground';
import { expect, test } from '../fixtures/test';

// The hidden `/e2e/playground` route: it has to bind the config it is given, so the later batches can rely on it.
test.describe('e2e playground route', () => {
  test('renders the nodes and edges of the config', async ({ flow, page }) => {
    await page.goto(playgroundUrl(chain(4)));
    await flow.ready();
    await expect(flow.nodes).toHaveCount(4);
    await expect(flow.edges).toHaveCount(3);
  });

  test('binds inputs: defaultViewport and snapToGrid', async ({ flow, page }) => {
    await page.goto(
      playgroundUrl({ ...twoNodes(), inputs: { defaultViewport: { x: 50, y: 20, zoom: 1.5 }, snapToGrid: true, snapGrid: [25, 25] } }),
    );
    await flow.ready();
    const v = await flow.viewport();
    expect(v.x).toBeCloseTo(50, 0);
    expect(v.y).toBeCloseTo(20, 0);
    expect(v.zoom).toBeCloseTo(1.5, 2);

    await flow.dragNode('a', 37, 12);
    const p = await flow.nodePosition('a');
    expect(p.x % 25).toBeCloseTo(0, 0);
    expect(p.y % 25).toBeCloseTo(0, 0);
  });

  test('exposes the FlowService and records events on window.__e2e', async ({ flow, page }) => {
    await page.goto(playgroundUrl(chain(3)));
    await flow.ready();
    await flow.node('2').click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __e2e: { events: { name: string }[] } }).__e2e.events.map((e) => e.name)))
      .toContain('nodeClick');
    const count = await page.evaluate(() => (window as unknown as { __e2e: { flow: { getNodes(): unknown[] } } }).__e2e.flow.getNodes().length);
    expect(count).toBe(3);
  });
});
