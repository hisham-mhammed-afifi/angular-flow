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

// Plan §2.13
test.describe('chatbot extras', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

  test('B1 "+ Add button" on a question block adds an output handle', async ({ flow, page }) => {
    const handles = flow.node('menu').locator('.xy-flow__handle.source');
    await expect(handles).toHaveCount(4);
    const stats = await page.getByTestId('toolbar-stats').textContent();
    await flow.node('menu').getByRole('button', { name: '+ Add button' }).click();
    await expect(handles).toHaveCount(5);
    await expect(page.getByTestId('toolbar-stats')).toHaveText(stats!);
  });

  test('B2 the inspector follows the selection: hint for 0 or 2, fields for 1', async ({ flow, page }) => {
    const hint = page.getByTestId('inspector-hint');
    await expect(hint).toHaveText('Select a single block to edit it.');

    await flow.node('vip').click();
    await expect(hint).toHaveText('condition · vip');
    await expect(page.getByRole('textbox', { name: 'Condition' })).toHaveValue('user.isVip == true');
    await expect(page.getByRole('textbox', { name: 'Text' })).toHaveCount(0);

    await flow.node('orders-api').click();
    await expect(hint).toHaveText('api · orders-api');
    await expect(page.getByRole('textbox', { name: 'URL' })).toHaveValue('GET /api/orders/{userId}');

    // two selected blocks: back to the hint
    await flow.node('vip').click({ modifiers: ['Control'] });
    await expect(flow.root.locator('.xy-flow__node.selected')).toHaveCount(2);
    await expect(hint).toHaveText('Select a single block to edit it.');
  });

  test('B3 a palette item adds a block by click and by drag, and the count follows', async ({ flow, page }) => {
    const count = page.getByTestId('palette-count');
    const before = await flow.nodes.count();
    await expect(count).toHaveText(`${before} blocks on the canvas`);

    await page.locator('.palette__item', { hasText: 'Send message' }).click();
    await expect(flow.nodes).toHaveCount(before + 1);
    await expect(count).toHaveText(`${before + 1} blocks on the canvas`);

    const canvas = page.getByTestId('canvas');
    const box = (await canvas.boundingBox())!;
    await page.locator('.palette__item', { hasText: 'Ask question' }).dragTo(canvas, { targetPosition: { x: box.width / 2, y: box.height - 90 } });
    await expect(flow.nodes).toHaveCount(before + 2);
    await expect(count).toHaveText(`${before + 2} blocks on the canvas`);
  });
});

