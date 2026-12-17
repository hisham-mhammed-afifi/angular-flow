import { expect, test } from '../fixtures/test';

// Plan §2.18: about a dozen snapshots of the `<ng-flow>` element, Chromium only. Pixels depend on the platform's fonts and rasteriser,
// so the baselines are made and compared in the Playwright Linux image (CI), never on a developer machine:
// locally these tests are skipped unless PW_VISUAL=1 (see e2e/README.md, "Visual snapshots").
test.describe('visual snapshots', () => {
  test.beforeEach(async ({ page, ids }) => {
    void ids; // deterministic ids (crypto.randomUUID, Math.random)
    test.skip(!process.env['CI'] && !process.env['PW_VISUAL'], 'Snapshots are only valid in the Playwright Linux image; set PW_VISUAL=1 to run them anyway.');
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  /** Waits for the viewport and the fonts, then compares the flow element. Moving things (animated edges, motion dots) are masked. */
  const shot = async (flow: import('../fixtures/flow-page').FlowPage, name: string) => {
    await flow.ready();
    await flow.page.evaluate(() => document.fonts.ready);
    await flow.settle();
    await expect(flow.root).toHaveScreenshot(`${name}.png`, {
      animations: 'disabled',
      caret: 'hide',
      maxDiffPixelRatio: 0.01,
      mask: [flow.root.locator('.xy-flow__edge.animated'), flow.root.locator('animateMotion').locator('..')],
    });
  };

  const dark = (page: import('@playwright/test').Page) => page.addInitScript(() => localStorage.setItem('demo-color-mode', 'dark'));

  test('basic, light', { tag: '@visual' }, async ({ flow }) => {
    await flow.goto('/basic');
    await shot(flow, 'basic-light');
  });

  test('basic, dark', { tag: '@visual' }, async ({ flow, page }) => {
    await dark(page);
    await flow.goto('/basic');
    await shot(flow, 'basic-dark');
  });

  test('components: labels, toolbars, backgrounds', { tag: '@visual' }, async ({ flow }) => {
    await flow.goto('/components');
    await shot(flow, 'components-light');
  });

  test('components, dark', { tag: '@visual' }, async ({ flow, page }) => {
    await dark(page);
    await flow.goto('/components');
    await shot(flow, 'components-dark');
  });

  test('markers', { tag: '@visual' }, async ({ flow }) => {
    await flow.goto('/edges/markers');
    await shot(flow, 'markers');
  });

  for (const look of ['Default', 'xy-theme.css', 'Utility classes', 'Turbo flow']) {
    test(`theming look: ${look}`, { tag: '@visual' }, async ({ flow, page }) => {
      await flow.goto('/theming');
      await page.getByRole('group', { name: 'Look' }).getByRole('button', { name: look, exact: true }).click();
      await shot(flow, `theming-${look.toLowerCase().replace(/[^a-z]+/g, '-')}`);
    });
  }

  test('chatbot, initial', { tag: '@visual' }, async ({ flow }) => {
    await flow.goto('/chatbot');
    await shot(flow, 'chatbot');
  });

  test('sub-flows', { tag: '@visual' }, async ({ flow }) => {
    await flow.goto('/sub-flows');
    await shot(flow, 'sub-flows');
  });

  test('edge label buttons', { tag: '@visual' }, async ({ flow }) => {
    await flow.goto('/edges/edge-label-buttons');
    await shot(flow, 'edge-label-buttons');
  });
});
