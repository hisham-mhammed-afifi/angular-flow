import { expect, test } from '@playwright/test';

import { center, drag, edge, node, openFlow, viewport } from './helpers';

test.describe('basic example', () => {
  test.beforeEach(async ({ page }) => openFlow(page, '/basic'));

  test('drags a node', async ({ page }) => {
    const before = await node(page, '3').boundingBox();
    const start = await center(node(page, '3'));
    await drag(page, start, { x: start.x + 80, y: start.y - 30 });
    const after = await node(page, '3').boundingBox();
    expect(after!.x).toBeGreaterThan(before!.x + 40);
    expect(after!.y).toBeLessThan(before!.y - 10);
  });

  test('connects two handles', async ({ page }) => {
    await expect(page.locator('.xy-flow__edge')).toHaveCount(4);
    await drag(
      page,
      await center(node(page, '2').locator('.xy-flow__handle.source')),
      await center(node(page, '3').locator('.xy-flow__handle.target')),
    );
    await expect(page.locator('.xy-flow__edge')).toHaveCount(5);
    await expect(edge(page, 'xy-edge__2-3')).toHaveCount(1);
  });

  test('does not connect when the link is dropped on the pane', async ({ page }) => {
    const from = await center(node(page, '4').locator('.xy-flow__handle.target'));
    await drag(page, from, { x: from.x + 150, y: from.y + 40 });
    await expect(page.locator('.xy-flow__edge')).toHaveCount(4);
  });

  test('selects several nodes with a box (Shift + drag)', async ({ page }) => {
    const boxes = await Promise.all(['2', '3'].map((id) => node(page, id).boundingBox()));
    const left = Math.min(...boxes.map((b) => b!.x)) - 15;
    const top = Math.min(...boxes.map((b) => b!.y)) - 15;
    const right = Math.max(...boxes.map((b) => b!.x + b!.width)) + 15;
    const bottom = Math.max(...boxes.map((b) => b!.y + b!.height)) + 15;
    await drag(page, { x: left, y: top }, { x: right, y: bottom }, { modifier: 'Shift' });
    await expect(node(page, '2')).toHaveClass(/selected/);
    await expect(node(page, '3')).toHaveClass(/selected/);
    await expect(node(page, '1')).not.toHaveClass(/selected/);
    await expect(page.locator('.xy-flow__nodesselection-rect')).toBeVisible();
  });

  test('deletes the selected node and the links of it', async ({ page }) => {
    await node(page, '2').click();
    await expect(node(page, '2')).toHaveClass(/selected/);
    await page.keyboard.press('Backspace');
    await expect(node(page, '2')).toHaveCount(0);
    await expect(edge(page, 'e1-2')).toHaveCount(0);
    await expect(edge(page, 'e2-4')).toHaveCount(0);
    await expect(page.locator('.xy-flow__edge')).toHaveCount(2);
  });

  test('deletes a selected edge', async ({ page }) => {
    await edge(page, 'e3-4').locator('.xy-flow__edge-interaction').click({ force: true });
    await expect(edge(page, 'e3-4')).toHaveClass(/selected/);
    await page.keyboard.press('Delete');
    await expect(edge(page, 'e3-4')).toHaveCount(0);
    await expect(page.locator('.xy-flow__node')).toHaveCount(4);
  });

  test('zooms with the controls and the mouse wheel', async ({ page }) => {
    // fitView leaves a small flow at the maximum zoom, so zoom out first
    const initial = await viewport(page);
    await page.locator('.xy-flow__controls-zoomout').click();
    await expect.poll(async () => (await viewport(page)).zoom).toBeLessThan(initial.zoom);

    const zoomedOut = await viewport(page);
    await page.locator('.xy-flow__controls-zoomin').click();
    await expect.poll(async () => (await viewport(page)).zoom).toBeGreaterThan(zoomedOut.zoom);

    const pane = await center(page.locator('.xy-flow__pane'));
    const beforeWheel = await viewport(page);
    await page.mouse.move(pane.x, pane.y);
    await page.mouse.wheel(0, 300);
    await expect.poll(async () => (await viewport(page)).zoom).toBeLessThan(beforeWheel.zoom);
  });

  test('fits the view again after panning', async ({ page }) => {
    const fitted = await viewport(page);
    const pane = await center(page.locator('.xy-flow__pane'));
    await drag(page, { x: pane.x + 300, y: pane.y + 250 }, { x: pane.x + 380, y: pane.y + 300 });
    await expect.poll(async () => (await viewport(page)).x).not.toBeCloseTo(fitted.x, 0);
    await page.locator('.xy-flow__controls-fitview').click();
    await expect.poll(async () => (await viewport(page)).x).toBeCloseTo(fitted.x, 0);
  });
});
