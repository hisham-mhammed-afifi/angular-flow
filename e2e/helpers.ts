import { expect, type Locator, type Page } from '@playwright/test';

/** Opens a demo route and waits until the flow rendered and measured its nodes. */
export async function openFlow(page: Page, route: string): Promise<void> {
  await page.goto(route);
  await page.locator('.xy-flow__node').first().waitFor();
  await expect(page.locator('.xy-flow__node.xy-flow__node-initialized, .xy-flow__node:not(.xy-flow__node-hidden)').first()).toBeVisible();
}

export const node = (page: Page, id: string): Locator => page.locator(`.xy-flow__node[data-id="${id}"]`);
export const edge = (page: Page, id: string): Locator => page.locator(`.xy-flow__edge[data-id="${id}"]`);

export async function center(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element has no box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A real pointer drag in small steps, like a user would do it. */
export async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  { steps = 12, modifier }: { steps?: number; modifier?: 'Shift' | 'Control' } = {},
): Promise<void> {
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
  if (modifier) await page.keyboard.up(modifier);
}

/** The `x`, `y` and scale of the viewport, read from its CSS transform. */
export async function viewport(page: Page): Promise<{ x: number; y: number; zoom: number }> {
  return page.locator('.xy-flow__viewport').first().evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return { x: m.e, y: m.f, zoom: m.a };
  });
}

/** The position of a node, read from its CSS transform (flow coordinates). */
export async function nodePosition(page: Page, id: string): Promise<{ x: number; y: number }> {
  return node(page, id).evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return { x: m.e, y: m.f };
  });
}

/** Shared checks of the basic example, used by the zoneless and the zone project. */
export async function dragConnectDelete(page: Page): Promise<void> {
  await openFlow(page, '/basic');

  // drag
  const before = await nodePosition(page, '2');
  const start = await center(node(page, '2').locator('.xy-flow__node-label, :scope').first());
  await drag(page, start, { x: start.x + 60, y: start.y + 40 });
  const after = await nodePosition(page, '2');
  expect(after.x).toBeGreaterThan(before.x + 20);
  expect(after.y).toBeGreaterThan(before.y + 10);

  // connect: node 2 has no link to node 3 yet
  const edges = page.locator('.xy-flow__edge');
  await expect(edges).toHaveCount(4);
  const source = node(page, '2').locator('.xy-flow__handle.source');
  const target = node(page, '3').locator('.xy-flow__handle.target');
  await drag(page, await center(source), await center(target));
  await expect(edges).toHaveCount(5);

  // delete: a selected node goes together with its links
  await node(page, '4').click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.xy-flow__node')).toHaveCount(3);
  await expect(edges).toHaveCount(3);
}
