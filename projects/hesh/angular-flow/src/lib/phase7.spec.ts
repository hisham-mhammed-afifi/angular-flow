import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { FlowComponent } from './flow.component';
import { FlowStore } from './flow-store';
import { FlowService } from './flow.service';
import { EdgeWrapperComponent } from './edge-wrapper.component';
import { NodeWrapperComponent } from './node-wrapper.component';
import { MiniMapComponent } from './components/plugins';
import { createTestFlow, giveHandles, testNode } from './testing/test-props';
import type { Edge, InternalNode, Node } from './types';

/** Moves one node the way a drag does: through the store, with the position XYDrag computed. */
function moveNode(store: FlowStore, id: string, x: number, y: number, dragging = false): void {
  const node = store.getNodeLookup().get(id)!;
  store.updateNodePositions(
    new Map([[id, { ...node, position: { x, y }, internals: { ...node.internals, positionAbsolute: { x, y } } }]]),
    dragging,
  );
}

describe('Phase 7: fine-grained updates (store)', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = () =>
    createTestFlow(
      [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 0, 200), testNode('d', 200, 200)],
      [
        { id: 'ab', source: 'a', target: 'b' },
        { id: 'cd', source: 'c', target: 'd' },
      ],
    );

  it('keeps the internal node objects of nodes that did not change', () => {
    const f = setup();
    const before = new Map(f.store.getNodeLookup());
    moveNode(f.store, 'a', 30, 10);
    const after = f.store.getNodeLookup();
    expect(after.get('a')).not.toBe(before.get('a'));
    for (const id of ['b', 'c', 'd']) expect(after.get(id)).toBe(before.get(id));
  });

  it('keeps the rendered edge objects of edges that are not connected to a moved node', () => {
    const f = setup();
    giveHandles(f.store);
    const before = f.store.renderedEdges();
    expect(before.length).toBe(2);
    const computedBefore = f.store.edgePositionComputations;

    moveNode(f.store, 'a', 30, 10);
    giveHandles(f.store);
    const after = f.store.renderedEdges();

    const byId = (list: typeof before, id: string) => list.find((r) => r.edge.id === id)!;
    expect(byId(after, 'cd')).toBe(byId(before, 'cd'));
    expect(byId(after, 'ab')).not.toBe(byId(before, 'ab'));
    expect(byId(after, 'ab').sourceX).not.toBe(byId(before, 'ab').sourceX);
    // only the connected edge was computed again
    expect(f.store.edgePositionComputations - computedBefore).toBe(1);
  });

  it('computes every edge again when the connection mode changes', () => {
    const f = setup();
    giveHandles(f.store);
    f.store.renderedEdges();
    const count = f.store.edgePositionComputations;
    f.inputs.elevateEdgesOnSelect.set(true);
    f.store.renderedEdges();
    expect(f.store.edgePositionComputations - count).toBe(2);
  });
});

