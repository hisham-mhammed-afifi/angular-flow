import { PRERENDERED } from '../fixtures/routes';
import { expect, test } from '../fixtures/test';

// Runs in the `ssr` project against the static SSR build (`ng build demo -c production,ssr`), where `basic`, `chatbot`,
// `components` and `theming` are prerendered HTML files.
const nodeCount = (html: string) => (html.match(/class="[^"]*xy-flow__node[ "]/g) ?? []).length;

test.describe('SSR: prerendered routes', () => {
  for (const route of PRERENDERED) {
    test(`SSR1 ${route}: the HTML has nodes, the page hydrates and still works`, async ({ flow, page, request }) => {
      // 1. the raw HTML, no JavaScript involved
      const html = await (await request.get(`/${route}`)).text();
      expect(html).toContain('xy-flow__renderer');
      const prerendered = nodeCount(html);
      expect(prerendered).toBeGreaterThan(0);

      // 2. in a browser: the same nodes, and no NG0 errors (the `guard` fixture fails the test on them)
      await flow.goto(route);
      await expect(flow.nodes).toHaveCount(prerendered);

      // 3. it is interactive after the client took over
      if (route === 'basic') {
        await flow.dragNode('2', 60, 40);
        await expect(flow.edges).toHaveCount(4);
        await flow.connect('2', '3');
        await expect(flow.edges).toHaveCount(5);
      } else {
        // pick a block that is on screen: the first one of the chatbot is not reliably under the pointer
        const id = route === 'chatbot' ? 'pricing-msg' : (await flow.nodes.first().getAttribute('data-id'))!;
        const before = await flow.nodePosition(id);
        await flow.dragNode(id, 60, 40);
        await expect.poll(async () => (await flow.nodePosition(id)).x).toBeGreaterThan(before.x + 20);
      }
    });
  }

  test('SSR2 theming with colorMode "system" and a dark OS resolves to dark after hydration', async ({ flow, page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => localStorage.setItem('demo-color-mode', 'system'));
    await flow.goto('theming');
    await expect(flow.root).toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveClass(/demo-dark/);
    // the OS theme can change without a reload
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(flow.root).toHaveClass(/light/);
  });
});
