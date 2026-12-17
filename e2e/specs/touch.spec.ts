import { TouchPointer } from '../fixtures/pointer';
import { expect, test } from '../fixtures/test';

// Plan §2.17. These run in the mobile projects only (`@touch`): a Pixel 7 (Chromium, CDP touch input) and an iPhone 14 (WebKit, synthetic TouchEvents).
test.describe('touch', () => {
  test('M1 touch-device: tapping a handle and then another one makes an edge', { tag: '@touch' }, async ({ flow }) => {
    await flow.goto('/interaction/touch-device');
    await expect(flow.edges).toHaveCount(0);
    await flow.handle('1', 'source').tap();
    await flow.handle('2', 'target').tap();
    await expect(flow.edges).toHaveCount(1);
    await expect(flow.edges.first()).toHaveAttribute('data-id', /1.*2/);
  });

  test('M2 a finger drag moves a node', { tag: '@touch' }, async ({ flow, page, browserName }) => {
    await flow.goto('/basic');
    const touch = new TouchPointer(page, browserName);
    const before = await flow.nodePosition('2');
    const zoom = (await flow.viewport()).zoom;
    const c = await flow.center(flow.node('2'));
    await touch.drag(c, { x: c.x + 60, y: c.y + 40 });
    await expect.poll(async () => (await flow.nodePosition('2')).x).toBeGreaterThan(before.x + 20 / zoom);
    const after = await flow.nodePosition('2');
    expect(after.y).toBeGreaterThan(before.y + 10 / zoom);
    // the browser's touch slop swallows the first few pixels of a finger move, so the node ends a little short of the finger
    expect(after.x - before.x).toBeGreaterThan((60 / zoom) * 0.6);
    expect(after.x - before.x).toBeLessThanOrEqual((60 / zoom) * 1.05);
  });

  test('M3 a one-finger drag on the pane pans the viewport', { tag: '@touch' }, async ({ flow, page, browserName }) => {
    await flow.goto('/basic');
    const touch = new TouchPointer(page, browserName);
    const before = await flow.viewport();
    const start = await flow.emptyPoint();
    await touch.drag(start, { x: start.x + 50, y: start.y + 30 });
    await expect.poll(async () => (await flow.viewport()).x).toBeGreaterThan(before.x + 25);
    const after = await flow.viewport();
    expect(after.y).toBeGreaterThan(before.y + 10);
    expect(after.zoom).toBeCloseTo(before.zoom, 2);
    await expect(flow.root.locator('.xy-flow__node.selected')).toHaveCount(0);
  });

  test('M4 spreading two fingers zooms in', { tag: '@touch' }, async ({ flow, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'pinch needs CDP touch input, which only Chromium has');
    await flow.goto('/basic');
    const touch = new TouchPointer(page, browserName);
    const before = await flow.viewport();
    await touch.pinch(await flow.emptyPoint(), { from: 40, to: 160 });
    await expect.poll(async () => (await flow.viewport()).zoom).toBeGreaterThan(before.zoom * 1.3);
  });

  test('M5 on a phone the sidebar is collapsed, the menu button opens it and the controls are reachable', { tag: '@touch' }, async ({ flow, page }) => {
    await flow.goto('/basic');
    const nav = page.locator('nav.sidebar');
    await expect(nav).toHaveCount(0);
    // the flow fills the width of the screen
    const viewportWidth = page.viewportSize()!.width;
    const pane = (await flow.pane.boundingBox())!;
    expect(pane.width).toBeGreaterThanOrEqual(viewportWidth - 2);
    // the zoom buttons are what a finger would hit at their centre
    for (const button of [flow.controls.zoomIn, flow.controls.zoomOut, flow.controls.fit]) {
      const c = await flow.center(button);
      const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.className ?? '', c);
      expect(hit).toContain('xy-flow__controls-button');
    }
    await flow.controls.zoomIn.tap();
    await page.getByRole('button', { name: 'Toggle the example list' }).tap();
    await expect(nav).toBeVisible();
  });

  test('M6 chatbot: tapping a palette item adds a block', { tag: '@touch' }, async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const before = await flow.nodes.count();
    const item = page.locator('.palette__item', { hasText: 'Send message' });
    await item.scrollIntoViewIfNeeded();
    await item.tap();
    await expect(flow.nodes).toHaveCount(before + 1);
    await expect(page.getByTestId('palette-count')).toContainText(`${before + 1} blocks`);
  });
});
