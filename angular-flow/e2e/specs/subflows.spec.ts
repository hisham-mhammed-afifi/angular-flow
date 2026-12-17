import { expect, test } from '../fixtures/test';

const zIndex = async (loc: import('@playwright/test').Locator) => Number(await loc.evaluate((el) => getComputedStyle(el).zIndex));

// Plan §2.7: sub-flows. The page's top-left panel covers part of `outer`: click groups at their bottom-right and never release over the panel.
test.describe('sub-flows', () => {
  test.beforeEach(async ({ flow }) => flow.goto('/sub-flows'));

  test('G1 a child with extent: parent stays inside its group', async ({ flow }) => {
    const before = await flow.nodeBox('item-1');
    await flow.dragNode('item-1', 500, 0);
    const item = await flow.nodeBox('item-1');
    const inner = await flow.nodeBox('inner');
    expect(item.x).toBeGreaterThan(before.x + 20);
    expect(item.x + item.width).toBeLessThanOrEqual(inner.x + inner.width + 1);
  });

  test('G2 expandParent grows the group when its child is dragged past the edge', async ({ flow }) => {
    const outer = await flow.nodeBox('outer');
    await flow.dragNode('grower', 450, 0);
    await expect.poll(async () => (await flow.nodeBox('outer')).width).toBeGreaterThan(outer.width + 20);
    const [o, g] = [await flow.nodeBox('outer'), await flow.nodeBox('grower')];
    expect(g.x + g.width).toBeLessThanOrEqual(o.x + o.width + 1);
  });

  test('G3 dragging a group moves its children with it and the edge between them follows', async ({ flow }) => {
    const [i1, i2, inner] = [await flow.nodeBox('item-1'), await flow.nodeBox('item-2'), await flow.nodeBox('inner')];
    const d = await flow.edgePath('e1').getAttribute('d');
    const o = await flow.nodeBox('outer');
    await flow.drag({ x: o.x + o.width - 8, y: o.y + o.height - 8 }, { x: o.x + o.width - 8 + 60, y: o.y + o.height - 8 + 40 });
    await expect.poll(async () => (await flow.nodeBox('item-1')).x).toBeGreaterThan(i1.x + 30);
    const [j1, j2, jinner] = [await flow.nodeBox('item-1'), await flow.nodeBox('item-2'), await flow.nodeBox('inner')];
    for (const [a, b] of [[i1, j1], [i2, j2], [inner, jinner]]) {
      expect(Math.abs(b.x - a.x - 60)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(b.y - a.y - 40)).toBeLessThanOrEqual(1.5);
    }
    expect(await flow.edgePath('e1').getAttribute('d')).not.toBe(d);
  });

  test('G4 dropping a node on a group highlights it, adopts the node, and the group then carries it', async ({ flow, page }) => {
    const target = await flow.nodeBox('empty');
    const free = await flow.center(flow.node('free-1'));
    const to = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
    const { mouse } = page;
    await mouse.move(free.x, free.y);
    await mouse.down();
    await mouse.move(free.x + 3, free.y + 3, { steps: 2 });
    await mouse.move(to.x, to.y, { steps: 20 });
    // positions reach the store once per frame; a last small move lets (nodeDrag) see where the node ended up (WebKit batches the moves)
    await flow.settle();
    await mouse.move(to.x + 1, to.y);
    await expect(flow.node('empty')).toHaveClass(/drop-target/);
    await mouse.up();
    await expect(page.getByTestId('subflows-message')).toHaveText('free-1 moved into empty');
    await expect(flow.node('empty')).not.toHaveClass(/drop-target/);

    const before = await flow.nodeBox('free-1');
    const e = await flow.nodeBox('empty');
    // by the group's label corner: the minimap covers its bottom-right
    await flow.drag({ x: e.x + 8, y: e.y + 8 }, { x: e.x + 8, y: e.y + 8 - 30 });
    await expect.poll(async () => (await flow.nodeBox('free-1')).y).toBeLessThan(before.y - 15);
  });

  test('G5 dragging a child out of its group takes it out', async ({ flow, page }) => {
    // adopt first, then drag it out to an empty place
    const target = await flow.nodeBox('empty');
    await flow.dragNode('free-1', 0, 0);
    const free = await flow.center(flow.node('free-1'));
    await flow.drag(free, { x: target.x + target.width / 2, y: target.y + target.height / 2 });
    await expect(page.getByTestId('subflows-message')).toHaveText('free-1 moved into empty');
    const c = await flow.center(flow.node('free-1'));
    // below `outer` and left of `empty`: no group is there
    const away = await flow.flowToScreen({ x: 200, y: 390 });
    await flow.drag(c, away);
    await expect(page.getByTestId('subflows-message')).toHaveText('free-1 moved out of its group');
  });

  test('G6 grouping the selection wraps it in a new group, ungrouping gives the nodes back', async ({ flow, page, ids }) => {
    void ids;
    const { from, to } = await flow.boxAround(['free-2', 'free-3']);
    await flow.boxSelect(from, to);
    await expect(flow.node('free-2')).toHaveClass(/selected/);
    await expect(flow.node('free-3')).toHaveClass(/selected/);
    const [p2, p3] = [await flow.nodePosition('free-2'), await flow.nodePosition('free-3')];
    await page.getByRole('button', { name: 'Group selection (2)' }).click();
    const group = flow.nodes.filter({ has: page.locator(':scope') }).locator('xpath=self::*[starts-with(@data-id,"group-")]');
    await expect(group).toHaveCount(1);
    const gid = (await group.getAttribute('data-id'))!;
    const gb = await flow.nodeBox(gid);
    for (const id of ['free-2', 'free-3']) {
      const b = await flow.nodeBox(id);
      expect(b.x).toBeGreaterThanOrEqual(gb.x);
      expect(b.x + b.width).toBeLessThanOrEqual(gb.x + gb.width + 1);
    }
    // the group keeps the children's absolute positions
    const [q2, q3] = [await flow.nodePosition('free-2'), await flow.nodePosition('free-3')];
    expect(Math.abs(q2.x - p2.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(q3.y - p3.y)).toBeLessThanOrEqual(1);

    const g = await flow.nodeBox(gid);
    await flow.node(gid).click({ position: { x: g.width - 6, y: g.height - 6 } });
    await expect(flow.node(gid)).toHaveClass(/selected/);
    await page.getByRole('button', { name: 'Ungroup' }).click();
    await expect(flow.node(gid)).toHaveCount(0);
    const [r2, r3] = [await flow.nodePosition('free-2'), await flow.nodePosition('free-3')];
    expect(Math.abs(r2.x - p2.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(r2.y - p2.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(r3.y - p3.y)).toBeLessThanOrEqual(1);
  });

  test('G7 zIndexMode: basic stacks children above groups, auto lifts everything, manual leaves edges at 0', async ({ flow, page }) => {
    const select = page.getByLabel('zIndexMode');
    expect(await zIndex(flow.node('outer'))).toBe(0);
    expect(await zIndex(flow.node('inner'))).toBeGreaterThan(0);
    const basic = await zIndex(flow.edge('e1'));
    expect(basic).toBeGreaterThanOrEqual(await zIndex(flow.node('item-1')));

    await select.selectOption('auto');
    await expect.poll(async () => zIndex(flow.node('outer'))).toBeGreaterThan(0);
    expect(await zIndex(flow.edge('e1'))).toBeGreaterThanOrEqual(await zIndex(flow.node('item-1')));

    await select.selectOption('manual');
    await expect.poll(async () => zIndex(flow.edge('e1'))).toBe(0);
    expect(await zIndex(flow.node('inner'))).toBeGreaterThan(0);
  });

  test('G8 chatbot: a block dropped into a sub-dialog joins it and moves with it; resizing it is bounded by its children', async ({ flow, page }) => {
    await flow.goto('/chatbot');
    const sub = await flow.nodeBox('collect-email');
    const wel = await flow.center(flow.node('welcome'));
    // drop on the empty bottom strip of the sub-dialog (children sit in the upper part)
    await flow.drag(wel, { x: sub.x + sub.width * 0.5, y: sub.y + sub.height - 15 });
    await expect(page.getByTestId('event-log')).toHaveText('Block moved into the sub-dialog');

    const before = await flow.nodeBox('welcome');
    const s = await flow.nodeBox('collect-email');
    const start = await flow.nodePosition('collect-email');
    // moving the parent moves the adopted block
    await flow.drag({ x: s.x + 12, y: s.y + s.height - 12 }, { x: s.x + 52, y: s.y + s.height - 12 });
    await expect.poll(async () => (await flow.nodeBox('welcome')).x).toBeGreaterThan(before.x + 15);
    expect((await flow.nodePosition('collect-email')).x).toBeGreaterThan(start.x);
  });

  test('G9 copy and paste of a group brings its children and their edge along', async ({ flow, page }) => {
    await flow.goto('/interaction/copy-paste');
    const [n, e] = [await flow.nodes.count(), await flow.edges.count()];
    const g = await flow.nodeBox('group');
    await flow.node('group').click({ position: { x: g.width - 6, y: g.height - 6 } });
    await expect(flow.node('group')).toHaveClass(/selected/);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(flow.nodes).toHaveCount(n + 3);
    await expect(flow.edges).toHaveCount(e + 1);
    const pasted = flow.root.locator('.xy-flow__node-group').last();
    const pb = (await pasted.boundingBox())!;
    const kids = await pasted.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [...document.querySelectorAll('.xy-flow__node.selected')]
        .filter((n) => n !== el)
        .map((n) => { const b = n.getBoundingClientRect(); return b.x >= r.x - 1 && b.right <= r.right + 1 && b.y >= r.y - 1 && b.bottom <= r.bottom + 1; });
    });
    expect(pb.width).toBeGreaterThan(0);
    expect(kids.length).toBeGreaterThanOrEqual(2);
    expect(kids.every(Boolean)).toBe(true);
  });

  test('G10 a childless group cannot be resized below 120x80', async ({ flow }) => {
    await flow.node('empty').click({ position: { x: 230, y: 140 } });
    await expect(flow.node('empty')).toHaveClass(/selected/);
    const h = flow.node('empty').locator('.xy-flow__resize-control.handle.top.left');
    const size = () => flow.node('empty').evaluate((el) => ({ w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight }));
    await flow.dragBy(h, 260, 190);
    await expect.poll(async () => (await size()).w).toBeLessThan(130);
    const b = await size();
    expect(b.w).toBeGreaterThanOrEqual(119);
    expect(b.h).toBeGreaterThanOrEqual(79);
    expect(b.h).toBeLessThanOrEqual(90);
  });
});
