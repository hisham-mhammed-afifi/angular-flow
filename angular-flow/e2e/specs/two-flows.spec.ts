import { FlowPage } from '../fixtures/flow-page';
import { expect, test } from '../fixtures/test';

// Plan §2.8 / §2.9: the two-flows page. K10 (keyboard isolation) is in keyboard-a11y.spec.ts, S10 (Delete) in selection.spec.ts.
test.describe('two flows', () => {
  let a: FlowPage;
  let b: FlowPage;
  test.beforeEach(async ({ page }) => {
    await page.goto('/two-flows');
    a = new FlowPage(page, page.getByTestId('flow-a'));
    b = new FlowPage(page, page.getByTestId('flow-b'));
    await a.ready();
    await b.ready();
  });

  test('each flow has its own viewport: zooming one leaves the other alone', async () => {
    const beforeA = await a.viewport();
    const beforeB = await b.viewport();
    // fitView leaves the small flows at the maximum zoom, so zoom out
    await a.wheelZoom(300);
    await expect.poll(async () => (await a.viewport()).zoom).toBeLessThan(beforeA.zoom);
    await a.waitViewportIdle();
    expect(await b.viewport()).toEqual(beforeB);
  });

  test('a selection and a drag stay inside their flow', async () => {
    await a.node('a1').click();
    await expect(a.node('a1')).toHaveClass(/selected/);
    await b.node('b1').click();
    // a click in B does not clear A's selection: selection is per flow
    await expect(b.node('b1')).toHaveClass(/selected/);
    await expect(a.node('a1')).toHaveClass(/selected/);

    const startB = await b.nodePosition('b2');
    await a.dragNode('a2', 40, 20);
    expect(await b.nodePosition('b2')).toEqual(startB);
    await expect(a.nodes).toHaveCount(2);
    await expect(b.nodes).toHaveCount(2);
  });

  test('both flows follow the colour mode of the top bar', async ({ page }) => {
    await page.getByRole('group', { name: 'Color mode' }).first().getByRole('button', { name: 'dark', exact: true }).click();
    await expect(a.root.locator('ng-flow')).toHaveClass(/dark/);
    await expect(b.root.locator('ng-flow')).toHaveClass(/dark/);
  });
});
