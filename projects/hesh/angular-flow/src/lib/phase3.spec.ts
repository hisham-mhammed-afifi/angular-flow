import { Component, effect, inject, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FlowProviderDirective } from './flow-provider.directive';
import { FlowComponent } from './flow.component';
import { FlowService } from './flow.service';
import { FlowStore } from './flow-store';
import {
  injectConnection,
  injectEdge,
  injectEdges,
  injectInternalNode,
  injectKeyPress,
  injectNode,
  injectNodes,
  injectNodesData,
  injectNodesInitialized,
  injectViewport,
  onSelectionChange,
  onViewportChange,
} from './hooks';
import { HandleComponent } from './handle.component';
import { createTestFlow, giveHandles, testNode } from './testing/test-props';
import { EdgeTypeTemplateDirective, NodeTypeTemplateDirective } from './type-templates';
import type { Edge, Node } from './types';

describe('Phase 3', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = () =>
    createTestFlow(
      [
        testNode('a', 0, 0, { data: { label: 'A', count: 1 } }),
        testNode('b', 80, 20),
        testNode('c', 500, 500),
        testNode('p', 1000, 1000, { width: 300, height: 300, measured: { width: 300, height: 300 } }),
      ],
      [{ id: 'ab', source: 'a', target: 'b', data: { weight: 1 } }],
    );

  describe('3.1 FlowService', () => {
    it('toObject returns copies of nodes, edges and the viewport', () => {
      const f = setup();
      f.store.transform.set([10, 20, 1.5]);
      const object = f.service.toObject();
      expect(object.viewport).toEqual({ x: 10, y: 20, zoom: 1.5 });
      expect(object.nodes).toHaveLength(4);
      expect(object.nodes[0]).toEqual(f.nodes()[0]);
      expect(object.nodes[0]).not.toBe(f.nodes()[0]);
      expect(object.edges[0]).not.toBe(f.edges()[0]);
    });

    it('updateEdgeData merges or replaces', () => {
      const f = setup();
      f.service.updateEdgeData('ab', { label: 'x' });
      expect(f.service.getEdge('ab')?.data).toEqual({ weight: 1, label: 'x' });
      f.service.updateEdgeData('ab', (edge) => ({ weight: (edge.data?.['weight'] as number) + 1 }));
      expect(f.service.getEdge('ab')?.data).toEqual({ weight: 2, label: 'x' });
      f.service.updateEdgeData('ab', { only: true }, { replace: true });
      expect(f.service.getEdge('ab')?.data).toEqual({ only: true });
    });

    it('updateEdge can replace the edge', () => {
      const f = setup();
      f.service.updateEdge('ab', { source: 'a', target: 'c' } as Edge, { replace: true });
      expect(f.service.getEdge('ab')).toEqual({ id: 'ab', source: 'a', target: 'c' });
    });

    it('getIntersectingNodes finds overlapping nodes and skips the node itself', () => {
      const f = setup();
      f.store.getNodeLookup();
      expect(f.service.getIntersectingNodes({ id: 'a' }).map((n) => n.id)).toEqual(['b']);
      expect(f.service.getIntersectingNodes({ id: 'c' })).toEqual([]);
    });

    it('getIntersectingNodes with a rect, partially and fully', () => {
      const f = setup();
      // covers a (0..100) completely, b (80..180) only partially
      const rect = { x: -10, y: -10, width: 130, height: 100 };
      expect(f.service.getIntersectingNodes(rect).map((n) => n.id).sort()).toEqual(['a', 'b']);
      expect(f.service.getIntersectingNodes(rect, false).map((n) => n.id)).toEqual(['a']);
    });

    it('getIntersectingNodes can be limited to given nodes', () => {
      const f = setup();
      const only = [f.nodes()[1]];
      expect(f.service.getIntersectingNodes({ x: 0, y: 0, width: 10, height: 10 }, true, only)).toEqual([]);
      expect(f.service.getIntersectingNodes({ x: 85, y: 25, width: 10, height: 10 }, true, only)).toEqual(only);
    });

    it('isNodeIntersecting checks a node against an area', () => {
      const f = setup();
      f.store.getNodeLookup();
      expect(f.service.isNodeIntersecting({ id: 'a' }, { x: 90, y: 0, width: 50, height: 50 })).toBe(true);
      expect(f.service.isNodeIntersecting({ id: 'a' }, { x: 90, y: 0, width: 50, height: 50 }, false)).toBe(false);
      expect(f.service.isNodeIntersecting({ id: 'a' }, { x: 300, y: 300, width: 5, height: 5 })).toBe(false);
      expect(f.service.isNodeIntersecting({ id: 'missing' }, { x: 0, y: 0, width: 5, height: 5 })).toBe(false);
    });

    it('getNodesBounds accepts nodes and ids', () => {
      const f = setup();
      expect(f.service.getNodesBounds(['a', 'b'])).toEqual({ x: 0, y: 0, width: 180, height: 60 });
      expect(f.service.getNodesBounds([f.nodes()[0]])).toEqual({ x: 0, y: 0, width: 100, height: 40 });
    });

    it('changeParent keeps the absolute position', () => {
      const f = setup();
      f.service.changeParent('c', 'p');
      expect(f.service.getNode('c')).toMatchObject({ parentId: 'p', position: { x: -500, y: -500 } });
      f.service.changeParent('c', null);
      const c = f.service.getNode('c')!;
      expect(c.parentId).toBeUndefined();
      expect(c.position).toEqual({ x: 500, y: 500 });
    });

    it('passes duration, ease and interpolate to the pan/zoom instance', () => {
      const f = setup();
      const panZoom = {
        scaleBy: vi.fn().mockResolvedValue(true),
        scaleTo: vi.fn().mockResolvedValue(true),
        setViewport: vi.fn().mockResolvedValue(true),
      };
      f.store.panZoom = panZoom as never;
      f.store.width.set(800);
      f.store.height.set(600);
      const ease = (t: number) => t;
      const options = { duration: 200, ease, interpolate: 'linear' as const };

      f.service.zoomIn(options);
      f.service.zoomOut(options);
      f.service.zoomTo(1.5, options);
      f.service.setViewport({ x: 1, y: 2, zoom: 1 }, options);
      f.service.setCenter(100, 100, { ...options, zoom: 2 });
      f.service.fitBounds({ x: 0, y: 0, width: 400, height: 300 }, { ...options, padding: 0 });

      expect(panZoom.scaleBy).toHaveBeenNthCalledWith(1, 1.2, options);
      expect(panZoom.scaleBy).toHaveBeenNthCalledWith(2, 1 / 1.2, options);
      expect(panZoom.scaleTo).toHaveBeenCalledWith(1.5, options);
      expect(panZoom.setViewport).toHaveBeenNthCalledWith(1, { x: 1, y: 2, zoom: 1 }, options);
      expect(panZoom.setViewport).toHaveBeenNthCalledWith(2, { x: 200, y: 100, zoom: 2 }, options);
      expect(panZoom.setViewport).toHaveBeenNthCalledWith(3, { x: 0, y: 0, zoom: 2 }, options);
    });
  });

  describe('change middleware', () => {
    it('can drop and rewrite node changes before they are emitted and applied', () => {
      const f = setup();
      const middleware = signal<((c: never[]) => never[]) | undefined>(undefined);
      (f.store.props as unknown as Record<string, unknown>)['nodeChangesMiddleware'] = middleware;
      middleware.set(((changes: { type: string; id: string }[]) =>
        changes.filter((c) => !(c.type === 'remove' && c.id === 'a'))) as never);

      f.store.triggerNodeChanges([{ type: 'remove', id: 'a' }, { type: 'remove', id: 'b' }]);
      expect(f.emitted.nodeChanges).toHaveBeenCalledWith([{ type: 'remove', id: 'b' }]);
      expect(f.nodes().map((n) => n.id)).toEqual(['a', 'c', 'p']);

      f.emitted.nodeChanges.mockClear();
      f.store.triggerNodeChanges([{ type: 'remove', id: 'a' }]);
      expect(f.emitted.nodeChanges).not.toHaveBeenCalled();
      expect(f.nodes().map((n) => n.id)).toEqual(['a', 'c', 'p']);
    });

    it('also runs for edge changes', () => {
      const f = setup();
      (f.store.props as unknown as Record<string, unknown>)['edgeChangesMiddleware'] = signal(() => []);
      f.store.triggerEdgeChanges([{ type: 'remove', id: 'ab' }]);
      expect(f.edges()).toHaveLength(1);
      expect(f.emitted.edgeChanges).not.toHaveBeenCalled();
    });
  });

  describe('3.2 signal helpers', () => {
    const run = <T>(f: () => T): T => TestBed.runInInjectionContext(f);

    it('injectNodes / injectEdges follow the flow', () => {
      const f = setup();
      const nodes = run(injectNodes);
      const edges = run(injectEdges);
      expect(nodes()).toHaveLength(4);
      f.service.addNodes(testNode('z', 0, 0));
      expect(nodes()).toHaveLength(5);
      f.service.setEdges([]);
      expect(edges()).toEqual([]);
    });

    it('injectNode / injectEdge accept a plain id or a signal', () => {
      const f = setup();
      const id = signal('a');
      const node = run(() => injectNode(id));
      const plain = run(() => injectNode('b'));
      const edge = run(() => injectEdge('ab'));
      expect(node()?.id).toBe('a');
      expect(plain()?.id).toBe('b');
      expect(edge()?.id).toBe('ab');
      id.set('c');
      expect(node()?.id).toBe('c');
      id.set('nope');
      expect(node()).toBeUndefined();
      f.service.deleteElements({ edges: [{ id: 'ab' }] });
    });

    it('injectNode only notifies when its own node changes', () => {
      const f = setup();
      const node = run(() => injectNode('c'));
      const first = node();
      f.service.updateNode('a', { position: { x: 5, y: 5 } });
      expect(node()).toBe(first);
      f.service.updateNode('c', { position: { x: 5, y: 5 } });
      expect(node()).not.toBe(first);
    });

    it('injectInternalNode returns the internal node with its absolute position', () => {
      const f = setup();
      giveHandles(f.store);
      const internal = run(() => injectInternalNode('b'));
      expect(internal()?.internals.positionAbsolute).toEqual({ x: 80, y: 20 });
      f.service.updateNode('b', { position: { x: 90, y: 20 } });
      expect(internal()?.internals.positionAbsolute).toEqual({ x: 90, y: 20 });
    });

    it('injectNodesData returns only id, type and data, and ignores moves', () => {
      const f = setup();
      const one = run(() => injectNodesData('a'));
      const many = run(() => injectNodesData(['a', 'b', 'missing']));
      expect(one()).toEqual({ id: 'a', type: undefined, data: { label: 'A', count: 1 } });
      expect(many()).toHaveLength(2);
      const firstOne = one();
      const firstMany = many();
      f.service.updateNode('a', { position: { x: 1, y: 1 } });
      expect(one()).toBe(firstOne);
      expect(many()).toBe(firstMany);
      f.service.updateNodeData('a', { count: 2 });
      expect(one()?.data).toEqual({ label: 'A', count: 2 });
      expect(many()).not.toBe(firstMany);
    });

    it('injectNodesData follows a signal of ids', () => {
      setup();
      const ids = signal<string | string[]>('a');
      const data = run(() => injectNodesData(ids as Signal<string>));
      expect(data()?.id).toBe('a');
      ids.set('b');
      expect(data()?.id).toBe('b');
      ids.set('missing');
      expect(data()).toBeNull();
    });

    it('injectViewport, injectNodesInitialized, injectConnection read the store', () => {
      const f = setup();
      const viewport = run(injectViewport);
      const initialized = run(injectNodesInitialized);
      const connection = run(() => injectConnection());
      const inProgress = run(() => injectConnection((c) => c.inProgress));
      f.store.transform.set([5, 6, 2]);
      expect(viewport()).toEqual({ x: 5, y: 6, zoom: 2 });
      expect(initialized()).toBe(true);
      expect(connection().inProgress).toBe(false);
      expect(inProgress()).toBe(false);
    });

    describe('injectKeyPress', () => {
      const key = (type: 'keydown' | 'keyup', init: KeyboardEventInit, target: EventTarget = document) =>
        target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, ...init }));

      it('tracks a key', () => {
        setup();
        const shift = run(() => injectKeyPress('Shift'));
        expect(shift()).toBe(false);
        key('keydown', { key: 'Shift', code: 'ShiftLeft' });
        expect(shift()).toBe(true);
        key('keyup', { key: 'Shift', code: 'ShiftLeft' });
        expect(shift()).toBe(false);
      });

      it('accepts several keys, matching any of them', () => {
        setup();
        const pressed = run(() => injectKeyPress(['a', 'Space']));
        key('keydown', { key: ' ', code: 'Space' });
        expect(pressed()).toBe(true);
        key('keyup', { key: ' ', code: 'Space' });
        expect(pressed()).toBe(false);
      });

      it('supports combinations', () => {
        setup();
        const save = run(() => injectKeyPress('Meta+s'));
        key('keydown', { key: 'Meta', code: 'MetaLeft', metaKey: true });
        expect(save()).toBe(false);
        key('keydown', { key: 's', code: 'KeyS', metaKey: true });
        expect(save()).toBe(true);
        key('keyup', { key: 'Meta', code: 'MetaLeft' });
        expect(save()).toBe(false);
      });

      it('resets on blur', () => {
        setup();
        const shift = run(() => injectKeyPress('Shift'));
        key('keydown', { key: 'Shift', code: 'ShiftLeft' });
        window.dispatchEvent(new Event('blur'));
        expect(shift()).toBe(false);
      });

      it('ignores typing in inputs unless a modifier is held', () => {
        setup();
        const a = run(() => injectKeyPress('a'));
        const input = document.createElement('input');
        document.body.appendChild(input);
        key('keydown', { key: 'a', code: 'KeyA' }, input);
        expect(a()).toBe(false);
        key('keydown', { key: 'a', code: 'KeyA', ctrlKey: true }, input);
        expect(a()).toBe(true);
        input.remove();
      });

      it('follows a signal of keys and stops listening when destroyed', () => {
        setup();
        const keys = signal<string | null>('x');
        const pressed = run(() => injectKeyPress(keys));
        key('keydown', { key: 'y', code: 'KeyY' });
        expect(pressed()).toBe(false);
        keys.set('y');
        TestBed.tick();
        expect(pressed()).toBe(true);
        TestBed.resetTestingModule();
        key('keyup', { key: 'y', code: 'KeyY' });
        expect(pressed()).toBe(true);
      });
    });

    it('onSelectionChange fires once per change of the selected set', () => {
      const f = setup();
      const handler = vi.fn();
      run(() => onSelectionChange(handler));
      TestBed.tick();
      expect(handler).not.toHaveBeenCalled();

      f.store.selectNodes(['a']);
      TestBed.tick();
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler.mock.calls[0][0].nodes.map((n: Node) => n.id)).toEqual(['a']);

      f.service.updateNode('a', { position: { x: 3, y: 3 } });
      TestBed.tick();
      expect(handler).toHaveBeenCalledTimes(1);

      f.store.unselectNodesAndEdges();
      TestBed.tick();
      expect(handler).toHaveBeenCalledTimes(2);
      expect(handler.mock.calls[1][0]).toEqual({ nodes: [], edges: [] });
    });

    it('onViewportChange registers handlers and removes them on destroy', () => {
      const f = setup();
      const handlers = { onChange: vi.fn() };
      run(() => onViewportChange(handlers));
      expect(f.store.viewportHandlers.has(handlers)).toBe(true);
      TestBed.resetTestingModule();
      expect(f.store.viewportHandlers.has(handlers)).toBe(false);
    });
  });

  describe('flow store attach / detach', () => {
    it('keeps nodes added before a flow attaches and hands them to the flow', () => {
      TestBed.configureTestingModule({ providers: [FlowStore, FlowService] });
      const store = TestBed.inject(FlowStore);
      const service = TestBed.inject(FlowService);
      const nodes = injectNodesIn(() => injectNodes());
      service.addNodes(testNode('x', 0, 0));
      expect(nodes()).toHaveLength(1);

      const attached = createAttachable();
      store.attach(attached.props);
      expect(attached.nodes().map((n) => n.id)).toEqual(['x']);
      expect(nodes().map((n) => n.id)).toEqual(['x']);
      attached.nodes.set([testNode('y', 0, 0)]);
      expect(nodes().map((n) => n.id)).toEqual(['y']);

      store.detach();
      expect(store.isAttached).toBe(false);
      expect(nodes().map((n) => n.id)).toEqual(['y']);
    });
  });
});

