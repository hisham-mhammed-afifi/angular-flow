import { ROUTES } from '../fixtures/routes';
import { expect, test } from '../fixtures/test';

// axe with the default rules. A route may only be excluded here with a linked issue.
test.describe('axe: no serious or critical violations', () => {
  for (const route of ROUTES) {
    test(`A1 ${route.path}`, { tag: '@smoke' }, async ({ flow, axe }) => {
      // the stress page renders 1000 nodes, which makes axe slow
      if (route.path === 'stress') test.slow();
      await flow.goto(route.path);
      expect(await axe.check()).toEqual([]);
    });
  }

  for (const path of ['basic', 'chatbot', 'theming']) {
    test(`A2 ${path} in dark mode`, async ({ flow, axe, page }) => {
      await page.addInitScript(() => localStorage.setItem('demo-color-mode', 'dark'));
      await flow.goto(path);
      await expect(flow.root).toHaveClass(/dark/);
      expect(await axe.check()).toEqual([]);
    });
  }
});

test('A3 basic: controls, minimap, nodes and descriptions are labelled', async ({ flow, page }) => {
  await flow.goto('basic');
  await expect(page.getByRole('button', { name: /zoom in/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /zoom out/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /fit view/i })).toBeVisible();
  await expect(flow.root.getByRole('img', { name: /mini ?map/i })).toBeVisible();
  await expect(flow.root.locator('.xy-flow__node[role="group"]').first()).toBeAttached();
  const described = await flow.nodes.first().getAttribute('aria-describedby');
  expect(described).toBeTruthy();
  await expect(page.locator(`#${described}`)).toBeAttached();
});
