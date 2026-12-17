import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FlowComponent } from './flow.component';
import { FlowStore } from './flow-store';
import { giveHandles, testNode } from './testing/test-props';
import type { Node } from './types';

@Component({
  imports: [FlowComponent],
  template: `<div style="width: 800px; height: 600px"><ng-flow [(nodes)]="nodes" [defaultViewport]="{ x: 0, y: 0, zoom: 1 }" /></div>`,
})
class Host {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0), testNode('b', 200, 0)]);
}

describe('selecting a node by clicking it', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    giveHandles(fixture.debugElement.children[0].children[0].injector.get(FlowStore));
    fixture.detectChanges();
    const node = fixture.nativeElement.querySelector('.xy-flow__node[data-id="a"]') as HTMLElement;
    return { fixture, node };
  }

  const press = (node: HTMLElement, down: { x: number; y: number }, up: { x: number; y: number }) => {
    node.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: down.x, clientY: down.y }));
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: up.x, clientY: up.y }));
  };

  it('selects the node when the click is at the same pixel', async () => {
    const { fixture, node } = await render();
    press(node, { x: 40, y: 20 }, { x: 40, y: 20 });
    fixture.detectChanges();
    expect(fixture.componentInstance.nodes()[0].selected).toBe(true);
  });

  it('still selects it when pointerdown is fractional and click is rounded (zoomed page, high-DPI screen)', async () => {
    const { fixture, node } = await render();
    // 0.91 and 0.56 px apart: 1.07 px, which a strict 1px threshold read as a drag
    press(node, { x: 531.91, y: 427.56 }, { x: 531, y: 427 });
    fixture.detectChanges();
    expect(fixture.componentInstance.nodes()[0].selected).toBe(true);
  });

  it('does not select on click after a real movement (the drag already selected it)', async () => {
    const { fixture, node } = await render();
    press(node, { x: 40, y: 20 }, { x: 60, y: 20 });
    fixture.detectChanges();
    expect(fixture.componentInstance.nodes()[0].selected).toBeFalsy();
  });
});
