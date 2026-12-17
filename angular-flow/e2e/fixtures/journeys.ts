import { expect } from '@playwright/test';

import type { FlowPage } from './flow-page';

/** Drag, connect and delete on the basic example. Shared by the zoneless and the zone.js project. */
export async function dragConnectDelete(flow: FlowPage): Promise<void> {
  await flow.goto('/basic');

  // drag
  const before = await flow.nodePosition('2');
  await flow.dragNode('2', 60, 40);
  const after = await flow.nodePosition('2');
  expect(after.x).toBeGreaterThan(before.x + 20);
  expect(after.y).toBeGreaterThan(before.y + 10);

  // connect: node 2 has no link to node 3 yet
  await expect(flow.edges).toHaveCount(4);
  await flow.connect('2', '3');
  await expect(flow.edges).toHaveCount(5);

  // delete: a selected node goes together with its links
  await flow.node('4').click();
  await flow.page.keyboard.press('Delete');
  await expect(flow.nodes).toHaveCount(3);
  await expect(flow.edges).toHaveCount(3);
}
