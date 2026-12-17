import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { BackgroundComponent, ControlsComponent, MiniMapComponent, PanelComponent } from './components/plugins';
import { EdgeToolbarComponent } from './components/edge-toolbar';
import { NodeResizerComponent } from './components/node-resizer';
import { NodeToolbarComponent } from './components/node-toolbar';
import { ViewportPortalComponent } from './components/viewport-portal';
import { FlowComponent } from './flow.component';
import { HandleComponent } from './handle.component';
import { renderFlow } from './testing/dom';
import { testNode } from './testing/test-props';
import type { Edge, Node } from './types';

@Component({
  selector: 'spec-custom-node',
  imports: [HandleComponent, NodeToolbarComponent, NodeResizerComponent],
  template: `
    <ng-flow-handle type="target" position="left" />
    <span class="custom-label">{{ data().label }}</span>
    <ng-flow-handle type="source" position="right" id="out" />
    <ng-flow-node-toolbar><button class="tb-btn">Edit</button></ng-flow-node-toolbar>
    <ng-flow-node-resizer [isVisible]="selected()" />
  `,
})
class CustomNode {
  readonly data = input.required<{ label: string }>();
  readonly selected = input(false);
}

@Component({
  imports: [
    FlowComponent,
    BackgroundComponent,
    ControlsComponent,
    MiniMapComponent,
    PanelComponent,
    ViewportPortalComponent,
    EdgeToolbarComponent,
  ],
  template: `
    <div style="width: 600px; height: 400px">
      <ng-flow [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes">
        <ng-flow-background variant="lines" [gap]="30" />
        <ng-flow-controls />
        <ng-flow-minimap />
        <ng-flow-panel position="top-right"><span class="panel-content">hi</span></ng-flow-panel>
        <ng-flow-viewport-portal><i class="portal-content">note</i></ng-flow-viewport-portal>
        <ng-flow-edge-toolbar edgeId="e1" [x]="10" [y]="10"><b class="edge-tb">x</b></ng-flow-edge-toolbar>
      </ng-flow>
    </div>
  `,
})
class Host {
  readonly nodeTypes = { custom: CustomNode };
  readonly nodes = signal<Node[]>([
    testNode('a', 0, 0, { type: 'custom', data: { label: 'Alpha' } }),
    testNode('b', 250, 0, { data: { label: 'Beta' } }),
    testNode('c', 500, 100, { type: 'output', data: { label: 'Gamma' } }),
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e1', source: 'a', target: 'b', label: 'link' },
    { id: 'e2', source: 'b', target: 'c', markerEnd: { type: 'arrowclosed' as never } },
  ]);
}

