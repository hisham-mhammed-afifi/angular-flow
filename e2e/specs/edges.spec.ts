import { expect, test } from '../fixtures/test';

// Plan §2.4. E1 (select and delete an edge) is in basic.spec.ts.
test.describe('edges', () => {
  test('E2 a selected edge is raised above the others (elevateEdgesOnSelect)', async ({ flow }) => {
    await flow.goto('/basic');
    const z = (id: string) => flow.edge(id).evaluate((el) => Number(getComputedStyle(el).zIndex) || 0);
    expect(await z('e3-4')).toBe(0);
    await flow.clickEdge('e3-4');
    await expect(flow.edge('e3-4')).toHaveClass(/selected/);
    expect(await z('e3-4')).toBeGreaterThan(await z('e1-2'));
    expect(await z('e3-4')).toBeGreaterThan(0);
  });

  test.describe('reconnecting (events)', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/events'));

    test('E3 dragging the source end to another handle moves the edge: it is now c to b', async ({ flow }) => {
      await flow.drag(await flow.center(flow.edgeUpdater('e-a-b', 'source')), await flow.center(flow.handle('c', 'source')), { steps: 20 });
      await expect(flow.edge('e-a-b')).toHaveCount(0);
      await expect(flow.edge('xy-edge__c-b')).toHaveCount(1);
      await expect(flow.edges).toHaveCount(3);
      await expect(flow.log()).toContainText('reconnect');
    });

    test('E4 dropping an end on the empty canvas puts the edge back with the same id', async ({ flow }) => {
      const to = await flow.flowToScreen({ x: 330, y: 330 });
      await flow.drag(await flow.center(flow.edgeUpdater('e-a-b', 'target')), to, { steps: 20 });
      await expect(flow.log()).toContainText('reconnectEnd');
      await expect(flow.edge('e-a-b')).toHaveCount(1);
      await expect(flow.edges).toHaveCount(3);
    });
  });

  test('E5 chatbot: dropping an end on the canvas deletes the link', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const edges = await flow.edges.count();
    const to = await flow.flowToScreen({ x: 300, y: 470 });
    await flow.drag(await flow.center(flow.edgeUpdater('e-menu-pricing', 'target')), to, { steps: 20 });
    await expect(flow.edge('e-menu-pricing')).toHaveCount(0);
    await expect(flow.edges).toHaveCount(edges - 1);
    await expect(page.getByTestId('event-log')).toHaveText('Link deleted');
  });

  test.describe('components', () => {
    test.beforeEach(async ({ flow }) => flow.goto('/components'));

    test('E6 labels and path types: simplebezier gets its own class and a path', async ({ flow }) => {
      for (const label of ['simplebezier', 'borderRadius 20', 'curvature 0.8']) await expect(flow.root.getByText(label, { exact: true })).toBeVisible();
      await expect(flow.edge('simple')).toHaveClass(/xy-flow__edge-simplebezier/);
      await expect(flow.edge('smooth')).toHaveClass(/xy-flow__edge-smoothstep/);
      for (const id of ['simple', 'smooth', 'curved']) {
        expect((await flow.edgePath(id).getAttribute('d'))!.length).toBeGreaterThan(10);
      }
      // the label of "simple" has the background of its labelBgStyle
      await expect(flow.root.locator('.xy-flow__edge-label', { hasText: 'simplebezier' })).toHaveCSS('background-color', 'rgb(253, 230, 138)');
    });

    test('E7 edgeLabelsAboveNodes moves the labels above the nodes', async ({ flow, page }) => {
      const label = flow.root.locator('.xy-flow__edge-label', { hasText: 'simplebezier' });
      const topElement = async () => {
        // the right end of the label is the part that overlaps the node
        const b = (await label.boundingBox())!;
        const c = { x: b.x + b.width - 6, y: b.y + b.height / 2 };
        return page.evaluate(({ x, y }) => {
          const el = document.elementFromPoint(x, y);
          return { inLabel: !!el?.closest('.xy-flow__edge-label'), inNode: !!el?.closest('.xy-flow__node') };
        }, c);
      };
      // the label of "simple" sits on top of the node "multi-a": with the nodes first, the node covers it
      await expect(flow.root.locator('.xy-flow__edgelabel-renderer .xy-flow__edge-label')).toHaveCount(0);
      expect(await topElement()).toEqual({ inLabel: false, inNode: true });

      await page.getByLabel('edge labels above nodes').check();
      await expect(flow.root.locator('.xy-flow__edgelabel-renderer .xy-flow__edge-label')).toHaveCount(3);
      expect(await topElement()).toEqual({ inLabel: true, inNode: false });

      await page.getByLabel('edge labels above nodes').uncheck();
      await expect(flow.root.locator('.xy-flow__edgelabel-renderer .xy-flow__edge-label')).toHaveCount(0);
    });

    test('E8 the edge toolbar shows for a selected edge and its button works', async ({ flow, page }) => {
      const toolbar = flow.root.locator('div.xy-flow__edge-toolbar');
      await expect(toolbar).toBeHidden();
      await flow.clickEdge('toolbar-edge');
      await expect(flow.edge('toolbar-edge')).toHaveClass(/selected/);
      await expect(toolbar).toBeVisible();
      const button = toolbar.getByRole('button');
      await expect(button).toHaveText('Clicked 0×');
      await button.click();
      await button.click();
      await expect(button).toHaveText('Clicked 2×');
      await expect(flow.edge('toolbar-edge')).toHaveClass(/selected/);

      const pane = (await flow.pane.boundingBox())!;
      await page.mouse.click(pane.x + pane.width - 40, pane.y + 200);
      await expect(flow.edge('toolbar-edge')).not.toHaveClass(/selected/);
      await expect(toolbar).toBeHidden();
    });
  });

  test('E9 the delete button of an edge label removes the edge and keeps the nodes', async ({ flow, page }) => {
    await flow.goto('/edges/edge-label-buttons');
    await expect(flow.edges).toHaveCount(4);
    // the buttons are in the order of the edges: the first one belongs to e1-2
    await page.getByRole('button', { name: 'Delete edge' }).first().click();
    await expect(flow.edge('e1-2')).toHaveCount(0);
    await expect(flow.edges).toHaveCount(3);
    await expect(flow.nodes).toHaveCount(4);
  });

  test('E10 every marker reference points at a marker that exists, in the right colour', async ({ flow, page }) => {
    await flow.goto('/edges/markers');
    const refs = await flow.edges.evaluateAll((edges) =>
      edges.map((e) => {
        const path = e.querySelector('path.xy-flow__edge-path')!;
        return { id: (e as HTMLElement).dataset['id']!, end: path.getAttribute('marker-end'), start: path.getAttribute('marker-start') };
      }),
    );
    expect(refs.map((r) => r.id)).toEqual(['e-b', 'e-c', 'e-d', 'e-e']);
    const exists = (ref: string) =>
      page.evaluate((r) => {
        const id = /^url\(['"]?#(.*?)['"]?\)$/.exec(r)?.[1];
        const marker = id ? document.getElementById(id) : null;
        return marker ? marker.outerHTML : null;
      }, ref);
    for (const r of refs) {
      expect(r.end, `marker-end of ${r.id}`).toMatch(/^url\(/);
      expect(await exists(r.end!), `marker-end of ${r.id} exists`).toContain('<marker');
    }
    expect(refs.filter((r) => r.start).map((r) => r.id)).toEqual(['e-d']);
    expect(await exists(refs[2].start!)).toContain('<marker');
    expect((await exists(refs[1].end!))!.toLowerCase()).toContain('#e11d48');
    expect((await exists(refs[2].end!))!.toLowerCase()).toContain('#2563eb');
  });

  test('E11 floating edges leave the side of the node that faces the other one', async ({ flow }) => {
    await flow.goto('/edges/floating-edges');
    const startX = async () => Number(/^M\s*(-?[\d.]+)/.exec((await flow.edgePath('e1-2').getAttribute('d'))!)![1]);
    const before = await startX();
    const box = await flow.nodeBox('1');
    // node 2 starts to the right of node 1: the edge leaves node 1 at its right side. Move node 2 to its left.
    await flow.dragNode('2', -(box.width + 600), 20);
    await expect.poll(startX).toBeLessThan(before - 80);
  });
});
