import { expect, test } from '@playwright/test';

import { center, drag, edge, node, openFlow } from './helpers';

test.describe('events example: reconnect', () => {
  test.beforeEach(async ({ page }) => openFlow(page, '/events'));

  test('moves the target end of an edge to another handle', async ({ page }) => {
    await expect(edge(page, 'e-a-b')).toHaveCount(1);
    const updater = edge(page, 'e-a-b').locator('.xy-flow__edgeupdater-target');
    await expect(updater).toHaveCount(1);
    await drag(page, await center(updater), await center(node(page, 'c').locator('.xy-flow__handle.target')), { steps: 20 });

    await expect(page.locator('.log')).toContainText('reconnect');
    await expect(edge(page, 'e-a-b')).toHaveCount(0);
    await expect(page.locator('.xy-flow__edge')).toHaveCount(3);
    // the edge now ends at C: a -> c
    await expect(page.locator('.xy-flow__edge[data-id="xy-edge__a-c"]')).toHaveCount(1);
  });
});