describe('<ng-flow> rendered', () => {
  afterEach(() => TestBed.resetTestingModule());

  const render = () => renderFlow(TestBed.createComponent(Host));

  it('renders one node element per node, built-in and custom', async () => {
    const { el, node } = await render();
    expect(el.querySelectorAll('.xy-flow__node')).toHaveLength(3);
    expect(node('a')!.querySelector('.custom-label')!.textContent).toBe('Alpha');
    expect(node('b')!.textContent).toContain('Beta');
    expect(node('b')!.classList.contains('xy-flow__node-default')).toBe(true);
    expect(node('c')!.classList.contains('xy-flow__node-output')).toBe(true);
  });

  it('renders the edges with a path once the nodes are measured', async () => {
    const { el, edge } = await render();
    expect(el.querySelectorAll('.xy-flow__edge')).toHaveLength(2);
    for (const id of ['e1', 'e2']) {
      expect(edge(id)!.querySelector('path.xy-flow__edge-path')!.getAttribute('d')).toMatch(/^M/);
    }
    expect(edge('e1')!.textContent).toContain('link');
    expect(el.querySelector('marker')).not.toBeNull();
  });

  it('renders handles with their type, id and position', async () => {
    const { node } = await render();
    const a = node('a')!;
    const target = a.querySelector('.xy-flow__handle.target')!;
    const source = a.querySelector('.xy-flow__handle.source')!;
    expect(target.getAttribute('data-handlepos')).toBe('left');
    expect(source.getAttribute('data-handleid')).toBe('out');
    expect(source.getAttribute('data-nodeid')).toBe('a');
    expect(source.classList.contains('connectable')).toBe(true);
    // built-in default nodes have a target on top and a source at the bottom
    expect(node('b')!.querySelector('.xy-flow__handle.target')!.getAttribute('data-handlepos')).toBe('top');
    expect(node('b')!.querySelector('.xy-flow__handle.source')!.getAttribute('data-handlepos')).toBe('bottom');
    expect(node('c')!.querySelector('.xy-flow__handle.source')).toBeNull();
  });

  it('marks the selected node and shows its toolbar and resizer only then', async () => {
    const { el, node, service, stabilize } = await render();
    expect(el.querySelector('.xy-flow__node-toolbar')).toBeNull();
    expect(el.querySelector('.xy-flow__resize-control')).toBeNull();

    service.updateNode('a', { selected: true });
    await stabilize();

    expect(node('a')!.classList.contains('selected')).toBe(true);
    const toolbar = el.querySelector('.xy-flow__node-toolbar')!;
    expect(toolbar.querySelector('.tb-btn')!.textContent).toBe('Edit');
    expect(toolbar.getAttribute('data-id')).toBe('a');
    // the toolbar is portaled out of the node, not rendered inside it
    expect(node('a')!.contains(toolbar)).toBe(false);
    expect(node('a')!.querySelectorAll('.xy-flow__resize-control.handle')).toHaveLength(4);
    expect(node('a')!.querySelectorAll('.xy-flow__resize-control.line')).toHaveLength(4);

    service.updateNode('a', { selected: false });
    await stabilize();
    expect(el.querySelector('.xy-flow__node-toolbar')).toBeNull();
  });

  it('renders the edge toolbar while its edge is selected', async () => {
    const { el, service, stabilize } = await render();
    expect(el.querySelector('.xy-flow__edge-toolbar')).toBeNull();
    service.updateEdge('e1', { selected: true });
    await stabilize();
    const toolbar = el.querySelector('.xy-flow__edge-toolbar')!;
    expect(toolbar.querySelector('.edge-tb')).not.toBeNull();
    expect(toolbar.getAttribute('data-id')).toBe('e1');
  });

  it('renders the plugins', async () => {
    const { el } = await render();
    const pattern = el.querySelector('.xy-flow__background pattern')!;
    expect(pattern.querySelector('path.lines')).not.toBeNull();
    expect(pattern.getAttribute('width')).toBe('30');
    expect(el.querySelectorAll('.xy-flow__minimap-node')).toHaveLength(3);
    expect(el.querySelector('.xy-flow__panel.top.right .panel-content')).not.toBeNull();
    expect(el.querySelector('.xy-flow__controls-zoomin')).not.toBeNull();
    expect(el.querySelector('.xy-flow__controls-fitview')).not.toBeNull();
    expect(el.querySelector('.xy-flow__viewport .portal-content')).not.toBeNull();
  });

  it('applies the controls to the viewport', async () => {
    const { el, store, stabilize } = await render();
    const zoom = () => store.transform()[2];
    expect(zoom()).toBe(1);
    const spy = vi.spyOn(store, 'zoomIn');
    el.querySelector<HTMLButtonElement>('.xy-flow__controls-zoomin')!.click();
    await stabilize();
    expect(spy).toHaveBeenCalled();
    el.querySelector<HTMLButtonElement>('.xy-flow__controls-interactive')!.click();
    await stabilize();
    expect(store.interactive()).toBe(false);
    expect(el.querySelector('.xy-flow__controls-interactive')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('writes node changes back to the bound nodes', async () => {
    const { fixture, store, stabilize } = await render();
    store.triggerNodeChanges([{ id: 'b', type: 'position', position: { x: 300, y: 50 } }]);
    await stabilize();
    expect(fixture.componentInstance.nodes().find((n) => n.id === 'b')!.position).toEqual({ x: 300, y: 50 });
    store.triggerNodeChanges([{ id: 'c', type: 'remove' }]);
    await stabilize();
    expect(fixture.componentInstance.nodes().map((n) => n.id)).toEqual(['a', 'b']);
  });

  it('cancels the default action of a delete key that deletes (Backspace is history back in some browsers)', async () => {
    const { fixture, service, stabilize } = await render();
    service.updateNode('b', { selected: true });
    await stabilize();
    const key = (k: string) => {
      const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
      document.dispatchEvent(event);
      return event;
    };
    expect(key('Backspace').defaultPrevented).toBe(true);
    await stabilize();
    expect(fixture.componentInstance.nodes().map((n) => n.id)).toEqual(['a', 'c']);
    // nothing selected: the key keeps its default behaviour
    expect(key('Backspace').defaultPrevented).toBe(false);
  });
});
