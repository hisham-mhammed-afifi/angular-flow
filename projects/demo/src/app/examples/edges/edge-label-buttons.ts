import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  BackgroundComponent,
  BaseEdgeComponent,
  ControlsComponent,
  EdgeLabelComponent,
  FlowComponent,
  FlowService,
  MarkerType,
  Position,
  getBezierPath,
  type DefaultEdgeOptions,
  type Edge,
  type EdgeTypes,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** An edge with an HTML label (here a delete button) in the middle: `<ng-flow-edge-label>`. */
@Component({
  selector: 'app-button-edge',
  imports: [BaseEdgeComponent, EdgeLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-base-edge [id]="id()" [path]="path()[0]" [markerEnd]="markerEnd()" [style]="style()" />
    <ng-flow-edge-label [x]="path()[1]" [y]="path()[2]">
      <button type="button" class="edge-button nodrag nopan" aria-label="Delete edge" (click)="remove()">×</button>
    </ng-flow-edge-label>
  `,
})
export class ButtonEdge {
  private readonly flow = inject(FlowService);
  readonly id = input('');
  readonly sourceX = input(0);
  readonly sourceY = input(0);
  readonly targetX = input(0);
  readonly targetY = input(0);
  readonly sourcePosition = input<Position>(Position.Bottom);
  readonly targetPosition = input<Position>(Position.Top);
  readonly markerEnd = input<string>();
  readonly style = input<Record<string, string | number>>();
  readonly path = computed(() =>
    getBezierPath({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      sourcePosition: this.sourcePosition(),
      targetX: this.targetX(),
      targetY: this.targetY(),
      targetPosition: this.targetPosition(),
    }),
  );

  remove(): void {
    void this.flow.deleteElements({ edges: [{ id: this.id() }] });
  }
}

@Component({
  selector: 'app-edge-label-buttons-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" [defaultEdgeOptions]="defaults" fitView>
      <ng-flow-background />
      <ng-flow-controls />
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class EdgeLabelButtonsExample {
  protected readonly theme = inject(ThemeService);
  readonly edgeTypes: EdgeTypes = { button: ButtonEdge };
  readonly defaults: DefaultEdgeOptions = { type: 'button', markerEnd: { type: MarkerType.ArrowClosed } };
  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Start' } },
    { id: '2', position: { x: -120, y: 130 }, data: { label: 'Left' } },
    { id: '3', position: { x: 120, y: 130 }, data: { label: 'Right' } },
    { id: '4', type: 'output', position: { x: 0, y: 260 }, data: { label: 'End' } },
  ]);
  readonly edges = signal<Edge[]>(
    ['1-2', '1-3', '2-4', '3-4'].map((pair) => {
      const [source, target] = pair.split('-');
      return { id: `e${pair}`, source, target, type: 'button' };
    }),
  );
}
