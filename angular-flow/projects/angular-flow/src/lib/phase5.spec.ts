import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { defaultAriaLabelConfig, type AriaLabelConfig } from '@xyflow/system';

import { FlowComponent } from './flow.component';
import { FlowStore } from './flow-store';
import { FlowService } from './flow.service';
import { ControlsComponent, MiniMapComponent } from './components/plugins';
import { createTestFlow, giveHandles, testNode } from './testing/test-props';
import type { Edge, Node } from './types';

const selected = (nodes: Node[]) => nodes.filter((n) => n.selected).map((n) => n.id);

describe('Phase 5: keyboard moves (store)', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = () =>
    createTestFlow([
      testNode('a', 0, 0, { selected: true }),
      testNode('b', 100, 100, { selected: true }),
      testNode('c', 300, 300),
    ]);

  it('moves only the selected nodes, 5px per key press and 4x with a factor', () => {
    const f = setup();
    f.store.moveSelectedNodes({ x: 1, y: 0 }, 1);
    expect(f.nodes().map((n) => n.position)).toEqual([
      { x: 5, y: 0 },
      { x: 105, y: 100 },
      { x: 300, y: 300 },
    ]);
    f.store.moveSelectedNodes({ x: 0, y: -1 }, 4);
    expect(f.nodes()[0].position).toEqual({ x: 5, y: -20 });
  });

  it('uses the snap grid as the step and snaps the result', () => {
    const f = setup();
    f.inputs.snapToGrid.set(true);
    f.inputs.snapGrid.set([20, 10]);
    f.store.moveSelectedNodes({ x: 1, y: 1 }, 1);
    expect(f.nodes()[0].position).toEqual({ x: 20, y: 10 });
    f.store.moveSelectedNodes({ x: 1, y: 0 }, 4);
    expect(f.nodes()[0].position).toEqual({ x: 100, y: 10 });
  });

  it('skips nodes that are not draggable', () => {
    const f = setup();
    f.inputs.nodesDraggable.set(false);
    f.store.moveSelectedNodes({ x: 1, y: 0 }, 1);
    expect(f.nodes()[0].position.x).toBe(0);
    f.nodes.update((n) => n.map((x) => (x.id === 'b' ? { ...x, draggable: true } : x)));
    f.store.moveSelectedNodes({ x: 1, y: 0 }, 1);
    expect(f.nodes().map((n) => n.position.x)).toEqual([0, 105, 300]);
  });

  it('does nothing while the flow is locked', () => {
    const f = setup();
    f.store.interactive.set(false);
    f.store.moveSelectedNodes({ x: 1, y: 0 }, 1);
    expect(f.nodes()[0].position.x).toBe(0);
  });

  it('stays inside nodeExtent', () => {
    const f = setup();
    f.inputs.nodeExtent.set([
      [0, 0],
      [200, 200],
    ]);
    f.store.moveSelectedNodes({ x: -1, y: 0 }, 1);
    expect(f.nodes()[0].position.x).toBe(0);
  });

  it('keeps a child with extent "parent" inside its parent', () => {
    const f = createTestFlow([
      testNode('p', 0, 0, { width: 200, height: 100, measured: { width: 200, height: 100 } }),
      testNode('k', 90, 10, { parentId: 'p', extent: 'parent', selected: true }),
    ]);
    f.store.getNodeLookup();
    f.store.moveSelectedNodes({ x: 1, y: 0 }, 4);
    expect(f.nodes()[1].position.x).toBe(100);
  });

  it('announces the move with the default and with a custom message', () => {
    const f = setup();
    f.store.announceMove('right', { x: 5.7, y: -0.2 });
    expect(f.store.ariaLiveMessage()).toBe('Moved selected node right. New position, x: 5, y: 0');
    f.inputs.ariaLabelConfig.set({
      'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) => `${direction}:${x},${y}`,
    });
    f.store.announceMove('left', { x: 1, y: 2 });
    expect(f.store.ariaLiveMessage()).toBe('left:1,2');
  });
});

