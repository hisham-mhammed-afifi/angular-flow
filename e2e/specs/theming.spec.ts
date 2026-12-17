import { expect, test } from '../fixtures/test';

const modeButton = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('group', { name: 'Color mode' }).first().getByRole('button', { name, exact: true });

// Plan §2.9
test.describe('colorMode', () => {
  test('T1 the top bar switches to dark, and the choice survives a reload', async ({ flow, page }) => {
    await flow.goto('/basic');
    await expect(flow.root).toHaveClass(/light/);
    await modeButton(page, 'dark').click();
    await expect(page.locator('html')).toHaveClass(/demo-dark/);
    await expect(flow.root).toHaveClass(/dark/);
    await expect(flow.root).toHaveCSS('color-scheme', 'dark');

    await page.reload();
    await flow.ready();
    await expect(page.locator('html')).toHaveClass(/demo-dark/);
    await expect(flow.root).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem('demo-color-mode'))).toBe('dark');
  });

  test('T2 system follows the OS scheme, also when it changes while the page is open', async ({ flow, page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await flow.goto('/basic');
    await modeButton(page, 'system').click();
    await expect(flow.root).toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveClass(/demo-dark/);

    await page.emulateMedia({ colorScheme: 'light' });
    await expect(flow.root).toHaveClass(/light/);
    await expect(flow.root).not.toHaveClass(/dark/);
    await expect(page.locator('html')).not.toHaveClass(/demo-dark/);
  });

  test('T5 the chatbot toggle flips the flow class and aria-pressed', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const toggle = page.getByRole('button', { name: /Dark|Light/ });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(flow.root).toHaveClass(/light/);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(flow.root).toHaveClass(/dark/);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(flow.root).toHaveClass(/light/);
  });
});

test.describe('theming page', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/theming'));

  test('T3 every look re-creates the flow with its nodes; turbo is dark with gradient edges and no minimap', async ({ flow, page }) => {
    const look = (name: string) => page.getByRole('group', { name: 'Look' }).getByRole('button', { name, exact: true });
    await expect(flow.nodes).toHaveCount(4);
    await expect(flow.minimapNodes).toHaveCount(4);

    // xy-theme.css is a component stylesheet that Angular adds while the look is on: it defines `--xy-theme-primary`
    const themeVar = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--xy-theme-primary').trim());
    expect(await themeVar()).toBe('');
    await look('xy-theme.css').click();
    await flow.ready();
    await expect(flow.nodes).toHaveCount(4);
    await expect.poll(themeVar).not.toBe('');

    await look('Utility classes').click();
    await flow.ready();
    await expect(flow.nodes).toHaveCount(4);
    await look('Turbo flow').click();
    await flow.ready();
    await expect(flow.root).toHaveClass(/turbo-flow/);
    await expect(flow.root).toHaveClass(/dark/);
    for (const id of ['t1', 't2', 't3', 't4']) await expect(flow.node(id)).toBeVisible();
    await expect(flow.root.locator('.xy-flow__minimap')).toHaveCount(0);
    const stroke = await flow.edgePath('te1').evaluate((el) => getComputedStyle(el).stroke);
    expect(stroke).toMatch(/url\(["']?#turbo-te1["']?\)/);
    await expect(page.locator('linearGradient[id="turbo-te1"]')).toHaveCount(1);

    await look('Default').click();
    await flow.ready();
    await expect(flow.root).not.toHaveClass(/turbo-flow/);
    await expect(flow.minimapNodes).toHaveCount(4);
  });

  test('T4 unlayered app styles win over the library layer', async ({ flow, page }) => {
    const radius = (id: string) => flow.node(id).evaluate((el) => getComputedStyle(el).borderRadius);
    const defaultRadius = await radius('2');
    await page.getByRole('group', { name: 'Look' }).getByRole('button', { name: 'Utility classes' }).click();
    await flow.ready();
    await expect(flow.node('2')).toHaveClass(/tw-rounded-xl/);
    const utility = await radius('2');
    expect(utility).not.toBe(defaultRadius);
    expect(utility).toBe('12px');
    await expect(flow.node('2')).toHaveCSS('border-top-width', '2px');
  });
});