function injectNodesIn<T>(fn: () => T): T {
  return TestBed.runInInjectionContext(fn);
}

function createAttachable() {
  const f = createTestFlowProps();
  return f;
}

function createTestFlowProps() {
  const nodes = signal<Node[]>([]);
  const edges = signal<Edge[]>([]);
  const props = { nodes, edges } as never;
  return { props: props as import('./types').FlowProps, nodes, edges };
}

// ---------------------------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------------------------

@Component({
  selector: 'sidebar-probe',
  template: `{{ count() }}`,
})
class SidebarProbe {
  readonly service = inject(FlowService);
  readonly count = injectNodes() as unknown as Signal<unknown[]> & (() => number);
}

@Component({
  imports: [FlowProviderDirective, FlowComponent, SidebarProbe],
  template: `
    <div ngFlowProvider>
      <sidebar-probe />
      <ng-flow [(nodes)]="nodes" />
    </div>
  `,
})
class ProviderHost {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0)]);
}

@Component({
  imports: [FlowComponent],
  template: `<ng-flow [defaultNodes]="defaultNodes" [defaultEdges]="defaultEdges" />`,
})
class UncontrolledHost {
  readonly defaultNodes = [testNode('a', 0, 0), testNode('b', 200, 0)];
  readonly defaultEdges: Edge[] = [{ id: 'ab', source: 'a', target: 'b' }];
}