describe('Phase 5: aria config and selection (store)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('merges a partial ariaLabelConfig over the defaults', () => {
    const f = createTestFlow();
    expect(f.store.ariaLabelConfig()).toEqual(defaultAriaLabelConfig);
    f.inputs.ariaLabelConfig.set({ 'controls.zoomIn.ariaLabel': 'Plus' });
    const config: AriaLabelConfig = f.store.ariaLabelConfig();
    expect(config['controls.zoomIn.ariaLabel']).toBe('Plus');
    expect(config['controls.zoomOut.ariaLabel']).toBe('Zoom Out');
  });

  it('unselect deselects only that node, and does not select an unselected one', () => {
    const f = createTestFlow([testNode('a', 0, 0, { selected: true }), testNode('b', 0, 100, { selected: true })]);
    f.store.handleNodeSelection('a', { unselect: true });
    expect(selected(f.nodes())).toEqual(['b']);
    f.store.handleNodeSelection('a', { unselect: true });
    expect(selected(f.nodes())).toEqual(['b']);
  });

  it('unselectEdge deselects one edge', () => {
    const f = createTestFlow([testNode('a', 0, 0), testNode('b', 0, 100)], [
      { id: 'e1', source: 'a', target: 'b', selected: true },
      { id: 'e2', source: 'a', target: 'b', selected: true },
    ]);
    f.store.unselectEdge('e1');
    expect(f.edges().map((e) => !!e.selected)).toEqual([false, true]);
  });
});

@Component({
  imports: [FlowComponent, ControlsComponent, MiniMapComponent],
  template: `
    <div style="width: 600px; height: 400px">
      <ng-flow
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodesFocusable]="nodesFocusable()"
        [edgesFocusable]="edgesFocusable()"
        [disableKeyboardA11y]="disableKeyboardA11y()"
        [ariaLabelConfig]="config()"
      >
        <ng-flow-controls />
        <ng-flow-minimap />
      </ng-flow>
    </div>
  `,
})
class A11yHost {
  readonly nodes = signal<Node[]>([
    testNode('a', 0, 0, { ariaLabel: 'Node A', selected: true }),
    testNode('b', 200, 0, { focusable: false, domAttributes: { 'data-x': '1', role: 'bad', onclick: 'x()' } }),
    testNode('c', 400, 0, { ariaRole: 'listitem' }),
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e1', source: 'a', target: 'b' },
    { id: 'e2', source: 'b', target: 'c', focusable: false, ariaRole: 'presentation' },
  ]);
  readonly nodesFocusable = signal(true);
  readonly edgesFocusable = signal(true);
  readonly disableKeyboardA11y = signal(false);
  readonly config = signal<Partial<AriaLabelConfig> | undefined>(undefined);
}

