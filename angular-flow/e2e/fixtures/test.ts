import { test as base, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';

import { FlowPage } from './flow-page';

export { expect };

export interface AxeFixture {
  /** Runs axe on the page (or one element) and returns the serious and critical violations, formatted. */
  check(scope?: string): Promise<string[]>;
}

interface Fixtures {
  /** The first `<ng-flow>` of the page. */
  flow: FlowPage;
  /** Fails the test on page errors, console errors, Angular `NG0…` warnings and failed same-origin requests. */
  guard: void;
  /** Opt-in: replaces `crypto.randomUUID` with a counter and `Math.random` with a seeded PRNG. */
  ids: void;
  axe: AxeFixture;
}

interface Options {
  /** Console and page errors that are expected in this test. Everything else still fails it. */
  allowConsole: RegExp[];
}

const AXE_PATH = resolve(process.cwd(), 'node_modules/axe-core/axe.min.js');

type AxeResults = { violations: { id: string; impact?: string; help: string; nodes: { target: unknown[] }[] }[] };

async function runAxe(page: Page, scope?: string): Promise<string[]> {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ path: AXE_PATH });
  const results = await page.evaluate(async (selector) => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown) => Promise<unknown> } }).axe;
    return (await axe.run(selector ? { include: [selector] } : document)) as AxeResults;
  }, scope);
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}${v.nodes.length > 3 ? ` +${v.nodes.length - 3}` : ''})`);
}

export const test = base.extend<Fixtures & Options>({
  allowConsole: [[], { option: true }],

  flow: async ({ page }, use) => {
    await use(new FlowPage(page));
  },

  guard: [
    async ({ page, allowConsole, baseURL }, use) => {
      const origin = baseURL ? new URL(baseURL).origin : '';
      const problems: string[] = [];
      const note = (kind: string, text: string) => {
        if (!allowConsole.some((re) => re.test(text))) problems.push(`${kind}: ${text}`);
      };
      page.on('pageerror', (e) => note('pageerror', e.message));
      page.on('console', (m) => {
        const text = m.text();
        if (m.type() === 'error' || (m.type() === 'warning' && /NG0\d+/.test(text))) note(`console.${m.type()}`, text);
      });
      page.on('requestfailed', (r) => {
        if (r.url().startsWith(origin) && r.failure()?.errorText !== 'net::ERR_ABORTED') note('requestfailed', `${r.url()} ${r.failure()?.errorText}`);
      });
      page.on('response', (r) => {
        if (r.url().startsWith(origin) && r.status() >= 400) note('response', `${r.status()} ${r.url()}`);
      });
      await use();
      expect(problems, 'the page logged errors').toEqual([]);
    },
    { auto: true },
  ],

  ids: async ({ page }, use) => {
    await page.addInitScript(() => {
      let n = 0;
      crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` as `${string}-${string}-${string}-${string}-${string}`;
      let seed = 1234567;
      Math.random = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
    });
    await use();
  },

  axe: async ({ page }, use) => {
    await use({ check: (scope) => runAxe(page, scope) });
  },
});
