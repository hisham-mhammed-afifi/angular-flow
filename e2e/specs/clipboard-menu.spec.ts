import { allPositions } from '../fixtures/geometry';
import { expect, test } from '../fixtures/test';

// Plan §2.12: copy/paste, context menu, save/restore.
test.describe('copy and paste', () => {
  test('X1 copy/paste keeps the edge between the copied nodes; cut and paste move them', async ({ flow, page }) => {
    await flow.goto('/interaction/copy-paste');
    const [n, e] = [await flow.nodes.count(), await flow.edges.count()];
    const { from, to } = await flow.boxAround(['a', 'b'], 14);
    await flow.boxSelect(from, to);
    await expect(flow.root.locator('.xy-flow__node.selected')).toHaveCount(2);
    const a = await flow.nodePosition('a');

    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(flow.nodes).toHaveCount(n + 2);
    await expect(flow.edges).toHaveCount(e + 1);
    const pasted = flow.root.locator('.xy-flow__node.selected');
    await expect(pasted).toHaveCount(2);
    const first = await pasted.evaluateAll((els) => els.map((el) => new DOMMatrix(getComputedStyle(el).transform).e));
    // offset down and right from the originals
    expect(Math.min(...first)).toBeCloseTo(a.x + 40, 0);

    await page.keyboard.press('Control+v');
    await expect(flow.nodes).toHaveCount(n + 4);
    await expect(flow.edges).toHaveCount(e + 2);
    const second = await flow.root.locator('.xy-flow__node.selected').evaluateAll((els) => els.map((el) => new DOMMatrix(getComputedStyle(el).transform).e));
    expect(Math.min(...second)).toBeCloseTo(a.x + 80, 0);

    // cut: the selected (pasted) pair goes with its edge, Paste brings copies back
    const edgesBefore = await flow.edges.count();
    await page.getByRole('button', { name: 'Cut' }).click();
    await expect(flow.nodes).toHaveCount(n + 2);
    await expect(flow.edges).toHaveCount(edgesBefore - 1);
    await page.getByRole('button', { name: 'Paste', exact: true }).click();
    await expect(flow.nodes).toHaveCount(n + 4);
    await expect(flow.edges).toHaveCount(edgesBefore);
  });

  test('X2 chatbot: the start block cannot be copied', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const count = await flow.nodes.count();
    // the start block sits under the palette at this size, so it is selected with the keyboard
    await flow.node('start').focus();
    await page.keyboard.press('Enter');
    await expect(flow.node('start')).toHaveClass(/selected/);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await flow.settle();
    await expect(flow.nodes).toHaveCount(count);
    // nothing was copied, so the pane menu cannot paste either
    const p = await flow.emptyPoint();
    await page.mouse.click(p.x, p.y, { button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Paste here' })).toBeDisabled();
  });
});

test.describe('context menu', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/interaction/context-menu'));

  test('X3 node, edge and pane menus', async ({ flow, page }) => {
    const menu = page.getByRole('menu');
    // edge: Animate toggles the class and the label
    await page.mouse.click(...(Object.values(await flow.edgePoint('e1-2', 0.5)) as [number, number]), { button: 'right' });
    await expect(menu.getByRole('menuitem', { name: 'Animate' })).toBeVisible();
    await menu.getByRole('menuitem', { name: 'Animate' }).click();
    await expect(flow.edge('e1-2')).toHaveClass(/animated/);
    await page.mouse.click(...(Object.values(await flow.edgePoint('e1-2', 0.5)) as [number, number]), { button: 'right' });
    await expect(menu.getByRole('menuitem', { name: 'Stop animation' })).toBeVisible();
    await page.mouse.click(5, 880); // closes the menu with a click outside it
    await expect(menu).toBeHidden();

    // node: Duplicate adds one
    await flow.contextMenu(flow.node('1'));
    await expect(menu.getByRole('menuitem')).toHaveText(['Duplicate', 'Delete']);
    await menu.getByRole('menuitem', { name: 'Duplicate' }).click();
    await expect(menu).toBeHidden();
    await expect(flow.nodes).toHaveCount(4);

    // pane: "Add node here" lands under the pointer
    const at = await flow.emptyPoint();
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await menu.getByRole('menuitem', { name: 'Add node here' }).click();
    await expect(flow.nodes).toHaveCount(5);
    const added = await flow.nodeBox('4');
    expect(Math.abs(added.x - at.x)).toBeLessThan(20);
    expect(Math.abs(added.y - at.y)).toBeLessThan(20);

    // pane click closes a menu, Fit view works
    await page.mouse.click(at.x + 200, at.y + 150, { button: 'right' });
    await expect(menu).toBeVisible();
    await menu.getByRole('menuitem', { name: 'Fit view' }).click();
    await flow.waitViewportIdle();
    await page.mouse.click(at.x + 200, at.y + 150, { button: 'right' });
    await expect(menu).toBeVisible();
    await flow.pane.click({ position: { x: 5, y: 5 } });
    await expect(menu).toBeHidden();
  });
});

