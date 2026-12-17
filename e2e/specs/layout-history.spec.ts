import { allPositions, nodeBoxes, overlaps } from '../fixtures/geometry';
import { expect, test } from '../fixtures/test';

// Plan §2.11: layout (L1–L4) and history (U1–U6).
test.describe('layout', () => {
  test('L1 dagre lays the graph out in the four directions', async ({ flow, page }) => {
    await flow.goto('/layout/dagre');
    const pos = async (id: string) => {
      await flow.waitViewportIdle();
      return flow.nodePosition(id);
    };
    // the first layout (TB) runs on its own once the nodes are measured: node 0 leaves (0,0) alone
    await expect.poll(async () => (await flow.nodePosition('1')).y).toBeGreaterThan(0);
    expect((await pos('0')).y).toBeLessThan((await pos('1')).y);

    await page.getByRole('button', { name: 'Horizontal (LR)' }).click();
    await expect.poll(async () => (await flow.nodePosition('1')).x).toBeGreaterThan((await flow.nodePosition('0')).x);
    expect((await pos('0')).x).toBeLessThan((await pos('1')).x);

    await page.getByRole('button', { name: 'Bottom to top' }).click();
    await expect.poll(async () => (await flow.nodePosition('0')).y).toBeGreaterThan((await flow.nodePosition('1')).y);

    await page.getByRole('button', { name: 'Right to left' }).click();
    await expect.poll(async () => (await flow.nodePosition('0')).x).toBeGreaterThan((await flow.nodePosition('1')).x);
    expect(overlaps(await nodeBoxes(flow))).toEqual([]);
  });

  test('L2 elk lays out with and without ports, and the nodes never overlap', async ({ flow, page }) => {
    await flow.goto('/layout/elk');
    await expect.poll(async () => (await flow.nodePosition('b')).x).toBeGreaterThan(0);
    await flow.waitViewportIdle();
    expect(overlaps(await nodeBoxes(flow))).toEqual([]);
    const withPorts = await allPositions(flow);

    await page.getByRole('button', { name: 'Layout without ports' }).click();
    await expect.poll(async () => JSON.stringify(await allPositions(flow))).not.toBe(JSON.stringify(withPorts));
    await flow.waitViewportIdle();
    expect(overlaps(await nodeBoxes(flow))).toEqual([]);

    await page.getByRole('button', { name: 'Layout with ports' }).click();
    await expect.poll(async () => JSON.stringify(await allPositions(flow))).toBe(JSON.stringify(withPorts));
  });

  test('L3 expand / collapse hides and restores the subtree', async ({ flow }) => {
    await flow.goto('/layout/expand-collapse');
    const visible = () => flow.root.locator('.xy-flow__node:not(.hidden)');
    await expect(flow.node('menu')).toContainText('▾');
    const all = await visible().count();
    expect(all).toBe(12);

    await flow.node('menu').click();
    await expect(flow.node('menu')).toContainText('▸');
    // menu hides orders, pricing, human and their four leaves
    await expect(visible()).toHaveCount(all - 7);
    await flow.waitViewportIdle();

    await flow.node('menu').click();
    await expect(flow.node('menu')).toContainText('▾');
    await expect(visible()).toHaveCount(all);
  });

  test('L4 chatbot auto-layout moves the blocks apart, and undo puts them back', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const undo = page.locator('button[title^="Undo"]');
    const before = await allPositions(flow);
    await page.getByRole('button', { name: 'Auto-layout' }).click();
    await expect(page.getByTestId('event-log')).toHaveText('Arranged the blocks');
    await expect.poll(async () => JSON.stringify(await allPositions(flow))).not.toBe(JSON.stringify(before));
    await flow.waitViewportIdle();
    // the children of the sub-dialog stay inside it, so only top-level blocks are compared
    expect(overlaps(await nodeBoxes(flow, /^collect-email-/))).toEqual([]);

    await expect(undo).toBeEnabled();
    await undo.click();
    await expect.poll(async () => JSON.stringify(await allPositions(flow))).toBe(JSON.stringify(before));
  });
});

