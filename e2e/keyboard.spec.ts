import { expect, test } from '@playwright/test';

import { node, nodePosition, openFlow } from './helpers';

test.describe('keyboard', () => {
  test.beforeEach(async ({ page }) => openFlow(page, '/basic'));

  test('Enter selects a focused node, the arrow keys move it, Shift moves it further', async ({ page }) => {
    await node(page, '3').focus();
    await page.keyboard.press('Enter');
    await expect(node(page, '3')).toHaveClass(/selected/);

    const start = await nodePosition(page, '3');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await nodePosition(page, '3')).x).toBeGreaterThan(start.x);
    const step = (await nodePosition(page, '3')).x - start.x;

    const mid = await nodePosition(page, '3');
    await page.keyboard.press('Shift+ArrowDown');
    await expect.poll(async () => (await nodePosition(page, '3')).y).toBeGreaterThan(mid.y);
    const bigStep = (await nodePosition(page, '3')).y - mid.y;
    expect(bigStep).toBeCloseTo(step * 4, 0);
  });

  test('Escape clears the selection', async ({ page }) => {
    await node(page, '3').focus();
    await page.keyboard.press('Enter');
    await expect(node(page, '3')).toHaveClass(/selected/);
    await page.keyboard.press('Escape');
    await expect(node(page, '3')).not.toHaveClass(/selected/);
  });

  test('Tab moves the focus from one node to the next', async ({ page }) => {
    await node(page, '1').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('.xy-flow__node:focus')).toHaveCount(1);
    await expect(node(page, '1')).not.toBeFocused();
  });
});
