import { expect, test } from '@playwright/test';

import { center, drag, node, nodePosition, openFlow } from './helpers';

test.describe('chatbot example: palette and history', () => {
  test.beforeEach(async ({ page }) => openFlow(page, '/chatbot'));

  test('adds a block by dropping a palette item, then undoes and redoes it', async ({ page }) => {
    const nodes = page.locator('.xy-flow__node');
    const before = await nodes.count();
    const item = page.locator('.palette__item', { hasText: 'Send message' });
    const canvas = page.locator('main.canvas');
    const box = (await canvas.boundingBox())!;
    await item.dragTo(canvas, { targetPosition: { x: box.width / 2, y: box.height - 90 } });
    await expect(nodes).toHaveCount(before + 1);

    const undo = page.locator('button[title^="Undo"]');
    const redo = page.locator('button[title^="Redo"]');
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(nodes).toHaveCount(before);
    await expect(redo).toBeEnabled();
    await redo.click();
    await expect(nodes).toHaveCount(before + 1);
  });

  test('undoes and redoes a node drag with the keyboard', async ({ page }) => {
    const start = await nodePosition(page, 'pricing-msg');
    const from = await center(node(page, 'pricing-msg'));
    await drag(page, from, { x: from.x + 90, y: from.y + 60 });
    const moved = await nodePosition(page, 'pricing-msg');
    expect(moved.x).toBeGreaterThan(start.x + 20);

    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await nodePosition(page, 'pricing-msg')).x).toBeCloseTo(start.x, 0);
    await page.keyboard.press('Control+y');
    await expect.poll(async () => (await nodePosition(page, 'pricing-msg')).x).toBeCloseTo(moved.x, 0);
  });

  test('keeps the start block when it is selected and Delete is pressed', async ({ page }) => {
    // the start block is not deletable (deletable: false); select it with the keyboard, the palette covers it
    await node(page, 'start').focus();
    await page.keyboard.press('Enter');
    await expect(node(page, 'start')).toHaveClass(/selected/);
    const count = await page.locator('.xy-flow__node').count();
    await page.keyboard.press('Delete');
    await expect(node(page, 'start')).toHaveCount(1);
    await expect(page.locator('.xy-flow__node')).toHaveCount(count);
  });
});
