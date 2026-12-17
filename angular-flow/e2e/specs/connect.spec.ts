import { playgroundEdges, playgroundUrl, twoNodes } from '../fixtures/playground';
import { expect, test } from '../fixtures/test';

// Plan §2.3: handles and connecting. H1 (connect, pane drop) is in basic.spec.ts.
test.describe('connecting', () => {
  test('H2 click-to-connect makes an edge and logs both click events', { tag: '@parity' }, async ({ flow }) => {
    await flow.goto('/events');
    await expect(flow.edges).toHaveCount(3);
    await flow.clickConnect('a', 'c');
    await expect(flow.edge('xy-edge__a-c')).toHaveCount(1);
    await expect(flow.edges).toHaveCount(4);
    await expect(flow.log()).toContainText('clickConnectStart');
    await expect(flow.log()).toContainText('clickConnectEnd');
  });

  test('H3 a node with a connection limit refuses a second input, and accepts one again after a delete', async ({ flow, page }) => {
    await flow.goto('/events');
    const node = flow.node('limited');
    await expect(node).toContainText('(1/1)');
    await flow.connect('c', 'limited');
    await expect(flow.edges).toHaveCount(3);
    await expect(flow.edge('xy-edge__c-limited')).toHaveCount(0);

    await flow.clickEdge('e-b-limited', 0.3);
    await expect(flow.edge('e-b-limited')).toHaveClass(/selected/);
    await page.keyboard.press('Delete');
    await expect(flow.edge('e-b-limited')).toHaveCount(0);
    await expect(node).toContainText('(0/1)');

    await flow.connect('c', 'limited');
    await expect(flow.edge('xy-edge__c-limited')).toHaveCount(1);
    await expect(node).toContainText('(1/1)');
  });

  test('H4 isValidConnection refuses a link that closes a loop', async ({ flow }) => {
    await flow.goto('/interaction/prevent-cycles');
    await expect(flow.edges).toHaveCount(2);
    await flow.connect('C', 'A');
    await expect(flow.edges).toHaveCount(2);
    await flow.connect('D', 'A');
    await expect(flow.edges).toHaveCount(3);
    await expect(flow.edge('xy-edge__D-A')).toHaveCount(1);
  });

  test.describe('chatbot', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

    test('H5 a source handle that is already used, and a self-loop, are refused', async ({ flow }) => {
      const edges = await flow.edges.count();
      await flow.connect('menu', 'pricing-msg', { sourceHandle: 'orders' });
      await expect(flow.edges).toHaveCount(edges);
      await flow.connect('pricing-msg', 'pricing-msg');
      await expect(flow.edges).toHaveCount(edges);
      // the vip handle 'true' is already used too
      await flow.connect('vip', 'pricing-msg', { sourceHandle: 'true' });
      await expect(flow.edges).toHaveCount(edges);
    });

    test('H6 dragging a new link onto the empty canvas adds a block and its edge', async ({ flow, page }) => {
      const nodes = await flow.nodes.count();
      const edges = await flow.edges.count();
      const from = await flow.center(flow.handle('pricing-msg', 'source'));
      const to = await flow.flowToScreen({ x: 1250, y: 270 });
      await flow.drag(from, to, { steps: 20 });
      await expect(flow.nodes).toHaveCount(nodes + 1);
      await expect(flow.edges).toHaveCount(edges + 1);
      await expect(page.getByTestId('event-log')).toHaveText('Added a message block');
      await expect(page.getByTestId('toolbar-stats')).toContainText(`${nodes + 1} blocks · ${edges + 1} links`);
    });
  });

  test('H7 the custom connection line is drawn while dragging', async ({ flow, page }) => {
    await flow.goto('/events');
    const from = await flow.center(flow.handle('c', 'source'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 3, from.y + 3, { steps: 2 });
    await page.mouse.move(from.x + 90, from.y + 150, { steps: 16 });
    const line = flow.root.locator('.xy-flow__connection path[stroke-dasharray]');
    await expect(line).toHaveAttribute('stroke', '#f43f5e');
    await expect(line).toHaveAttribute('stroke-dasharray', '6 4');
    await page.mouse.up();
    await expect(flow.root.locator('.xy-flow__connection path')).toHaveCount(0);
  });

  test.describe('H8 connectionRadius', () => {
    for (const [radius, connects] of [[60, true], [5, false]] as const) {
      test(`radius ${radius}: releasing 40 px from the handle ${connects ? 'connects' : 'does not connect'}`, async ({ flow, page }) => {
        await page.goto(playgroundUrl({ ...twoNodes(), inputs: { connectionRadius: radius } }));
        await flow.ready();
        const from = await flow.center(flow.handle('a', 'source'));
        const target = await flow.center(flow.handle('b', 'target'));
        await flow.drag(from, { x: target.x, y: target.y - 40 }, { steps: 20 });
        if (connects) await expect.poll(async () => (await playgroundEdges(page)).map((e) => `${e.source}>${e.target}`)).toEqual(['a>b']);
        else {
          await flow.waitViewportIdle();
          expect(await playgroundEdges(page)).toEqual([]);
        }
      });
    }
  });

  // Source to source rather than the plan's target to target: the default nodes' handles have no id, and in loose mode
  // @xyflow/system resolves a missing id to the first of [...source, ...target], so a drag from a target handle starts at the source.
  test.describe('H9 connectionMode', () => {
    for (const [mode, connects] of [['loose', true], ['strict', false]] as const) {
      test(`${mode}: source to source ${connects ? 'connects' : 'does not connect'}`, async ({ flow, page }) => {
        await page.goto(playgroundUrl({ ...twoNodes(), inputs: { connectionMode: mode } }));
        await flow.ready();
        await flow.drag(await flow.center(flow.handle('a', 'source')), await flow.center(flow.handle('b', 'source')), { steps: 20 });
        if (connects) await expect.poll(async () => (await playgroundEdges(page)).length).toBe(1);
        else {
          await flow.waitViewportIdle();
          expect(await playgroundEdges(page)).toEqual([]);
        }
      });
    }
  });

  test('H10 touch-device: click a handle, then another, makes an edge', async ({ flow }) => {
    await flow.goto('/interaction/touch-device');
    const before = await flow.edges.count();
    const nodes = await flow.nodes.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset['id']!));
    await flow.clickConnect(nodes[0], nodes[1]);
    await expect(flow.edges).toHaveCount(before + 1);
  });
});