@Component({
  imports: [FlowComponent, NodeTypeTemplateDirective, EdgeTypeTemplateDirective, HandleComponent],
  template: `
    <ng-flow [nodes]="nodes" [edges]="edges">
      <ng-template ngFlowNodeType="note" let-node>
        <span class="note">{{ node.data.text }}|{{ node.id }}</span>
        <ng-flow-handle type="source" position="right" />
      </ng-template>
      <ng-template ngFlowEdgeType="mine" let-edge>
        <svg><path class="mine-edge" [attr.data-id]="edge.id" d="M0 0" /></svg>
      </ng-template>
    </ng-flow>
  `,
})
class TemplateHost {
  readonly nodes: Node[] = [
    { ...testNode('n1', 0, 0), type: 'note', data: { text: 'hello' } },
    { ...testNode('n2', 200, 0), type: 'note', data: { text: 'world' } },
  ];
  readonly edges: Edge[] = [{ id: 'e1', source: 'n1', target: 'n2', type: 'mine' }];
}

describe('Phase 3 components', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('ngFlowProvider shares one FlowService between a sibling and the flow', async () => {
    const fixture = TestBed.createComponent(ProviderHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const probe = fixture.debugElement.children[0].children[0].componentInstance as SidebarProbe;
    const flow = fixture.debugElement.children[0].children[1].componentInstance as FlowComponent;
    expect(probe.service).toBe(flow.api);
    expect(probe.service.getNodes().map((n) => n.id)).toEqual(['a']);

    probe.service.addNodes(testNode('b', 100, 0));
    fixture.detectChanges();
    expect(fixture.componentInstance.nodes().map((n) => n.id)).toEqual(['a', 'b']);
    expect(fixture.nativeElement.querySelectorAll('.xy-flow__node')).toHaveLength(2);
  });

  it('an <ng-flow> without a provider gets its own service', async () => {
    const fixture = TestBed.createComponent(UncontrolledHost);
    fixture.detectChanges();
    const flow = fixture.debugElement.children[0].componentInstance as FlowComponent;
    expect(flow.api).toBeInstanceOf(FlowService);
  });

  it('defaultNodes / defaultEdges render and stay editable through the service', async () => {
    const fixture = TestBed.createComponent(UncontrolledHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const flow = fixture.debugElement.children[0].componentInstance as FlowComponent;
    expect(flow.api.getNodes().map((n) => n.id)).toEqual(['a', 'b']);
    expect(flow.api.getEdges()).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('.xy-flow__node')).toHaveLength(2);

    flow.api.addNodes(testNode('c', 400, 0));
    flow.api.updateNodeData('a', { hi: 1 });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.xy-flow__node')).toHaveLength(3);
    expect(flow.api.getNode('a')?.data).toEqual({ hi: 1 });
  });

  it('renders template node and edge types with the node context', async () => {
    const fixture = TestBed.createComponent(TemplateHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    // nothing is measured in the test DOM: give the nodes handle bounds so the edge can be positioned
    const flowDebug = fixture.debugElement.children[0];
    giveHandles(flowDebug.injector.get(FlowStore));
    flowDebug.injector.get(FlowService).setEdges((edges) => [...edges]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const notes = [...el.querySelectorAll('.note')].map((n) => n.textContent);
    expect(notes).toEqual(['hello|n1', 'world|n2']);
    // handles inside templates register with the node
    expect(el.querySelectorAll('.xy-flow__node .xy-flow__handle')).toHaveLength(2);
    expect(el.querySelector('.mine-edge')?.getAttribute('data-id')).toBe('e1');
  });
});
