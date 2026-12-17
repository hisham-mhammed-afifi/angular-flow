import { FlowPage } from '../fixtures/flow-page';
import { chain, playgroundUrl } from '../fixtures/playground';
import { expect, test } from '../fixtures/test';

// Plan §2.8: K4–K12 (K1–K3 are in keyboard.spec.ts).
test.describe('keyboard and a11y', () => {
  test('K4 an arrow move is announced in the live region', { tag: '@parity' }, async ({ flow, page }) => {
    await flow.goto('/basic');
    await flow.node('3').focus();
    await page.keyboard.press('Enter');
    await expect(flow.node('3')).toHaveClass(/selected/);
    await page.keyboard.press('ArrowRight');
    await expect(flow.liveRegion).toHaveText(/Moved selected node right.*x: \d+, y: \d+/);
    await page.keyboard.press('ArrowDown');
    await expect(flow.liveRegion).toHaveText(/Moved selected node down/);
  });

  test('K5 Space selects a focused node; Enter selects a focused edge and Delete removes it', async ({ flow, page }) => {
    await flow.goto('/basic');
    await flow.node('3').focus();
    await page.keyboard.press('Space');
    await expect(flow.node('3')).toHaveClass(/selected/);

    const edge = flow.edge('e3-4');
    await edge.focus();
    await expect(edge).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(edge).toHaveClass(/selected/);
    const count = await flow.edges.count();
    await page.keyboard.press('Delete');
    await expect(flow.edge('e3-4')).toHaveCount(0);
    await expect(flow.edges).toHaveCount(count - 1);
  });

  test('K6 tabbing to a node outside the view pans to it, unless autoPanOnNodeFocus is off', async ({ flow, page }) => {
    const { nodes, edges } = chain(4, 1200);
    for (const autoPan of [true, false]) {
      await page.goto(
        playgroundUrl({ nodes, edges, inputs: { autoPanOnNodeFocus: autoPan, defaultViewport: { x: 100, y: 200, zoom: 1.5 }, minimap: false } }),
      );
      await flow.ready();
      const first = await flow.nodeBox('1');
      await flow.node('1').focus();
      await page.keyboard.press('Tab');
      await expect(flow.node('2')).toBeFocused();
      const pane = (await flow.pane.boundingBox())!;
      const inside = async () => {
        const b = await flow.nodeBox('2');
        return b.x >= pane.x && b.x + b.width <= pane.x + pane.width;
      };
      expect(first.x).toBeGreaterThanOrEqual(pane.x);
      if (autoPan) {
        await expect.poll(inside).toBe(true);
      } else {
        await flow.waitViewportIdle();
        expect((await flow.viewport()).x).toBeCloseTo(100, 0);
        expect(await inside()).toBe(false);
      }
    }
  });

  test('K7 the arrow keys move a whole box selection', async ({ flow, page }) => {
    await flow.goto('/basic');
    const { from, to } = await flow.boxAround(['2', '3']);
    await flow.boxSelect(from, to);
    await expect(flow.selectionRect).toBeVisible();
    await flow.selectionRect.focus();
    const a = await flow.nodePosition('2');
    const b = await flow.nodePosition('3');
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(async () => (await flow.nodePosition('2')).x).toBeGreaterThan(a.x);
    const dx = (await flow.nodePosition('2')).x - a.x;
    expect((await flow.nodePosition('3')).x - b.x).toBeCloseTo(dx, 0);
    await expect(flow.liveRegion).toHaveText(/Moved selected node right/);
  });

  test('K11 disableKeyboardA11y: arrows do not move a node and there is no live region', async ({ flow, page }) => {
    const { nodes, edges } = chain(2);
    await page.goto(playgroundUrl({ nodes, edges, inputs: { disableKeyboardA11y: true } }));
    await flow.ready();
    await expect(flow.liveRegion).toHaveCount(0);
    await expect(flow.node('1')).not.toHaveAttribute('aria-describedby', /.+/);
    const start = await flow.nodePosition('1');
    await flow.node('1').click();
    await expect(flow.node('1')).toHaveClass(/selected/);
    await page.keyboard.press('ArrowRight');
    await flow.settle();
    expect(await flow.nodePosition('1')).toEqual(start);
  });

  test('K12 typing in a node input does not delete the node, and the sum updates', async ({ flow, page }) => {
    await flow.goto('/interaction/computing-flows');
    const sum = page.getByTestId('sum-total');
    await expect(sum).toHaveText('7');
    const input = flow.node('a').getByLabel('Value');
    await flow.node('a').click({ position: { x: 5, y: 5 } });
    await input.fill('');
    await input.press('Backspace');
    await input.pressSequentially('9');
    await expect(input).toHaveValue('9');
    await expect(sum).toHaveText('13');
    await expect(flow.node('a')).toHaveCount(1);
    await expect(flow.nodes).toHaveCount(4);
  });
});

test.describe('chatbot keyboard journey', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

  test('K8 palette button, inspector and the export dialog work without a mouse', async ({ flow, page }) => {
    const before = await flow.nodes.count();
    const add = page.locator('.palette__item', { hasText: 'Send message' });
    await add.focus();
    await page.keyboard.press('Enter');
    await expect(flow.nodes).toHaveCount(before + 1);
    const added = flow.root.locator('.xy-flow__node.selected');
    await expect(added).toHaveCount(1);
    await expect(added).toBeFocused();
    const id = (await added.getAttribute('data-id'))!;

    // the inspector edits the selected block; its aria-label follows
    await expect(page.getByTestId('inspector-hint')).toContainText(id);
    const text = page.getByLabel('Text');
    await text.fill('Hello from the keyboard');
    await expect(added).toContainText('Hello from the keyboard');
    await expect(added).toHaveAttribute('aria-label', /Hello from the keyboard/);

    // the export dialog takes the focus and gives it back
    const exportButton = page.getByRole('button', { name: 'Export JSON' });
    await exportButton.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Exported JSON' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(exportButton).toBeFocused();
  });

  test('K9 the context menu is keyboard operable: ArrowDown moves the focus, Escape closes it', async ({ flow, page }) => {
    await flow.contextMenu(flow.node('pricing-msg'));
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    const items = menu.getByRole('menuitem');
    await expect(items.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });
});

test('K10 two flows: keys only affect the flow that has the focus', { tag: '@parity' }, async ({ page }) => {
  await page.goto('/two-flows');
  const a = new FlowPage(page, page.getByTestId('flow-a'));
  const b = new FlowPage(page, page.getByTestId('flow-b'));
  await a.ready();
  await b.ready();
  const startA = await a.nodePosition('a1');
  const startB = await b.nodePosition('b1');

  await a.node('a1').focus();
  await page.keyboard.press('Enter');
  await expect(a.node('a1')).toHaveClass(/selected/);
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(async () => (await a.nodePosition('a1')).x).toBeGreaterThan(startA.x);
  expect(await b.nodePosition('b1')).toEqual(startB);
  await expect(a.liveRegion).toHaveText(/Moved selected node right/);
  await expect(b.liveRegion).toHaveText('');
  await expect(b.root.locator('.xy-flow__node.selected')).toHaveCount(0);
});
