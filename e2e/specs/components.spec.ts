import { expect, test } from '../fixtures/test';

// Plan §2.2 N7–N11: the node resizer and the node toolbars, plus P8, the viewport portal.
test.describe('components', () => {
  test.describe('on the components page', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/components'));

    const size = (flow: import('../fixtures/flow-page').FlowPage, id: string) =>
      flow.node(id).evaluate((el) => ({ w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight }));
    const resizeHandle = (flow: import('../fixtures/flow-page').FlowPage, id: string, corner: string) =>
      flow.node(id).locator(`.xy-flow__resize-control.handle.${corner.split(' ').join('.')}`);

    test('N7 the resizer grows a node, stops at the minimum and keeps the children inside', async ({ flow }) => {
      await flow.node('group').click({ position: { x: 6, y: 6 } });
      await expect(flow.node('group')).toHaveClass(/selected/);
      const start = await size(flow, 'group');
      const zoom = (await flow.viewport()).zoom;
      const grip = resizeHandle(flow, 'group', 'bottom right');

      await flow.dragBy(grip, 80, 60);
      await expect.poll(() => size(flow, 'group').then((s) => s.w)).toBeGreaterThan(start.w + 40);
      const grown = await size(flow, 'group');
      expect(grown.w).toBeCloseTo(start.w + 80 / zoom, -1);
      expect(grown.h).toBeCloseTo(start.h + 60 / zoom, -1);
      const group = await flow.nodeBox('group');
      for (const id of ['child-1', 'child-2']) {
        const child = await flow.nodeBox(id);
        expect(child.x).toBeGreaterThanOrEqual(group.x - 1);
        expect(child.y).toBeGreaterThanOrEqual(group.y - 1);
        expect(child.x + child.width).toBeLessThanOrEqual(group.x + group.width + 1);
        expect(child.y + child.height).toBeLessThanOrEqual(group.y + group.height + 1);
      }

      // far past the minimum (100 x 40): the children (extent: 'parent') stop the shrinking first, at the edge of child-2
      const now = await flow.nodeBox('group');
      const c = await flow.center(grip);
      await flow.drag(c, { x: now.x - 20, y: now.y - 20 }, { steps: 30 });
      await expect.poll(() => size(flow, 'group').then((s) => s.w)).toBeLessThan(grown.w - 20);
      await flow.waitViewportIdle();
      const small = await size(flow, 'group');
      const child = await flow.nodeBox('child-2');
      const box = await flow.nodeBox('group');
      expect(small.w).toBeGreaterThan(150); // not the 100 px minimum: child-2 ends at x = 330
      expect(small.w).toBeLessThanOrEqual(332);
      expect(box.x + box.width).toBeGreaterThanOrEqual(child.x + child.width - 1);
      expect(box.y + box.height).toBeGreaterThanOrEqual(child.y + child.height - 1);
    });

    test('N7 resizing from the top-left corner leaves the children where they are on screen', async ({ flow }) => {
      await flow.node('group').click({ position: { x: 6, y: 6 } });
      const before = await flow.nodeBox('child-2');
      const groupBefore = await flow.nodeBox('group');
      await flow.dragBy(resizeHandle(flow, 'group', 'top left'), 40, 30);
      await expect.poll(async () => (await flow.nodeBox('group')).x).toBeGreaterThan(groupBefore.x + 20);
      const after = await flow.nodeBox('child-2');
      expect(after.x).toBeCloseTo(before.x, 0);
      expect(after.y).toBeCloseTo(before.y, 0);
    });

    test('N8 the aspect-ratio control keeps the ratio and the width between 80 and 300', async ({ flow }) => {
      // not the top: the edge into this node passes over it (an edge of a child is drawn above a top-level node)
      await flow.node('aspect').click({ position: { x: 10, y: 100 } });
      const grip = flow.node('aspect').locator('.xy-flow__resize-control.icon-control');
      await expect(grip).toBeVisible();
      const ratio = async () => {
        const s = await size(flow, 'aspect');
        return { ...s, ratio: s.w / s.h };
      };
      const start = await ratio();
      expect(start.ratio).toBeCloseTo(1, 1);

      await flow.dragBy(grip, 60, 25);
      await expect.poll(() => size(flow, 'aspect').then((s) => s.w)).toBeGreaterThan(start.w + 10);
      expect(Math.abs((await ratio()).ratio - 1)).toBeLessThanOrEqual(1 / 80);

      await flow.dragBy(grip, 900, 700, { steps: 30 });
      await flow.waitViewportIdle();
      const big = await ratio();
      expect(big.w).toBeLessThanOrEqual(300);
      expect(big.w).toBeGreaterThan(200);
      expect(Math.abs(big.ratio - 1)).toBeLessThanOrEqual(1 / 80);

      await flow.dragBy(grip, -900, -700, { steps: 30 });
      await flow.waitViewportIdle();
      const small = await ratio();
      expect(small.w).toBeGreaterThanOrEqual(79);
      expect(small.w).toBeLessThan(120);
      expect(Math.abs(small.ratio - 1)).toBeLessThanOrEqual(1 / 78);
    });

    test('N9 the node toolbar follows the selection, its position setting, and does not scale with the zoom', async ({ flow, page }) => {
      const toolbar = flow.root.locator('.xy-flow__node-toolbar').filter({ hasText: 'Cut' });
      await expect(toolbar).toBeHidden();
      await flow.node('toolbar-node').click({ position: { x: 6, y: 6 } });
      await expect(toolbar).toBeVisible();
      let node = await flow.nodeBox('toolbar-node');
      let bar = (await toolbar.boundingBox())!;
      expect(bar.y + bar.height).toBeLessThanOrEqual(node.y + 1); // "top" is the default

      await page.getByLabel('Toolbar position').selectOption('bottom');
      await expect.poll(async () => (await toolbar.boundingBox())!.y).toBeGreaterThanOrEqual(node.y + node.height - 1);
      node = await flow.nodeBox('toolbar-node');
      bar = (await toolbar.boundingBox())!;
      expect(bar.y).toBeGreaterThanOrEqual(node.y + node.height - 1);

      // zoom in: the node grows, the toolbar keeps its size
      const barHeight = bar.height;
      const nodeHeight = node.height;
      const at = await flow.center(flow.node('toolbar-node'));
      for (let i = 0; i < 3; i++) await flow.wheelZoom(-300, at);
      await expect.poll(async () => (await flow.nodeBox('toolbar-node')).height).toBeGreaterThan(nodeHeight * 1.2);
      await flow.waitViewportIdle();
      await expect(toolbar).toBeVisible();
      expect((await toolbar.boundingBox())!.height).toBeCloseTo(barHeight, 0);

      await flow.root.locator('.xy-flow__pane').click({ position: { x: 20, y: 120 } });
      await expect(toolbar).toBeHidden();
    });

    test('N10 the multi-node toolbar sits below both nodes and can be switched off', async ({ flow, page }) => {
      const button = page.getByRole('button', { name: 'Group these two' });
      await expect(button).toBeVisible();
      const [a, b, bar] = [await flow.nodeBox('multi-a'), await flow.nodeBox('multi-b'), (await button.boundingBox())!];
      expect(bar.y).toBeGreaterThanOrEqual(Math.max(a.y + a.height, b.y + b.height) - 1);
      expect(bar.x).toBeGreaterThanOrEqual(Math.min(a.x, b.x) - 2); // align: start

      await page.getByLabel('multi-node toolbar').uncheck();
      await expect(button).toBeHidden();
      await page.getByLabel('multi-node toolbar').check();
      await expect(button).toBeVisible();
    });

    test('P8 the viewport portal stays at its flow position when panning and zooming', async ({ flow }) => {
      const note = flow.root.locator('.annotation');
      const offset = async () => {
        const [n, g] = [(await note.boundingBox())!, await flow.nodeBox('group')];
        return { x: n.x - g.x, y: n.y - g.y, left: n.x, top: n.y };
      };
      const before = await offset();
      await flow.panBy(100, 60);
      await expect.poll(async () => (await offset()).left).toBeCloseTo(before.left + 100, 0);
      const panned = await offset();
      expect(panned.top).toBeCloseTo(before.top + 60, 0);
      expect(panned.x).toBeCloseTo(before.x, 0);

      const v0 = await flow.viewport();
      for (let i = 0; i < 2; i++) await flow.wheelZoom(-300);
      await expect.poll(async () => (await flow.viewport()).zoom).toBeGreaterThan(v0.zoom * 1.3);
      await flow.waitViewportIdle();
      const v1 = await flow.viewport();
      const zoomed = await offset();
      const scale = v1.zoom / v0.zoom;
      expect(zoomed.x).toBeCloseTo(panned.x * scale, -1);
      expect(zoomed.y).toBeCloseTo(panned.y * scale, -1);
    });
  });

  test.describe('on the chatbot page', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/chatbot'));

    test('N11 the toolbar of a block duplicates and deletes it; the start block has no Delete', async ({ flow, page }) => {
      const stats = page.getByTestId('toolbar-stats');
      const duplicate = page.getByRole('button', { name: 'Duplicate', exact: true });
      const remove = page.getByRole('button', { name: 'Delete', exact: true });
      const [nodes, edges] = [await flow.nodes.count(), await flow.edges.count()];
      await expect(stats).toHaveText(`${nodes} blocks · ${edges} links`);

      await flow.node('welcome').click({ position: { x: 8, y: 8 } });
      await expect(duplicate).toBeVisible();
      await expect(remove).toBeVisible();
      await duplicate.click();
      await expect(flow.nodes).toHaveCount(nodes + 1);
      await expect(stats).toContainText(`${nodes + 1} blocks`);

      // the start block sits at the canvas edge, partly under the new block's toolbar: select it from the keyboard
      await flow.node('start').focus();
      await page.keyboard.press('Enter');
      await expect(flow.node('start')).toHaveClass(/selected/);
      await expect(remove).toHaveCount(0);
      await expect(duplicate).toHaveCount(0);
    });
  });
});
