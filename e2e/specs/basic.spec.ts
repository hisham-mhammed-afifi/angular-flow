import { expect, test } from '../fixtures/test';

test.describe('basic example', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/basic'));

  test('drags a node', async ({ flow }) => {
    const before = await flow.nodeBox('3');
    await flow.dragNode('3', 80, -30);
    const after = await flow.nodeBox('3');
    expect(after.x).toBeGreaterThan(before.x + 40);
    expect(after.y).toBeLessThan(before.y - 10);
  });

  test('connects two handles', async ({ flow }) => {
    await expect(flow.edges).toHaveCount(4);
    await flow.connect('2', '3');
    await expect(flow.edges).toHaveCount(5);
    await expect(flow.edge('xy-edge__2-3')).toHaveCount(1);
  });

  test('does not connect when the link is dropped on the pane', async ({ flow }) => {
    const from = await flow.center(flow.handle('4', 'target'));
    await flow.drag(from, { x: from.x + 150, y: from.y + 40 });
    await expect(flow.edges).toHaveCount(4);
  });

  test('selects several nodes with a box (Shift + drag)', async ({ flow }) => {
    const { from, to } = await flow.boxAround(['2', '3']);
    await flow.boxSelect(from, to);
    await expect(flow.node('2')).toHaveClass(/selected/);
    await expect(flow.node('3')).toHaveClass(/selected/);
    await expect(flow.node('1')).not.toHaveClass(/selected/);
    await expect(flow.selectionRect).toBeVisible();
  });

  test('deletes the selected node and the links of it', async ({ flow, page }) => {
    await flow.node('2').click();
    await expect(flow.node('2')).toHaveClass(/selected/);
    await page.keyboard.press('Backspace');
    await expect(flow.node('2')).toHaveCount(0);
    await expect(flow.edge('e1-2')).toHaveCount(0);
    await expect(flow.edge('e2-4')).toHaveCount(0);
    await expect(flow.edges).toHaveCount(2);
  });

  test('deletes a selected edge', async ({ flow, page }) => {
    await flow.edge('e3-4').locator('.xy-flow__edge-interaction').click({ force: true });
    await expect(flow.edge('e3-4')).toHaveClass(/selected/);
    await page.keyboard.press('Delete');
    await expect(flow.edge('e3-4')).toHaveCount(0);
    await expect(flow.nodes).toHaveCount(4);
  });

  test('zooms with the controls and the mouse wheel', async ({ flow }) => {
    // fitView leaves a small flow at the maximum zoom, so zoom out first
    const initial = await flow.viewport();
    await flow.controls.zoomOut.click();
    await expect.poll(async () => (await flow.viewport()).zoom).toBeLessThan(initial.zoom);

    const zoomedOut = await flow.viewport();
    await flow.controls.zoomIn.click();
    await expect.poll(async () => (await flow.viewport()).zoom).toBeGreaterThan(zoomedOut.zoom);

    const beforeWheel = await flow.viewport();
    await flow.wheelZoom(300);
    await expect.poll(async () => (await flow.viewport()).zoom).toBeLessThan(beforeWheel.zoom);
  });

  test('fits the view again after panning', async ({ flow }) => {
    const fitted = await flow.viewport();
    const pane = await flow.center(flow.pane);
    await flow.drag({ x: pane.x + 300, y: pane.y + 250 }, { x: pane.x + 380, y: pane.y + 300 });
    await expect.poll(async () => (await flow.viewport()).x).not.toBeCloseTo(fitted.x, 0);
    await flow.controls.fit.click();
    await expect.poll(async () => (await flow.viewport()).x).toBeCloseTo(fitted.x, 0);
  });
});