describe('Phase 7: drag batching', () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      frames[id - 1] = () => undefined;
    });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  const flush = () => {
    const pending = frames;
    frames = [];
    pending.forEach((cb) => cb(0));
  };

  /** A drag item like XYDrag's: one object that is updated in place on every pointer move. */
  const dragItem = (f: ReturnType<typeof createTestFlow>, id: string) => {
    const node = f.store.getNodeLookup().get(id)!;
    return { ...node, position: { ...node.position }, internals: { ...node.internals, positionAbsolute: { ...node.position } } };
  };

  it('applies the positions of many pointer moves once per frame, with the last position', () => {
    const f = createTestFlow([testNode('a', 0, 0), testNode('b', 300, 0)]);
    const item = dragItem(f, 'a');
    const items = new Map([['a', item]]);
    for (const x of [10, 20, 30]) {
      item.position = { x, y: 0 };
      item.internals.positionAbsolute = { x, y: 0 };
      f.store.queueNodePositions(items as never, true);
    }
    expect(f.emitted.nodeChanges).not.toHaveBeenCalled();
    expect(f.nodes()[0].position.x).toBe(0);
    expect(frames.length).toBe(1);

    flush();
    expect(f.emitted.nodeChanges).toHaveBeenCalledTimes(1);
    expect(f.nodes()[0].position.x).toBe(30);
    expect(f.nodes()[0].dragging).toBe(true);
  });

  it('applies the end of a drag right away and drops the pending frame', () => {
    const f = createTestFlow([testNode('a', 0, 0)]);
    const item = dragItem(f, 'a');
    const items = new Map([['a', item]]);
    item.position = { x: 40, y: 0 };
    item.internals.positionAbsolute = { x: 40, y: 0 };
    f.store.queueNodePositions(items as never, true);
    item.position = { x: 50, y: 0 };
    item.internals.positionAbsolute = { x: 50, y: 0 };
    f.store.queueNodePositions(items as never, false);

    expect(f.nodes()[0].position.x).toBe(50);
    expect(f.nodes()[0].dragging).toBe(false);
    expect(f.emitted.nodeChanges).toHaveBeenCalledTimes(1);
    flush();
    expect(f.emitted.nodeChanges).toHaveBeenCalledTimes(1);
  });

  it('still grows a parent for a batched move of a child with expandParent', () => {
    const f = createTestFlow([
      testNode('p', 100, 100, { width: 300, height: 200, measured: { width: 300, height: 200 } }),
      testNode('c', 50, 50, { parentId: 'p', expandParent: true }),
    ]);
    const item = dragItem(f, 'c');
    item.position = { x: 280, y: 190 };
    item.internals.positionAbsolute = { x: 380, y: 290 };
    f.store.queueNodePositions(new Map([['c', item]]) as never, true);
    flush();
    expect(f.service.getNode('p')!.width).toBe(380);
  });

  it('does not apply a frame after the store was destroyed', () => {
    const f = createTestFlow([testNode('a', 0, 0)]);
    const item = dragItem(f, 'a');
    item.position = { x: 9, y: 0 };
    f.store.queueNodePositions(new Map([['a', item]]) as never, true);
    f.store.destroy();
    flush();
    expect(f.emitted.nodeChanges).not.toHaveBeenCalled();
  });
});

describe('Phase 7: onlyRenderVisibleElements (store)', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = () => {
    const f = createTestFlow(
      [
        testNode('in', 100, 100),
        testNode('far', 5000, 5000),
        testNode('far2', 5200, 5000),
        testNode('dragged', 6000, 6000, { dragging: true }),
        testNode('focused', 7000, 7000),
      ],
      [
        { id: 'in-far', source: 'in', target: 'far' },
        { id: 'far-far2', source: 'far', target: 'far2' },
      ],
    );
    f.store.width.set(800);
    f.store.height.set(600);
    giveHandles(f.store);
    return f;
  };
  const ids = (nodes: InternalNode[]) => nodes.map((n) => n.id);

  it('returns everything while the option is off', () => {
    const f = setup();
    expect(f.store.visibleNodes().length).toBe(5);
    expect(f.store.visibleEdges().length).toBe(2);
  });

  it('keeps the nodes in the viewport, dragged nodes and the focused node', () => {
    const f = setup();
    f.inputs.onlyRenderVisibleElements.set(true);
    expect(ids(f.store.visibleNodes())).toEqual(['in', 'dragged']);
    f.store.focusedNodeId.set('focused');
    expect(ids(f.store.visibleNodes())).toEqual(['in', 'dragged', 'focused']);
  });

  it('keeps nodes that are not measured yet, so they can be measured', () => {
    const f = setup();
    f.inputs.onlyRenderVisibleElements.set(true);
    f.store.getNodeLookup().get('far')!.internals.handleBounds = undefined;
    expect(ids(f.store.visibleNodes())).toContain('far');
  });

  it('follows the viewport', () => {
    const f = setup();
    f.inputs.onlyRenderVisibleElements.set(true);
    f.store.transform.set([-5000, -5000, 1]);
    expect(ids(f.store.visibleNodes())).toEqual(['far', 'far2', 'dragged']);
    // all nodes and edges stay in the store
    expect(f.store.internalNodes().length).toBe(5);
  });

  it('renders edges with a part in the viewport, and drops edges that are completely outside', () => {
    const f = setup();
    f.inputs.onlyRenderVisibleElements.set(true);
    expect(f.store.visibleEdges().map((r) => r.edge.id)).toEqual(['in-far']);
    f.store.transform.set([-5000, -5000, 1]);
    expect(f.store.visibleEdges().map((r) => r.edge.id)).toEqual(['in-far', 'far-far2']);
    f.store.transform.set([-20000, -20000, 1]);
    expect(f.store.visibleEdges()).toEqual([]);
  });

  it('keeps the same array while the visible set does not change', () => {
    const f = setup();
    f.inputs.onlyRenderVisibleElements.set(true);
    const first = f.store.visibleNodes();
    f.store.transform.set([-10, -10, 1]);
    expect(f.store.visibleNodes()).toBe(first);
  });
});

