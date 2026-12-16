import { expect, test } from '../fixtures/test';

test.describe('chatbot example: palette and history', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

  test('adds a block by dropping a palette item, then undoes and redoes it', async ({ flow, page }) => {
    const before = await flow.nodes.count();
    const item = page.locator('.palette__item', { hasText: 'Send message' });
    const canvas = page.getByTestId('canvas');
    const box = (await canvas.boundingBox())!;
    await item.dragTo(canvas, { targetPosition: { x: box.width / 2, y: box.height - 90 } });
    await expect(flow.nodes).toHaveCount(before + 1);

    const undo = page.locator('button[title^="Undo"]');
    const redo = page.locator('button[title^="Redo"]');
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(flow.nodes).toHaveCount(before);
    await expect(redo).toBeEnabled();
    await redo.click();
    await expect(flow.nodes).toHaveCount(before + 1);
  });

  test('undoes and redoes a node drag with the keyboard', async ({ flow, page }) => {
    const start = await flow.nodePosition('pricing-msg');
    await flow.dragNode('pricing-msg', 90, 60);
    const moved = await flow.nodePosition('pricing-msg');
    expect(moved.x).toBeGreaterThan(start.x + 20);

    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await flow.nodePosition('pricing-msg')).x).toBeCloseTo(start.x, 0);
    await page.keyboard.press('Control+y');
    await expect.poll(async () => (await flow.nodePosition('pricing-msg')).x).toBeCloseTo(moved.x, 0);
  });

  test('keeps the start block when it is selected and Delete is pressed', async ({ flow, page }) => {
    // the start block is not deletable (deletable: false); select it with the keyboard, the palette covers it
    await flow.node('start').focus();
    await page.keyboard.press('Enter');
    await expect(flow.node('start')).toHaveClass(/selected/);
    const count = await flow.nodes.count();
    await page.keyboard.press('Delete');
    await expect(flow.node('start')).toHaveCount(1);
    await expect(flow.nodes).toHaveCount(count);
  });
});
