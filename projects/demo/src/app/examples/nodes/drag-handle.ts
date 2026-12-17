import { ChangeDetectionStrategy, Component, input, signal, inject } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  HandleComponent,
  type Edge,
  type Node,
  type NodeTypes,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** Only the grip with the `drag-handle` class starts a drag; the body can hold inputs and text selections. */
@Component({
  selector: 'app-grip-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div class="grip-node__grip drag-handle">⠿ drag here</div>
    <div class="grip-node__body nodrag">
      <input class="nodrag" [value]="data()['label']" aria-label="Label" />
    </div>
    <ng-flow-handle type="source" position="right" />
  `,
  styles: `
    :host { display: block; width: 180px; background: #fff; border: 1px solid #94a3b8; border-radius: 8px; font-size: 12px; overflow: hidden; }
    .grip-node__grip { padding: 4px 8px; background: #e0e7ff; color: #3730a3; cursor: grab; }
    .grip-node__body { padding: 8px; }
    input { width: 100%; font: inherit; }
  `,
})
export class GripNode {
  readonly data = input<Record<string, unknown>>({});
}

@Component({
  selector: 'app-drag-handle-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" fitView>
      <ng-flow-background />
      <ng-flow-controls />
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class DragHandleExample {
  protected readonly theme = inject(ThemeService);
  readonly nodeTypes: NodeTypes = { grip: GripNode };
  readonly nodes = signal<Node[]>([
    { id: '1', type: 'grip', position: { x: 0, y: 0 }, dragHandle: '.drag-handle', data: { label: 'Only the grip drags' } },
    { id: '2', type: 'grip', position: { x: 280, y: 60 }, dragHandle: '.drag-handle', data: { label: 'Same here' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);
}
