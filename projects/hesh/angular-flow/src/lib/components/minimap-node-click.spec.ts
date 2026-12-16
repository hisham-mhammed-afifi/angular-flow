import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FlowComponent } from '../flow.component';
import { FlowStore } from '../flow-store';
import { giveHandles, testNode } from '../testing/test-props';
import type { Node } from '../types';
import { MiniMapComponent, MiniMapNodeTemplateDirective, type MiniMapNodeClickEvent } from './plugins';

@Component({
  imports: [FlowComponent, MiniMapComponent, MiniMapNodeTemplateDirective],
  template: `
    <div style="width: 800px; height: 600px">
      <ng-flow [(nodes)]="nodes">
        <ng-flow-minimap (nodeClick)="clicked.push($event)">
          <ng-template ngFlowMiniMapNode let-n>
            <svg:circle class="custom" [attr.cx]="n.x" [attr.cy]="n.y" r="5" />
          </ng-template>
        </ng-flow-minimap>
      </ng-flow>
    </div>
  `,
})
class Host {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0), testNode('b', 200, 0)]);
  readonly clicked: MiniMapNodeClickEvent[] = [];
}

describe('MiniMap with a custom node template', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('emits nodeClick when the shape drawn by the template is clicked', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    giveHandles(fixture.debugElement.children[0].children[0].injector.get(FlowStore));
    fixture.detectChanges();
    const shapes = (fixture.nativeElement as HTMLElement).querySelectorAll<SVGCircleElement>('circle.custom');
    expect(shapes.length).toBe(2);
    shapes[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance.clicked.map((e) => e.node.id)).toEqual(['b']);
  });
});
