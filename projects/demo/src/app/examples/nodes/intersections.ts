import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  PanelComponent,
  type Node,
  type NodeDragEvent,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** While a node is dragged, the nodes it overlaps are highlighted (FlowService.getIntersectingNodes). */
@Component({
  selector: 'app-intersections-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" (nodeDrag)="onDrag($event)" (nodeDragStop)="clear()" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left"><div class="toolbar"><span class="toolbar__stats">Drag a node over another one.</span></div></ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class IntersectionsExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  readonly nodes = signal<Node[]>(
    [
      [0, 0],
      [60, 140],
      [260, 20],
      [300, 160],
    ].map(([x, y], i) => ({ id: `${i}`, position: { x, y }, width: 150, height: 70, data: { label: `Node ${i + 1}` } })),
  );

  onDrag({ node }: NodeDragEvent): void {
    const hit = new Set(this.flow.getIntersectingNodes({ id: node.id }).map((n) => n.id));
    this.nodes.update((nodes) =>
      nodes.map((n) => {
        const on = hit.has(n.id);
        return (n.class === 'overlap') === on ? n : { ...n, class: on ? 'overlap' : undefined };
      }),
    );
  }

  clear(): void {
    this.nodes.update((nodes) => nodes.map((n) => (n.class ? { ...n, class: undefined } : n)));
  }
}