test.describe('history', () => {
  const undo = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /^Undo/ });
  const redo = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /^Redo/ });

  test('U1 connect, Ctrl+Z removes the edge, Ctrl+Y brings it back', { tag: '@parity' }, async ({ flow, page }) => {
    await flow.goto('/interaction/undo-redo');
    await expect(flow.edges).toHaveCount(1);
    await flow.connect('2', '3');
    await expect(flow.edges).toHaveCount(2);
    await page.keyboard.press('Control+z');
    await expect(flow.edges).toHaveCount(1);
    await page.keyboard.press('Control+y');
    await expect(flow.edges).toHaveCount(2);
  });

  test('U2 deleting a node with its edge is one undo step', async ({ flow, page }) => {
    await flow.goto('/interaction/undo-redo');
    await flow.node('2').click();
    await page.keyboard.press('Delete');
    await expect(flow.node('2')).toHaveCount(0);
    await expect(flow.edge('e1-2')).toHaveCount(0);
    await undo(page).click();
    await expect(flow.node('2')).toHaveCount(1);
    await expect(flow.edge('e1-2')).toHaveCount(1);
    await expect(undo(page)).toBeDisabled();
  });

  test('U3 a whole drag is one step; selecting nodes adds none', async ({ flow, page }) => {
    await flow.goto('/interaction/undo-redo');
    await flow.node('3').click();
    await flow.node('1').click();
    await expect(flow.node('1')).toHaveClass(/selected/);
    await expect(undo(page)).toBeDisabled();

    const start = await flow.nodePosition('1');
    await flow.dragNode('1', 90, 60, { steps: 15 });
    await expect.poll(async () => (await flow.nodePosition('1')).x).toBeGreaterThan(start.x + 40);
    await expect(undo(page)).toBeEnabled();
    await undo(page).click();
    await expect.poll(async () => (await flow.nodePosition('1')).x).toBeCloseTo(start.x, 0);
    expect((await flow.nodePosition('1')).y).toBeCloseTo(start.y, 0);
    await expect(undo(page)).toBeDisabled();
    await expect(redo(page)).toBeEnabled();
  });

  test('U4 a new change after an undo clears the redo stack', async ({ flow, page }) => {
    await flow.goto('/interaction/undo-redo');
    const add = page.getByRole('button', { name: 'Add node' });
    await add.click();
    await expect(flow.nodes).toHaveCount(4);
    await expect(undo(page)).toBeEnabled();
    await add.click();
    await expect(flow.nodes).toHaveCount(5);
    await undo(page).click();
    await expect(flow.nodes).toHaveCount(4);
    await expect(redo(page)).toBeEnabled();
    await add.click();
    await expect(flow.nodes).toHaveCount(5);
    await expect(redo(page)).toBeDisabled();
  });

  test('U5 chatbot: undo restores the size of a resized sub-dialog', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const box = await flow.nodeBox('collect-email');
    // select the group by its empty bottom strip, then drag its bottom-left grip (the right side is under the inspector)
    await flow.node('collect-email').click({ position: { x: 40, y: box.height - 8 } });
    await expect(flow.node('collect-email')).toHaveClass(/selected/);
    const grip = flow.node('collect-email').locator('.xy-flow__resize-control.handle.bottom.left');
    await flow.dragBy(grip, -60, 40);
    await expect.poll(async () => (await flow.nodeBox('collect-email')).height).toBeGreaterThan(box.height + 20);

    await expect(page.locator('button[title^="Undo"]')).toBeEnabled();
    await page.locator('button[title^="Undo"]').click();
    await expect.poll(async () => (await flow.nodeBox('collect-email')).height).toBeCloseTo(box.height, 0);
    expect((await flow.nodeBox('collect-email')).width).toBeCloseTo(box.width, 0);
  });

  test('U6 chatbot: undo removes a pasted block', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const count = await flow.nodes.count();
    await flow.node('pricing-msg').click();
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(flow.nodes).toHaveCount(count + 1);
    await expect(page.getByTestId('event-log')).toHaveText('Pasted a block');
    await page.locator('button[title^="Undo"]').click();
    await expect(flow.nodes).toHaveCount(count);
  });

  test('U7 chatbot: undo brings back a link deleted by dropping its end on the canvas', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const count = await flow.edges.count();
    // drag the target end of e-menu-pricing onto empty canvas
    const end = await flow.center(flow.edgeUpdater('e-menu-pricing', 'target'));
    const empty = await flow.emptyPoint();
    await flow.drag(end, empty, { steps: 24 });
    await expect(page.getByTestId('event-log')).toHaveText('Link deleted');
    await expect(flow.edges).toHaveCount(count - 1);
    await page.locator('button[title^="Undo"]').click();
    await expect(flow.edges).toHaveCount(count);
    await expect(flow.edge('e-menu-pricing')).toHaveCount(1);
    await expect(page.locator('button[title^="Redo"]')).toBeEnabled();
    await page.locator('button[title^="Redo"]').click();
    await expect(flow.edges).toHaveCount(count - 1);
  });
});
