import { expect, test } from '../fixtures/test';

// Plan §2.14: one behaviour test for the example pages that no other scenario covers.
test('computing-flows: editing a number and connecting a third one change the sum', async ({ flow, page }) => {
  await flow.goto('/interaction/computing-flows');
  const sum = page.getByTestId('sum-total');
  await expect(sum).toHaveText('7');
  await flow.node('a').getByLabel('Value').fill('10');
  await expect(sum).toHaveText('14');

  await flow.connect('c', 'sum');
  await expect(flow.node('sum')).toContainText('Sum of 3 input(s)');
  await expect(sum).toHaveText('19');
});

test('contextual-zoom: dot far out, title at 1, details close up', async ({ flow, page }) => {
  await flow.goto('/interaction/contextual-zoom');
  const node = flow.node('0');
  const zoomTo = async (predicate: (z: number) => boolean, deltaY: number) => {
    for (let i = 0; i < 40 && !predicate((await flow.viewport()).zoom); i++) {
      await flow.wheelZoom(deltaY, await flow.center(node));
      await flow.settle();
    }
    await flow.waitViewportIdle();
  };
  // fitView leaves it somewhere in between; zoom far out, then in through the levels
  await zoomTo((z) => z < 0.7, 120);
  await expect(node.locator('.zoom-node__dot')).toBeVisible();
  await expect(node.locator('strong')).toHaveCount(0);

  await zoomTo((z) => z >= 0.7 && z < 1.4, -60);
  await expect(node.locator('strong')).toHaveText('Welcome');
  await expect(node.locator('p')).toHaveCount(0);

  await zoomTo((z) => z >= 1.4, -60);
  await expect(node.locator('p')).toContainText('zoom in to read the details');
  await page.keyboard.press('Escape');
});

test('helper-lines: a node snaps to another one and shows the guide while dragging', async ({ flow, page }) => {
  await flow.goto('/interaction/helper-lines');
  const target = await flow.nodePosition('0');
  const start = await flow.center(flow.node('2'));
  const startPos = await flow.nodePosition('2');
  const z = (await flow.viewport()).zoom;
  // node 3 (index 2) sits at x 60; node 1 at x 0: move it to within a few pixels of node 1's left edge
  const dx = (target.x - startPos.x) * z + 4;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 3, start.y + 3, { steps: 2 });
  await page.mouse.move(start.x + dx, start.y + 3, { steps: 20 });
  await expect(flow.root.locator('.helper-line--v')).toBeVisible();
  await page.mouse.up();
  await expect(flow.root.locator('.helper-line--v')).toHaveCount(0);
  await expect.poll(async () => (await flow.nodePosition('2')).x).toBeCloseTo(target.x, 0);
});

test('animating-edges: animateMotion on one edge, the animated class on another', async ({ flow }) => {
  await flow.goto('/edges/animating-edges');
  await expect(flow.edge('e1-2').locator('animateMotion')).toHaveCount(1);
  await expect(flow.edge('e1-3')).toHaveClass(/animated/);
  await expect(flow.edge('e1-2')).not.toHaveClass(/animated/);
});

test('download-image: Download PNG saves flow.png', async ({ flow, page }) => {
  await flow.goto('/misc/download-image');
  const button = page.getByRole('button', { name: 'Download PNG' });
  const downloadPromise = page.waitForEvent('download');
  await button.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('flow.png');
  const bytes = await (await import('node:fs/promises')).readFile((await download.path())!);
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await expect(button).toBeEnabled();
  await expect(button).toHaveText('Download PNG');
});

test.describe('hooks', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/hooks'));

  test('injectKeyPress, overlap, injectNodesData and toObject show up in the sidebar', async ({ flow, page }) => {
    const shift = page.getByTestId('shift');
    await expect(shift).toHaveText('not pressed');
    await page.keyboard.down('Shift');
    await expect(shift).toHaveText('Shift is down');
    await page.keyboard.up('Shift');
    await expect(shift).toHaveText('not pressed');

    await expect(page.getByRole('button', { name: /toObject\(\)/ })).toHaveText('toObject(): 0');
    await page.getByRole('button', { name: /toObject\(\)/ }).click();
    await expect(page.getByRole('button', { name: /toObject\(\)/ })).toHaveText('toObject(): 4');

    // overlap: drag n2 over n3 and stop on it
    // grab the node by its corner: its middle is the colour label, which is `nodrag`
    const [b2, b3] = [await flow.nodeBox('n2'), await flow.nodeBox('n3')];
    const from = { x: b2.x + 4, y: b2.y + 4 };
    const to = { x: b3.x + 4, y: b3.y + 4 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 3, from.y + 3, { steps: 2 });
    await page.mouse.move(to.x, to.y - 10, { steps: 20 });
    // positions reach the store once per frame; a last small move lets (nodeDrag) see where the node ended up (WebKit batches the moves)
    await flow.settle();
    await page.mouse.move(to.x + 1, to.y - 10);
    await expect(page.getByTestId('overlap')).toHaveText('n3');
    await page.mouse.up();
    await expect(page.getByTestId('overlap')).toHaveText('none');

    // selected-data follows the colour input (n2 now lies over n3, so use it)
    await flow.node('n2').click({ position: { x: 4, y: 4 } });
    await expect(page.getByTestId('selected-data')).toContainText('#fde68a');
    await flow.node('n2').locator('input[type=color]').fill('#ff0000');
    await expect(page.getByTestId('selected-data')).toContainText('#ff0000');
  });
});
