import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  BackgroundComponent,
  BaseEdgeComponent,
  ControlsComponent,
  FlowComponent,
  Position,
  getBezierPath,
  type Edge,
  type EdgeTypes,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** A dot that travels along the edge with SVG `animateMotion`. */
@Component({
  selector: 'app-dot-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-base-edge [id]="id()" [path]="path()" [markerEnd]="markerEnd()" [style]="style()" />
    <svg:circle r="5" fill="#ff0073">
      <svg:animateMotion [attr.path]="path()" dur="2s" repeatCount="indefinite" />
    </svg:circle>
  `,
})
export class DotEdge {
  readonly id = input('');
  readonly sourceX = input(0);
  readonly sourceY = input(0);
  readonly targetX = input(0);
  readonly targetY = input(0);
  readonly sourcePosition = input<Position>(Position.Right);
  readonly targetPosition = input<Position>(Position.Left);
  readonly markerEnd = input<string>();
  readonly style = input<Record<string, string | number>>();
  readonly path = computed(
    () =>
      getBezierPath({
        sourceX: this.sourceX(),
        sourceY: this.sourceY(),
        sourcePosition: this.sourcePosition(),
        targetX: this.targetX(),
        targetY: this.targetY(),
        targetPosition: this.targetPosition(),
      })[0],
  );
}

@Component({
  selector: 'app-animating-edges-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" fitView>
      <ng-flow-background />
      <ng-flow-controls />
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class AnimatingEdgesExample {
  protected readonly theme = inject(ThemeService);
  readonly edgeTypes: EdgeTypes = { dot: DotEdge };
  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Source' } },
    { id: '2', position: { x: 300, y: 0 }, data: { label: 'A dot travels' } },
    { id: '3', type: 'output', position: { x: 300, y: 120 }, data: { label: 'Dashed (animated)' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', type: 'dot', sourceHandle: null },
    { id: 'e1-3', source: '1', target: '3', animated: true },
  ]);
}
