import { expect, test } from '../fixtures/test';

test.describe('events example: reconnect', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/events'));

  test('moves the target end of an edge to another handle', async ({ flow }) => {
    await expect(flow.edge('e-a-b')).toHaveCount(1);
    const updater = flow.edgeUpdater('e-a-b', 'target');
    await expect(updater).toHaveCount(1);
    await flow.drag(await flow.center(updater), await flow.center(flow.handle('c', 'target')), { steps: 20 });

    await expect(flow.log()).toContainText('reconnect');
    await expect(flow.edge('e-a-b')).toHaveCount(0);
    await expect(flow.edges).toHaveCount(3);
    // the edge now ends at C: a -> c
    await expect(flow.edge('xy-edge__a-c')).toHaveCount(1);
  });
});
