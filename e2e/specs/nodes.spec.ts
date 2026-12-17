import { playgroundEvents, playgroundNodes, playgroundUrl, twoNodes } from '../fixtures/playground';
import { expect, test } from '../fixtures/test';

// Plan §2.2 (N7–N11 are in components.spec.ts).
test.describe('nodes', () => {
  test.describe('N2 drag handle', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/nodes/drag-handle'));

    test('only the grip drags the node', async ({ flow }) => {
      const start = await flow.nodePosition('1');
      await flow.dragBy(flow.node('1').locator('.grip-node__body'), 80, 40);
      expect(await flow.nodePosition('1')).toEqual(start);

      // the flow is zoomed by fitView, so compare on screen
      const before = await flow.nodeBox('1');
      await flow.dragBy(flow.node('1').locator('.drag-handle'), 80, 40);
      await expect.poll(async () => (await flow.nodeBox('1')).x).toBeGreaterThan(before.x + 50);
    });

    test('typing in an input.nodrag changes the text and does not move the node', async ({ flow }) => {
      const start = await flow.nodePosition('1');
      const input = flow.node('1').locator('input.nodrag');
      await input.fill('A new label');
      await expect(input).toHaveValue('A new label');
      await input.press('End');
      await input.pressSequentially('!');
      await expect(input).toHaveValue('A new label!');
      expect(await flow.nodePosition('1')).toEqual(start);
    });
  });

  test('N3 snapToGrid snaps a drag to the grid', async ({ flow, page }) => {
    await page.goto(playgroundUrl({ ...twoNodes(), inputs: { snapToGrid: true, snapGrid: [25, 25] } }));
    await flow.ready();
    await flow.dragNode('a', 37, 12);
    await expect.poll(async () => (await flow.nodePosition('a')).x).toBeGreaterThan(0);
    const p = await flow.nodePosition('a');
    expect(p.x % 25).toBeCloseTo(0, 0);
    expect(p.y % 25).toBeCloseTo(0, 0);
    expect(p.x).toBeLessThanOrEqual(50);
  });

  test('N4 nodeExtent clamps a dragged node', async ({ flow, page }) => {
    await page.goto(playgroundUrl({ ...twoNodes(), inputs: { nodeExtent: [[0, 0], [500, 300]] } }));
    await flow.ready();
    await flow.dragNode('b', 380, 260);
    await flow.waitViewportIdle();
    const size = await flow.node('b').evaluate((el) => ({ w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight }));
    await expect.poll(async () => (await flow.nodePosition('b')).x).toBeGreaterThan(300);
    const p = await flow.nodePosition('b');
    expect(p.x + size.w).toBeLessThanOrEqual(500.5);
    expect(p.y + size.h).toBeLessThanOrEqual(300.5);

    await flow.dragNode('a', -60, -20);
    const a = await flow.nodePosition('a');
    expect(a.x).toBeGreaterThanOrEqual(-0.5);
    expect(a.y).toBeGreaterThanOrEqual(-0.5);
  });

  test('N5 Ctrl+click adds to and removes from the selection', { tag: '@parity' }, async ({ flow }) => {
    await flow.goto('/basic');
    await flow.node('2').click({ modifiers: ['Control'] });
    await flow.node('3').click({ modifiers: ['Control'] });
    await expect(flow.node('2')).toHaveClass(/selected/);
    await expect(flow.node('3')).toHaveClass(/selected/);
    await flow.node('2').click({ modifiers: ['Control'] });
    await expect(flow.node('2')).not.toHaveClass(/selected/);
    await expect(flow.node('3')).toHaveClass(/selected/);
  });

  test('N6 dragging the selection rectangle moves every selected node by the same delta', async ({ flow }) => {
    await flow.goto('/basic');
    const { from, to } = await flow.boxAround(['2', '3']);
    await flow.boxSelect(from, to);
    await expect(flow.selectionRect).toBeVisible();
    const [a, b] = [await flow.nodePosition('2'), await flow.nodePosition('3')];
    await flow.dragBy(flow.selectionRect, 60, 40);
    await expect.poll(async () => (await flow.nodePosition('2')).x).toBeGreaterThan(a.x + 20);
    const [a2, b2] = [await flow.nodePosition('2'), await flow.nodePosition('3')];
    expect(Math.abs(a2.x - a.x - (b2.x - b.x))).toBeLessThanOrEqual(1);
    expect(Math.abs(a2.y - a.y - (b2.y - b.y))).toBeLessThanOrEqual(1);
    expect(a2.y).toBeGreaterThan(a.y + 10);
  });

  test.describe('N12 update-node', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/nodes/update-node'));

    test('the label field changes the node text', async ({ flow, page }) => {
      await page.getByLabel('Label').fill('Renamed');
      await expect(flow.node('1')).toContainText('Renamed');
    });

    test('the colour field changes the node background', async ({ flow, page }) => {
      await page.locator('.update-node input[type=color]').fill('#ff0000');
      await expect(flow.node('1')).toHaveCSS('background-color', 'rgb(255, 0, 0)');
    });

    test('"Hide it" hides the node and its edges', async ({ flow, page }) => {
      await page.getByLabel('Hide it').check();
      // hidden elements are not rendered at all
      await expect(flow.node('1')).toHaveCount(0);
      await expect(flow.edges).toHaveCount(0);
      await expect(flow.node('2')).toBeVisible();
      await page.getByLabel('Hide it').uncheck();
      await expect(flow.node('1')).toBeVisible();
      await expect(flow.edges).toHaveCount(2);
    });
  });

  test('N13 a dragged node highlights the node it overlaps, and only while it overlaps', async ({ flow, page }) => {
    await flow.goto('/nodes/intersections');
    const from = await flow.center(flow.node('0'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 3, from.y + 3, { steps: 2 });
    await page.mouse.move(from.x + 40, from.y + 160, { steps: 16 });
    // positions reach the store once per frame; a last small move lets (nodeDrag) see where the node ended up (WebKit batches the moves)
    await flow.settle();
    await page.mouse.move(from.x + 41, from.y + 160);
    await expect(flow.node('1')).toHaveClass(/overlap/);
    await page.mouse.up();
    await expect(flow.node('1')).not.toHaveClass(/overlap/);
  });

  test.describe('N14 interaction flags', () => {
    test('nodesDraggable=false: a drag moves nothing', async ({ flow, page }) => {
      await page.goto(playgroundUrl({ ...twoNodes(), inputs: { nodesDraggable: false } }));
      await flow.ready();
      const start = await flow.nodePosition('a');
      await flow.dragNode('a', 80, 50);
      await flow.waitViewportIdle();
      expect(await flow.nodePosition('a')).toEqual(start);
      expect((await playgroundNodes(page)).find((n) => n.id === 'a')?.position).toEqual({ x: 0, y: 0 });
      expect((await playgroundEvents(page)).map((e) => e.name)).not.toContain('nodeDragStop');
    });

    test('elementsSelectable=false: a click selects nothing', async ({ flow, page }) => {
      await page.goto(playgroundUrl({ ...twoNodes(), inputs: { elementsSelectable: false } }));
      await flow.ready();
      await flow.node('a').click();
      await expect.poll(async () => (await playgroundEvents(page)).map((e) => e.name)).toContain('nodeClick');
      await expect(flow.node('a')).not.toHaveClass(/selected/);
    });
  });
});