test.describe('chatbot menus', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

  test('X4 pane, selection and node menus', async ({ flow, page }) => {
    const menu = page.getByRole('menu');
    const at = await flow.emptyPoint();
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await expect(menu.getByRole('menuitem', { name: 'Paste here' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    // copy a block, then paste it at the click point
    await flow.node('pricing-msg').click();
    await page.keyboard.press('Control+c');
    const count = await flow.nodes.count();
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await expect(menu.getByRole('menuitem', { name: 'Paste here' })).toBeEnabled();
    await menu.getByRole('menuitem', { name: 'Paste here' }).click();
    await expect(flow.nodes).toHaveCount(count + 1);
    const pasted = flow.root.locator('.xy-flow__node.selected');
    await expect(pasted).toHaveCount(1);
    const b = (await pasted.boundingBox())!;
    expect(Math.abs(b.x - at.x)).toBeLessThan(20);
    expect(Math.abs(b.y - at.y)).toBeLessThan(20);

    // a selection of several blocks offers Copy / Cut / Delete
    const { from, to } = await flow.boxAround(['welcome', 'menu'], 12);
    await flow.boxSelect(from, to);
    await expect(flow.selectionRect).toBeVisible();
    await flow.selectionRect.click({ button: 'right' });
    await expect(menu.getByRole('menuitem')).toHaveText(['Copy', 'Cut', 'Delete']);
    await page.keyboard.press('Escape');

    // the start block (pan it out from under the palette): Duplicate, Copy and Delete are disabled
    await flow.panBy(300, 0);
    await flow.contextMenu(flow.node('start'));
    await expect(menu.getByRole('menuitem', { name: 'Duplicate' })).toBeDisabled();
    await expect(menu.getByRole('menuitem', { name: 'Copy' })).toBeDisabled();
    await expect(menu.getByRole('menuitem', { name: 'Delete' })).toBeDisabled();
  });
});

test.describe('chatbot menu actions', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

  test('X5 "Add message here" lands at the click, and the node menu Delete joins the blocks around it', async ({ flow, page }) => {
    const menu = page.getByRole('menu');
    const count = await flow.nodes.count();
    const at = await flow.emptyPoint();
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await menu.getByRole('menuitem', { name: 'Add message here' }).click();
    await expect(flow.nodes).toHaveCount(count + 1);
    await expect(page.getByTestId('event-log')).toHaveText('Added message block');
    await expect(page.getByTestId('palette-count')).toHaveText(`${count + 1} blocks on the canvas`);

    await flow.contextMenu(flow.node('pricing-msg'));
    await menu.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(flow.node('pricing-msg')).toHaveCount(0);
    await expect(flow.nodes).toHaveCount(count);
    await expect(page.getByTestId('event-log')).toContainText('Deleted 1 block(s)');
  });
});

test.describe('save, restore and export', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

  test('R1 Restore brings back the saved nodes, edges and viewport', async ({ flow, page }) => {
    const saved = await allPositions(flow);
    const count = await flow.nodes.count();
    const edges = await flow.edges.count();
    const view = await flow.viewport();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('event-log')).toHaveText('Saved');

    await flow.dragNode('pricing-msg', 70, 50);
    await flow.node('agent').click();
    await page.keyboard.press('Delete');
    await expect(flow.node('agent')).toHaveCount(0);
    await flow.panBy(-120, 60);
    await flow.waitViewportIdle();
    expect((await flow.viewport()).x).not.toBeCloseTo(view.x, 0);

    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.getByTestId('event-log')).toHaveText('Restored');
    await expect(flow.nodes).toHaveCount(count);
    await expect(flow.edges).toHaveCount(edges);
    await flow.waitViewportIdle();
    await expect.poll(async () => JSON.stringify(await allPositions(flow))).toBe(JSON.stringify(saved));
    const now = await flow.viewport();
    expect(now.x).toBeCloseTo(view.x, 0);
    expect(now.y).toBeCloseTo(view.y, 0);
    expect(now.zoom).toBeCloseTo(view.zoom, 2);
  });

  test('R2 a saved flow survives a reload', async ({ flow, page }) => {
    const restore = page.getByRole('button', { name: 'Restore', exact: true });
    await expect(restore).toBeDisabled();
    await flow.dragNode('pricing-msg', 70, 50);
    const moved = await flow.nodePosition('pricing-msg');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await page.reload();
    await flow.ready();
    await expect(restore).toBeEnabled();
    const fresh = await flow.nodePosition('pricing-msg');
    expect(fresh.x).not.toBeCloseTo(moved.x, 0);
    await restore.click();
    await expect.poll(async () => (await flow.nodePosition('pricing-msg')).x).toBeCloseTo(moved.x, 0);
    expect((await flow.nodePosition('pricing-msg')).y).toBeCloseTo(moved.y, 0);
  });

  test('R3 Export JSON shows the nodes, edges and viewport as valid JSON', async ({ flow, page }) => {
    await page.getByRole('button', { name: 'Export JSON' }).click();
    const text = await page.getByLabel('Exported flow').innerText();
    const json = JSON.parse(text);
    expect(json.nodes).toHaveLength(await flow.nodes.count());
    expect(json.edges).toHaveLength(await flow.edges.count());
    expect(json.viewport).toEqual({ x: expect.any(Number), y: expect.any(Number), zoom: expect.any(Number) });
    expect(json.nodes.map((n: { id: string }) => n.id)).toContain('collect-email-ask');
  });
});
