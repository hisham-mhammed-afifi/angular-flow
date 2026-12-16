import { playgroundNodes, playgroundUrl, twoNodes } from '../fixtures/playground';
import { FlowPage } from '../fixtures/flow-page';
import { expect, test } from '../fixtures/test';

// Plan §2.5: selection modes, the selection box and deletion. S1 (Shift box) is in basic.spec.ts.
test.describe('selection', () => {
  test('S2 selectionOnDrag: a plain pane drag draws a box and selects nodes', async ({ flow, page }) => {
    await flow.goto('/events');
    // a pointer within ~40 px of the pane's edge auto-pans while a box is drawn, so move the nodes away from the left edge first
    const pane = (await flow.pane.boundingBox())!;
    await flow.panBy(150, 0, { x: pane.x + 100, y: pane.y + 150 });
    await flow.waitViewportIdle();
    await page.getByLabel(/selectionOnDrag/).check();
    await expect(flow.pane).toHaveClass(/selection/);
    await flow.settle();
    const { from, to } = await flow.boxAround(['a', 'b']);
    await flow.boxSelect(from, to, { modifier: null });
    await expect(flow.node('a')).toHaveClass(/selected/);
    await expect(flow.node('b')).toHaveClass(/selected/);
    await expect(flow.node('c')).not.toHaveClass(/selected/);
    await expect(flow.log()).toContainText('selectionStart');
  });

  test.describe('S3 selectionMode', () => {
    for (const [partial, selected] of [[false, false], [true, true]] as const) {
      test(`${partial ? 'partial' : 'full'}: a box over half of a node ${selected ? 'selects' : 'does not select'} it`, async ({ flow, page }) => {
        await flow.goto('/events');
        if (partial) await page.getByLabel('selectionMode: partial').check();
        const b = await flow.nodeBox('b');
        await flow.boxSelect({ x: b.x - 30, y: b.y - 30 }, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
        await expect(flow.log()).toContainText('selectionEnd');
        if (selected) await expect(flow.node('b')).toHaveClass(/selected/);
        else await expect(flow.node('b')).not.toHaveClass(/selected/);
      });
    }
  });

  test('S4 the arrow keys move every node of a box selection', async ({ flow, page }) => {
    await flow.goto('/basic');
    const { from, to } = await flow.boxAround(['2', '3']);
    await flow.boxSelect(from, to);
    await expect(flow.selectionRect).toBeVisible();
    const [a, b, rect] = [await flow.nodePosition('2'), await flow.nodePosition('3'), await flow.selectionRect.boundingBox()];
    await flow.selectionRect.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await flow.nodePosition('2')).x).toBeGreaterThan(a.x);
    const [a2, b2] = [await flow.nodePosition('2'), await flow.nodePosition('3')];
    expect(Math.abs(a2.x - a.x - (b2.x - b.x))).toBeLessThanOrEqual(0.5);
    await expect.poll(async () => (await flow.selectionRect.boundingBox())!.x).toBeGreaterThan(rect!.x);
  });

  test.describe('S5 confirm before delete', () => {
    test.beforeEach(async ({ flow, page }) => {
      await flow.goto('/events');
      await page.getByLabel('confirm before delete').check();
      await flow.node('b').click();
      await expect(flow.node('b')).toHaveClass(/selected/);
    });

    test('dismissing the dialog keeps the node', async ({ flow, page }) => {
      page.once('dialog', (d) => void d.dismiss());
      await page.keyboard.press('Delete');
      await expect(flow.log()).toContainText('selectionChange');
      await flow.waitViewportIdle();
      await expect(flow.node('b')).toHaveCount(1);
      await expect(flow.edges).toHaveCount(3);
      await expect(flow.log()).not.toContainText('nodesDelete');
    });

    test('accepting it removes the node and its edges and fires delete', async ({ flow, page }) => {
      page.once('dialog', (d) => void d.accept());
      await page.keyboard.press('Delete');
      await expect(flow.node('b')).toHaveCount(0);
      await expect(flow.edge('e-a-b')).toHaveCount(0);
      await expect(flow.edge('e-b-limited')).toHaveCount(0);
      await expect(flow.log()).toContainText('nodesDelete');
      await expect(flow.log()).toContainText('edgesDelete');
      await expect(flow.log().locator('li', { hasText: /^delete / })).toContainText('1 node(s), 2 edge(s)');
    });
  });

  test('S6 a middleware keeps the locked node; other nodes are deleted', async ({ flow, page }) => {
    await flow.goto('/hooks');
    await expect(page.getByTestId('node-count')).toHaveText('4 nodes');
    await flow.node('locked').click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('Delete');
    // click the edge of the node: the colour input in the middle would take the focus, and keys typed in inputs never delete
    await flow.node('n2').click({ position: { x: 4, y: 4 } });
    await expect(flow.node('n2')).toHaveClass(/selected/);
    await page.keyboard.press('Delete');
    await expect(flow.node('n2')).toHaveCount(0);
    await expect(page.getByTestId('node-count')).toHaveText('3 nodes');
    await expect(flow.node('locked')).toHaveCount(1);
  });

  test('S7 delete-middle-node joins the neighbours', async ({ flow, page }) => {
    await flow.goto('/nodes/delete-middle-node');
    await flow.node('n2').click();
    await page.keyboard.press('Backspace');
    await expect(flow.node('n2')).toHaveCount(0);
    await expect(flow.edge('e-n1-n3')).toHaveCount(1);
    await expect(page.getByTestId('status')).toContainText('Joined n1 → n3');
  });

  test('S8 chatbot: deleting a block joins the blocks around it', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    await flow.node('welcome').click();
    await page.keyboard.press('Delete');
    await expect(flow.node('welcome')).toHaveCount(0);
    await expect(flow.edge('e-start-out-menu')).toHaveCount(1);
    await expect(page.getByTestId('event-log')).toContainText('joined 1 link(s)');
  });

  test('S9 deleteKeyCode: only the configured key deletes', async ({ flow, page }) => {
    await page.goto(playgroundUrl({ ...twoNodes(), inputs: { deleteKeyCode: 'x' } }));
    await flow.ready();
    await flow.node('a').click();
    await expect(flow.node('a')).toHaveClass(/selected/);
    await page.keyboard.press('Delete');
    expect((await playgroundNodes(page)).map((n) => n.id)).toEqual(['a', 'b']);
    await page.keyboard.press('x');
    await expect(flow.nodes).toHaveCount(1);
    expect((await playgroundNodes(page)).map((n) => n.id)).toEqual(['b']);
  });

  test('S10 two flows: Delete only affects the flow under the pointer', { tag: '@parity' }, async ({ page }) => {
    await page.goto('/two-flows');
    const a = new FlowPage(page, page.getByTestId('flow-a'));
    const b = new FlowPage(page, page.getByTestId('flow-b'));
    await Promise.all([a.ready(), b.ready()]);
    await a.node('a2').click();
    await expect(a.node('a2')).toHaveClass(/selected/);
    await page.keyboard.press('Delete');
    await expect(a.node('a2')).toHaveCount(0);
    await expect(a.nodes).toHaveCount(1);
    await expect(b.nodes).toHaveCount(2);
    await expect(b.node('b2')).toHaveCount(1);
    await expect(b.edges).toHaveCount(1);
  });
});
