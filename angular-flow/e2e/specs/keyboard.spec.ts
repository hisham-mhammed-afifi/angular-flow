import { expect, test } from '../fixtures/test';

test.describe('keyboard', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/basic'));

  test('Enter selects a focused node, the arrow keys move it, Shift moves it further', async ({ flow, page }) => {
    await flow.node('3').focus();
    await page.keyboard.press('Enter');
    await expect(flow.node('3')).toHaveClass(/selected/);

    const start = await flow.nodePosition('3');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await flow.nodePosition('3')).x).toBeGreaterThan(start.x);
    const step = (await flow.nodePosition('3')).x - start.x;

    const mid = await flow.nodePosition('3');
    await page.keyboard.press('Shift+ArrowDown');
    await expect.poll(async () => (await flow.nodePosition('3')).y).toBeGreaterThan(mid.y);
    const bigStep = (await flow.nodePosition('3')).y - mid.y;
    expect(bigStep).toBeCloseTo(step * 4, 0);
  });

  test('Escape clears the selection', async ({ flow, page }) => {
    await flow.node('3').focus();
    await page.keyboard.press('Enter');
    await expect(flow.node('3')).toHaveClass(/selected/);
    await page.keyboard.press('Escape');
    await expect(flow.node('3')).not.toHaveClass(/selected/);
  });

  test('Tab moves the focus from one node to the next', async ({ flow, page }) => {
    await flow.node('1').focus();
    await page.keyboard.press('Tab');
    await expect(flow.root.locator('.xy-flow__node:focus')).toHaveCount(1);
    await expect(flow.node('1')).not.toBeFocused();
  });
});
