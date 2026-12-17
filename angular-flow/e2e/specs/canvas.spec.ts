import { playgroundUrl, twoNodes } from '../fixtures/playground';
import { expect, test } from '../fixtures/test';

// Plan §2.1: pan, zoom, extents, default viewport and the viewport model.
test.describe('canvas', () => {
  test('C1 pans by dragging the empty pane', { tag: '@parity' }, async ({ flow }) => {
    await flow.goto('/basic');
    const before = await flow.viewport();
    const pane = await flow.pane.boundingBox();
    await flow.panBy(120, 80, { x: pane!.x + 60, y: pane!.y + 80 });
    await expect.poll(async () => (await flow.viewport()).x).toBeCloseTo(before.x + 120, -1);
    const after = await flow.viewport();
    expect(Math.abs(after.x - before.x - 120)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.y - before.y - 80)).toBeLessThanOrEqual(2);
    expect(after.zoom).toBeCloseTo(before.zoom, 3);
    await expect(flow.root.locator('.xy-flow__node.selected')).toHaveCount(0);
  });

  test('C2 wheel-zooms around the cursor', async ({ flow }) => {
    await flow.goto('/basic');
    const centre = await flow.center(flow.pane);
    const cursor = { x: centre.x + 120, y: centre.y + 40 };
    // fitView leaves this small flow at the maximum zoom, so zoom out first
    for (let i = 0; i < 3; i++) await flow.wheelZoom(300, cursor);
    await flow.waitViewportIdle();
    const before = await flow.viewport();
    expect(before.zoom).toBeLessThan(2);
    const flowPoint = await flow.screenToFlow(cursor);
    for (let i = 0; i < 3; i++) await flow.wheelZoom(-300, cursor);
    await expect.poll(async () => (await flow.viewport()).zoom).toBeGreaterThan(before.zoom);
    await flow.waitViewportIdle();
    const after = await flow.screenToFlow(cursor);
    expect(Math.abs(after.x - flowPoint.x) * (await flow.viewport()).zoom).toBeLessThanOrEqual(3);
    expect(Math.abs(after.y - flowPoint.y) * (await flow.viewport()).zoom).toBeLessThanOrEqual(3);
  });

  test('C3 stops zooming in at maxZoom', async ({ flow }) => {
    await flow.goto('/interaction/contextual-zoom');
    for (let i = 0; i < 20; i++) await flow.wheelZoom(-300);
    await flow.waitViewportIdle();
    await expect.poll(async () => (await flow.viewport()).zoom).toBeCloseTo(3, 1);
    expect((await flow.viewport()).zoom).toBeLessThanOrEqual(3.001);
  });

  test('C3b stops zooming out at minZoom', async ({ flow }) => {
    await flow.goto('/components');
    for (let i = 0; i < 20; i++) await flow.wheelZoom(300);
    await flow.waitViewportIdle();
    await expect.poll(async () => (await flow.viewport()).zoom).toBeCloseTo(0.2, 2);
    expect((await flow.viewport()).zoom).toBeGreaterThanOrEqual(0.199);
  });

  test('C4 translateExtent keeps the extent in the pane', async ({ flow, page }) => {
    // at zoom 2 the 800x600 extent is 1600x1200 px: bigger than the 1400x900 pane, so panning is possible but bounded
    await page.goto(
      playgroundUrl({
        ...twoNodes(),
        inputs: { translateExtent: [[0, 0], [800, 600]], defaultViewport: { x: 0, y: 0, zoom: 2 }, minZoom: 2, maxZoom: 2, controls: false },
      }),
    );
    await flow.ready();
    const pane = (await flow.pane.boundingBox())!;
    const origin = { x: pane.x + pane.width - 120, y: pane.y + pane.height - 120 };
    for (let i = 0; i < 4; i++) await flow.drag(origin, { x: origin.x - 400, y: origin.y - 300 }); // pan towards the bottom-right of the extent
    await flow.waitViewportIdle();
    const far = await flow.viewport();
    expect(far.x).toBeLessThan(0);
    expect(far.x + 1600).toBeGreaterThanOrEqual(pane.width - 1);
    expect(far.y + 1200).toBeGreaterThanOrEqual(pane.height - 1);
    const corner = await flow.flowToScreen({ x: 800, y: 600 });
    expect(corner.x).toBeGreaterThanOrEqual(pane.x + pane.width - 1);
    expect(corner.y).toBeGreaterThanOrEqual(pane.y + pane.height - 1);

    const start = { x: pane.x + 120, y: pane.y + 120 };
    for (let i = 0; i < 4; i++) await flow.drag(start, { x: start.x + 400, y: start.y + 300 }); // and back past the top-left
    await flow.waitViewportIdle();
    const near = await flow.viewport();
    expect(near.x).toBeLessThanOrEqual(0.5);
    expect(near.y).toBeLessThanOrEqual(0.5);
  });

  test('C5 starts at defaultViewport', async ({ flow, page }) => {
    await page.goto(playgroundUrl({ ...twoNodes(), inputs: { defaultViewport: { x: 50, y: 20, zoom: 1.5 } } }));
    await flow.ready();
    const v = await flow.viewport();
    expect(v.x).toBeCloseTo(50, 0);
    expect(v.y).toBeCloseTo(20, 0);
    expect(v.zoom).toBeCloseTo(1.5, 2);
  });

  test('C6 panOnScroll pans with the wheel instead of zooming', async ({ flow, page }) => {
    await page.goto(playgroundUrl({ ...twoNodes(), inputs: { panOnScroll: true } }));
    await flow.ready();
    const before = await flow.viewport();
    await flow.wheelZoom(120);
    await expect.poll(async () => (await flow.viewport()).y).toBeLessThan(before.y);
    expect((await flow.viewport()).zoom).toBeCloseTo(before.zoom, 3);
  });

  test('C6 a double-click zooms in, unless zoomOnDoubleClick is off', async ({ flow, page }) => {
    await page.goto(playgroundUrl({ ...twoNodes(), inputs: { zoomOnDoubleClick: false } }));
    await flow.ready();
    const pane = (await flow.pane.boundingBox())!;
    const empty = { x: pane.x + pane.width / 2, y: pane.y + pane.height - 150 };
    const before = await flow.viewport();
    await page.mouse.dblclick(empty.x, empty.y);
    await flow.waitViewportIdle();
    expect((await flow.viewport()).zoom).toBeCloseTo(before.zoom, 3);

    await page.goto(playgroundUrl(twoNodes()));
    await flow.ready();
    const initial = await flow.viewport();
    await page.mouse.dblclick(empty.x, empty.y);
    await expect.poll(async () => (await flow.viewport()).zoom).toBeGreaterThan(initial.zoom);
  });

  test('C7 panOnDrag=false: dragging the pane does not move the viewport', async ({ flow, page }) => {
    await page.goto(playgroundUrl({ ...twoNodes(), inputs: { panOnDrag: false } }));
    await flow.ready();
    const before = await flow.viewport();
    const pane = (await flow.pane.boundingBox())!;
    await flow.panBy(150, 90, { x: pane.x + pane.width / 2, y: pane.y + pane.height - 150 });
    await flow.waitViewportIdle();
    expect(await flow.viewport()).toEqual(before);
  });

  test('C8 holding Space pans even when a pane drag selects', async ({ flow, page }) => {
    await flow.goto('/events');
    await page.getByLabel(/selectionOnDrag/).check();
    const before = await flow.viewport();
    const pane = (await flow.pane.boundingBox())!;
    // the key only counts for the flow under the pointer, and Space on a focused checkbox would toggle it
    await page.mouse.click(pane.x + 60, pane.y + 120);
    await page.keyboard.down('Space');
    await flow.drag({ x: pane.x + 60, y: pane.y + 120 }, { x: pane.x + 160, y: pane.y + 180 });
    await page.keyboard.up('Space');
    await expect.poll(async () => (await flow.viewport()).x).toBeCloseTo(before.x + 100, -1);
    expect((await flow.viewport()).y).toBeCloseTo(before.y + 60, -1);
    await expect(flow.root.locator('.xy-flow__node.selected')).toHaveCount(0);
  });

  test('C9 FlowService.setCenter animates to zoom 1.5; "Fit selected" needs a selection', async ({ flow, page }) => {
    await flow.goto('/hooks');
    await page.getByRole('button', { name: 'Fit selected' }).click();
    await expect(page.getByTestId('log')).toContainText('select nodes first');

    await page.getByRole('button', { name: 'Center (ease-out)' }).click();
    await expect(page.getByTestId('viewport')).toContainText('zoom 1.50');
    await flow.waitViewportIdle();
    expect((await flow.viewport()).zoom).toBeCloseTo(1.5, 2);
  });

  test('C10 the viewport model follows a pan and "reset" writes it back', async ({ flow, page }) => {
    await flow.goto('/events');
    const text = page.locator('.viewport');
    const fitted = await text.innerText();
    const pane = (await flow.pane.boundingBox())!;
    await flow.panBy(90, 70, { x: pane.x + 60, y: pane.y + 120 });
    await expect.poll(() => text.innerText()).not.toBe(fitted);
    await page.getByRole('button', { name: 'reset' }).click();
    await expect(text).toContainText('viewport 0, 0, 1.00');
    await expect.poll(async () => await flow.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});