describe('Phase 5: rendered attributes and keys', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function render() {
    const fixture = TestBed.createComponent(A11yHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const flow = fixture.debugElement.children[0].children[0];
    giveHandles(flow.injector.get(FlowStore));
    flow.injector.get(FlowService).setEdges((edges) => [...edges]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const node = (id: string) => el.querySelector<HTMLElement>(`.xy-flow__node[data-id="${id}"]`)!;
    const edge = (id: string) => el.querySelector<HTMLElement>(`.xy-flow__edge[data-id="${id}"]`)!;
    const key = (target: HTMLElement, k: string, init: KeyboardEventInit = {}) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
      fixture.detectChanges();
    };
    return { fixture, el, node, edge, key };
  }

  it('sets tabindex, role, roledescription and describedby on nodes', async () => {
    const { el, node } = await render();
    const a = node('a');
    expect(a.getAttribute('tabindex')).toBe('0');
    expect(a.getAttribute('role')).toBe('group');
    expect(a.getAttribute('aria-roledescription')).toBe('node');
    expect(a.getAttribute('aria-label')).toBe('Node A');
    const desc = el.querySelector(`#${a.getAttribute('aria-describedby')}`);
    expect(desc?.textContent?.trim()).toBe(defaultAriaLabelConfig['node.a11yDescription.default']);
    expect(node('c').getAttribute('role')).toBe('listitem');
  });

  it('honours nodesFocusable and the per-node focusable', async () => {
    const { fixture, node } = await render();
    expect(node('b').hasAttribute('tabindex')).toBe(false);
    expect(node('b').hasAttribute('role')).toBe(false);
    fixture.componentInstance.nodesFocusable.set(false);
    fixture.detectChanges();
    expect(node('a').hasAttribute('tabindex')).toBe(false);
    fixture.componentInstance.nodes.update((n) => n.map((x) => (x.id === 'a' ? { ...x, focusable: true } : x)));
    fixture.detectChanges();
    expect(node('a').getAttribute('tabindex')).toBe('0');
  });

  it('applies domAttributes, skips reserved ones and removes them again', async () => {
    const { fixture, node } = await render();
    const b = node('b');
    expect(b.getAttribute('data-x')).toBe('1');
    expect(b.hasAttribute('onclick')).toBe(false);
    expect(b.getAttribute('role')).toBeNull();
    fixture.componentInstance.nodes.update((n) => n.map((x) => (x.id === 'b' ? { ...x, domAttributes: {} } : x)));
    fixture.detectChanges();
    expect(node('b').hasAttribute('data-x')).toBe(false);
  });

  it('edges: group when focusable, img when not, custom role, describedby', async () => {
    const { fixture, el, edge } = await render();
    const e1 = edge('e1');
    expect(e1.getAttribute('role')).toBe('group');
    expect(e1.getAttribute('tabindex')).toBe('0');
    expect(e1.getAttribute('aria-roledescription')).toBe('edge');
    expect(el.querySelector(`#${e1.getAttribute('aria-describedby')}`)?.textContent?.trim()).toBe(
      defaultAriaLabelConfig['edge.a11yDescription.default'],
    );
    expect(edge('e2').getAttribute('role')).toBe('presentation');
    expect(edge('e2').hasAttribute('tabindex')).toBe(false);
    fixture.componentInstance.edgesFocusable.set(false);
    fixture.detectChanges();
    expect(edge('e1').getAttribute('role')).toBe('img');
  });

  it('Enter and Space select a node, Escape deselects it', async () => {
    const { fixture, node, key } = await render();
    const c = node('c');
    key(c, 'Enter');
    expect(selected(fixture.componentInstance.nodes())).toEqual(['c']);
    key(c, 'Escape');
    expect(selected(fixture.componentInstance.nodes())).toEqual([]);
    key(c, ' ');
    expect(selected(fixture.componentInstance.nodes())).toEqual(['c']);
  });

  it('arrow keys move selected nodes (shift: 4x) and fill the live region', async () => {
    const { fixture, el, node, key } = await render();
    key(node('a'), 'ArrowRight');
    expect(fixture.componentInstance.nodes()[0].position).toEqual({ x: 5, y: 0 });
    key(node('a'), 'ArrowDown', { shiftKey: true });
    expect(fixture.componentInstance.nodes()[0].position).toEqual({ x: 5, y: 20 });
    const live = el.querySelector('[aria-live]');
    expect(live?.textContent?.trim()).toBe('Moved selected node down. New position, x: 5, y: 20');
  });

  it('arrow keys on an unselected node do nothing', async () => {
    const { fixture, node, key } = await render();
    key(node('c'), 'ArrowRight');
    expect(fixture.componentInstance.nodes()[2].position.x).toBe(400);
  });

  it('ignores keys typed into an input inside a node', async () => {
    const { fixture, node, key } = await render();
    const input = document.createElement('input');
    node('a').appendChild(input);
    key(input, 'ArrowRight');
    expect(fixture.componentInstance.nodes()[0].position.x).toBe(0);
  });

  it('disableKeyboardA11y turns off keys, the live region and describedby', async () => {
    const { fixture, el, node, key } = await render();
    fixture.componentInstance.disableKeyboardA11y.set(true);
    fixture.detectChanges();
    key(node('a'), 'ArrowRight');
    expect(fixture.componentInstance.nodes()[0].position.x).toBe(0);
    expect(el.querySelector('[aria-live]')).toBeNull();
    expect(node('a').hasAttribute('aria-describedby')).toBe(false);
  });

  it('Enter and Escape select and deselect an edge', async () => {
    const { fixture, edge, key } = await render();
    key(edge('e1'), 'Enter');
    expect(fixture.componentInstance.edges().filter((e) => e.selected).map((e) => e.id)).toEqual(['e1']);
    key(edge('e1'), 'Escape');
    expect(fixture.componentInstance.edges().some((e) => e.selected)).toBe(false);
  });

  it('labels controls and minimap from ariaLabelConfig', async () => {
    const { fixture, el } = await render();
    const zoomIn = el.querySelector('.xy-flow__controls-zoomin')!;
    expect(zoomIn.getAttribute('aria-label')).toBe('Zoom In');
    expect(el.querySelector('.xy-flow__controls')?.getAttribute('aria-label')).toBe('Control Panel');
    expect(el.querySelector('.xy-flow__minimap-svg title')?.textContent).toBe('Mini Map');
    fixture.componentInstance.config.set({ 'controls.zoomIn.ariaLabel': 'Plus', 'minimap.ariaLabel': 'Karte' });
    fixture.detectChanges();
    expect(el.querySelector('.xy-flow__controls-zoomin')!.getAttribute('aria-label')).toBe('Plus');
    expect(el.querySelector('.xy-flow__minimap-svg title')?.textContent).toBe('Karte');
    expect(el.querySelector('.xy-flow__controls-interactive')?.getAttribute('aria-pressed')).toBe('false');
  });
});
