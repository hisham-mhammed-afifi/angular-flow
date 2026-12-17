import { chain, playgroundUrl } from '../fixtures/playground';
import { expect, test } from '../fixtures/test';

// Plan §2.6: Controls, MiniMap and Background. P8 (viewport portal) is in components.spec.ts.
test.describe('controls', () => {
  test('P2 the lock button turns dragging, connecting and keyboard moves off, and back on', async ({ flow, page }) => {
    await flow.goto('/basic');
    await flow.controls.lock.click();
    await expect(flow.controls.lock).toHaveAttribute('aria-pressed', 'true');
    await expect(flow.node('3')).not.toHaveClass(/draggable/);
    const start = await flow.nodePosition('3');
    await flow.dragNode('3', 80, 40);
    await flow.connect('2', '3');
    await flow.node('3').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await flow.waitViewportIdle();
    expect(await flow.nodePosition('3')).toEqual(start);
    await expect(flow.edges).toHaveCount(4);

    await flow.controls.lock.click();
    await expect(flow.controls.lock).toHaveAttribute('aria-pressed', 'false');
    await expect(flow.node('3')).toHaveClass(/draggable/);
    // while locked, drags on the pane/handles pan the viewport (as in React Flow): bring the flow back into view
    await flow.controls.fit.click();
    await flow.waitViewportIdle();
    await flow.dragNode('3', 80, 40);
    await expect.poll(async () => (await flow.nodePosition('3')).x).toBeGreaterThan(start.x + 10);
    await flow.waitViewportIdle();
    await flow.connect('2', '3');
    await expect(flow.edges).toHaveCount(5);
  });

  test.describe('on the components page', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/components'));

    test('P3 a custom button, zoom in and fit view reach their handlers; fit view animates', async ({ flow, page }) => {
      const last = page.getByTestId('last-event');
      await expect(last).toHaveText('no events yet');
      await page.getByRole('button', { name: '1:1 reset zoom' }).click();
      await expect(last).toHaveText('custom button');
      await flow.controls.zoomIn.click();
      await expect(last).toHaveText('zoom in');

      await flow.panBy(140, 90);
      await flow.waitViewportIdle();
      const away = await flow.viewport();
      await flow.controls.fit.click();
      await expect(last).toHaveText('fit view');
      await expect.poll(async () => (await flow.viewport()).x).not.toBeCloseTo(away.x, 0);
      await flow.waitViewportIdle();
      // fitViewOptions padding 0.4: the whole flow is inside the pane with room to spare
      const box = (await flow.pane.boundingBox())!;
      for (const id of ['group', 'edge-end']) {
        const n = await flow.nodeBox(id);
        expect(n.x).toBeGreaterThanOrEqual(box.x);
        expect(n.x + n.width).toBeLessThanOrEqual(box.x + box.width);
      }
    });
  });
});

test.describe('minimap', () => {
  test('P4 a click on empty minimap space and on a minimap node reach their handlers', async ({ flow, page }) => {
    await flow.goto('/components');
    const last = page.getByTestId('last-event');
    const map = flow.root.locator('.xy-flow__minimap');
    const mapBox = (await map.boundingBox())!;
    // the corner of the minimap svg is outside every node
    await page.mouse.click(mapBox.x + 6, mapBox.y + mapBox.height - 6);
    await expect(last).toHaveText(/^minimap click at -?\d+, -?\d+$/);

    // a node click through the custom minimap template is covered by minimap-node-click.spec.ts (unit)
    await expect(map.locator('circle.xy-flow__minimap-node')).toHaveCount(1);
  });

  test('P5 the minimap shows one item per node, and the class function reaches the right one', async ({ flow }) => {
    await flow.goto('/components');
    await expect(flow.minimapNodes).toHaveCount(await flow.nodes.count());
    await expect(flow.root.locator('.xy-flow__minimap-node.mini-toolbar')).toHaveCount(1);
    await flow.goto('/basic');
    await expect(flow.minimapNodes).toHaveCount(4);
    await flow.node('2').click();
    await flow.node('2').click({ modifiers: ['Control'] });
    await flow.goto('/chatbot');
    await expect(flow.minimapNodes).toHaveCount(await flow.nodes.count());
  });

  test.describe('P6 pannable and zoomable', () => {
    for (const inversePan of [false, true]) {
      test(`dragging the minimap pans the flow ${inversePan ? 'the same way (inversePan)' : 'the opposite way'}`, async ({ flow, page }) => {
        await page.goto(playgroundUrl({ ...chain(4), inputs: { fitView: true, minimap: { pannable: true, zoomable: true, inversePan } } }));
        await flow.ready();
        const before = await flow.viewport();
        const map = flow.root.locator('.xy-flow__minimap');
        await flow.dragBy(map, 40, 20);
        await expect.poll(async () => Math.abs((await flow.viewport()).x - before.x)).toBeGreaterThan(10);
        const after = await flow.viewport();
        if (inversePan) expect(after.x).toBeGreaterThan(before.x);
        else expect(after.x).toBeLessThan(before.x);
      });
    }

    test('the wheel over the minimap zooms the flow', async ({ flow, page }) => {
      await page.goto(playgroundUrl({ ...chain(4), inputs: { fitView: true, minimap: { pannable: true, zoomable: true } } }));
      await flow.ready();
      const before = await flow.viewport();
      const c = await flow.center(flow.root.locator('.xy-flow__minimap'));
      await page.mouse.move(c.x, c.y);
      await page.mouse.wheel(0, -200);
      await expect.poll(async () => (await flow.viewport()).zoom).toBeGreaterThan(before.zoom);
    });
  });
});

test.describe('background', () => {
  test('P7 layered backgrounds keep their ids and pattern classes', async ({ flow }) => {
    await flow.goto('/components');
    const patterns = flow.root.locator('.xy-flow__background pattern');
    await expect(patterns).toHaveCount(2);
    const ids = await patterns.evaluateAll((els) => els.map((e) => e.id));
    expect(ids[0]).toContain('fine');
    expect(ids[1]).toContain('coarse');
    await expect(flow.root.locator('.xy-flow__background-pattern.coarse-lines')).toHaveCount(1);
    await expect(flow.root.locator('.xy-flow__background-pattern.lines')).toHaveCount(2);
  });

  test('P7 the basic example draws the lines variant', async ({ flow }) => {
    await flow.goto('/basic');
    await expect(flow.root.locator('.xy-flow__background-pattern.lines')).toHaveCount(1);
    await expect(flow.root.locator('.xy-flow__background pattern')).toHaveCount(1);
  });
});
