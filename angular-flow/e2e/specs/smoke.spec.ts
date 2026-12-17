import { PARITY_ROUTES, ROUTES } from '../fixtures/routes';
import { expect, test } from '../fixtures/test';

test.describe('smoke: every route', () => {
  for (const route of ROUTES) {
    test(`SM1 ${route.path} loads, renders nodes and logs no errors`, { tag: ['@smoke', ...(PARITY_ROUTES.includes(route.path) ? ['@parity'] : [])] }, async ({ flow, page }) => {
      await flow.goto(route.path);
      await expect(flow.nodes.first()).toBeVisible();
      await expect(page.locator('.example-header strong')).toHaveText(route.title);
      expect(new URL(page.url()).pathname).toBe(`/${route.path}`);
      // errors, NG0 warnings and failed same-origin requests fail the test through the `guard` fixture
    });
  }
});

test.describe('smoke: navigation', () => {
  test('SM2 the sidebar lists exactly the 29 routes, and aliases lead to a page', { tag: ['@smoke', '@desktop'] }, async ({ page }) => {
    await page.goto('/basic');
    const hrefs = await page.locator('nav.sidebar a:not(.alias)').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
    expect(hrefs.sort()).toEqual(ROUTES.map((r) => `/${r.path}`).sort());
    expect(ROUTES).toHaveLength(29);

    const aliases = await page.locator('nav.sidebar a.alias').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
    expect(aliases.length).toBeGreaterThan(0);
    for (const href of aliases) expect(hrefs, `alias ${href} points at a page`).toContain(href);

    // an alias navigates to the page that owns the example
    await page.locator('nav.sidebar a.alias', { hasText: 'Connection limit' }).click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.locator('.example-header strong')).toHaveText('Events');
  });

  test('SM2 the menu button toggles the sidebar below 1200px', { tag: '@smoke' }, async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto('/basic');
    const nav = page.locator('nav.sidebar');
    await expect(nav).toHaveCount(0);
    await page.getByRole('button', { name: 'Toggle the example list' }).click();
    await expect(nav).toBeVisible();
    await page.getByRole('button', { name: 'Toggle the example list' }).click();
    await expect(nav).toHaveCount(0);
  });

  test('SM3 an unknown route redirects to the chatbot', { tag: '@smoke' }, async ({ flow, page }) => {
    await page.goto('/nope');
    await expect(page).toHaveURL(/\/chatbot$/);
    await flow.ready();
  });
});