describe('Phase 7: measuring', () => {
  const instances: MockResizeObserver[] = [];
  class MockResizeObserver {
    observed = new Set<Element>();
    observe = vi.fn((el: Element) => this.observed.add(el));
    unobserve = vi.fn((el: Element) => this.observed.delete(el));
    disconnect = vi.fn();
    constructor(public callback: ResizeObserverCallback) {
      instances.push(this);
    }
  }

  beforeEach(() => {
    instances.length = 0;
    vi.stubGlobal('ResizeObserver', MockResizeObserver);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  const entry = (el: HTMLElement) => ({ target: el, borderBoxSize: [{ inlineSize: 100, blockSize: 40 }] }) as unknown as ResizeObserverEntry;

  it('measures again through the observer, not by reading the layout right away', () => {
    const f = createTestFlow([testNode('a', 0, 0), testNode('b', 100, 0)]);
    const spy = vi.spyOn(f.store, 'updateNodeInternals');
    const a = Object.assign(document.createElement('div'), {});
    a.setAttribute('data-id', 'a');
    const b = document.createElement('div');
    b.setAttribute('data-id', 'b');
    f.store.observeNode('a', a);
    f.store.observeNode('b', b);
    const observer = instances[0];
    observer.observe.mockClear();

    f.store.requestNodeUpdate('a');
    expect(observer.unobserve).toHaveBeenCalledWith(a);
    expect(observer.observe).toHaveBeenCalledWith(a);
    expect(spy).not.toHaveBeenCalled();

    // the observer reports both nodes: only the requested one is measured (and forced), b has its size already
    observer.callback([entry(a), entry(b)], observer as unknown as ResizeObserver);
    expect(spy).toHaveBeenCalledTimes(1);
    const updates = spy.mock.calls[0][0];
    expect(updates.get('a')!.force).toBe(true);
    expect(updates.has('b')).toBe(false);
  });

  it('skips reports of nodes that already have this size and their handles', () => {
    const f = createTestFlow([testNode('a', 0, 0)]);
    const spy = vi.spyOn(f.store, 'updateNodeInternals');
    const a = document.createElement('div');
    a.setAttribute('data-id', 'a');
    f.store.observeNode('a', a);
    const observer = instances[0];
    // the test node is measured 100 x 40 and has handle bounds
    observer.callback([entry(a)], observer as unknown as ResizeObserver);
    expect(spy).not.toHaveBeenCalled();
  });
});

@Component({
  imports: [FlowComponent, MiniMapComponent],
  template: `
    <div style="width: 600px; height: 400px">
      <ng-flow [(nodes)]="nodes" [(edges)]="edges" [onlyRenderVisibleElements]="only()" [minZoom]="0.01">
        <ng-flow-minimap />
      </ng-flow>
    </div>
  `,
})
class PerfHost {
  readonly nodes = signal<Node[]>([
    testNode('a', 0, 0),
    testNode('b', 200, 0),
    testNode('c', 400, 0),
    testNode('far', 6000, 6000),
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'bc', source: 'b', target: 'c' },
  ]);
  readonly only = signal(false);
}

describe('Phase 7: rendered flow', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function render() {
    const fixture = TestBed.createComponent(PerfHost);
    const stabilize = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await stabilize();
    const flow = fixture.debugElement.children[0].children[0];
    const store = flow.injector.get(FlowStore);
    giveHandles(store);
    flow.injector.get(FlowService).setEdges((edges) => [...edges]);
    await stabilize();
    return { fixture, store, stabilize, el: fixture.nativeElement as HTMLElement };
  }

  it('does not recompute the inputs of wrappers whose node or edge did not change', async () => {
    const { fixture, store, stabilize } = await render();
    const nodeWrappers = () => fixture.debugElement.queryAll(By.directive(NodeWrapperComponent)).map((d) => d.componentInstance as NodeWrapperComponent);
    const edgeWrappers = () => fixture.debugElement.queryAll(By.directive(EdgeWrapperComponent)).map((d) => d.componentInstance as EdgeWrapperComponent);
    const nodeInputs = () => new Map(nodeWrappers().map((w) => [w.node().id, w.componentInputs()]));
    const edgeInputs = () => new Map(edgeWrappers().map((w) => [w.edge().id, w.componentInputs()]));

    const nodesBefore = nodeInputs();
    const edgesBefore = edgeInputs();
    expect(nodesBefore.size).toBe(4);
    expect(edgesBefore.size).toBe(2);

    moveNode(store, 'a', 40, 20);
    await stabilize();

    const nodesAfter = nodeInputs();
    const edgesAfter = edgeInputs();
    // a computed gives back the same object unless it ran again
    expect(nodesAfter.get('b')).toBe(nodesBefore.get('b'));
    expect(nodesAfter.get('c')).toBe(nodesBefore.get('c'));
    expect(nodesAfter.get('far')).toBe(nodesBefore.get('far'));
    expect(edgesAfter.get('bc')).toBe(edgesBefore.get('bc'));
    expect(edgesAfter.get('ab')).not.toBe(edgesBefore.get('ab'));
    // the DOM of the moved node follows
    const aEl = fixture.nativeElement.querySelector('.xy-flow__node[data-id="a"]') as HTMLElement;
    expect(aEl.style.transform).toBe('translate(40px, 20px)');
  });

  it('renders only the nodes and edges in the viewport, and every node in the minimap', async () => {
    const { fixture, store, stabilize, el } = await render();
    expect(el.querySelectorAll('.xy-flow__node').length).toBe(4);

    fixture.componentInstance.only.set(true);
    store.width.set(600);
    store.height.set(400);
    await stabilize();
    expect(el.querySelectorAll('.xy-flow__node').length).toBe(3);
    expect(el.querySelector('.xy-flow__node[data-id="far"]')).toBeNull();
    expect(el.querySelectorAll('.xy-flow__edge').length).toBe(2);
    expect(el.querySelectorAll('.xy-flow__minimap-node').length).toBe(4);

    store.transform.set([-6000, -6000, 1]);
    await stabilize();
    expect(el.querySelectorAll('.xy-flow__node').length).toBe(1);
    expect(el.querySelector('.xy-flow__node[data-id="far"]')).not.toBeNull();
    expect(el.querySelectorAll('.xy-flow__edge').length).toBe(0);
    expect(el.querySelectorAll('.xy-flow__minimap-node').length).toBe(4);
  });

  it('keeps selection working for nodes that are not rendered', async () => {
    const { fixture, store, stabilize } = await render();
    fixture.componentInstance.only.set(true);
    store.width.set(600);
    store.height.set(400);
    await stabilize();
    store.selectNodes(['far']);
    await stabilize();
    expect(fixture.componentInstance.nodes().find((n) => n.id === 'far')!.selected).toBe(true);
  });
});
