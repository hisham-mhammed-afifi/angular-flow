import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  MarkerType,
  type Edge,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

@Component({
  selector: 'app-markers-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" fitView>
      <ng-flow-background />
      <ng-flow-controls />
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class MarkersExample {
  protected readonly theme = inject(ThemeService);
  readonly nodes = signal<Node[]>([
    { id: 'a', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Source' } },
    { id: 'b', position: { x: 300, y: -90 }, data: { label: 'Arrow' } },
    { id: 'c', position: { x: 300, y: 0 }, data: { label: 'Closed arrow, colored' } },
    { id: 'd', position: { x: 300, y: 90 }, data: { label: 'Both ends' } },
    { id: 'e', position: { x: 300, y: 180 }, data: { label: 'Big and thick' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e-b', source: 'a', target: 'b', markerEnd: { type: MarkerType.Arrow } },
    { id: 'e-c', source: 'a', target: 'c', markerEnd: { type: MarkerType.ArrowClosed, color: '#e11d48' }, style: { stroke: '#e11d48' } },
    {
      id: 'e-d',
      source: 'a',
      target: 'd',
      markerStart: { type: MarkerType.ArrowClosed, color: '#2563eb' },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#2563eb' },
      style: { stroke: '#2563eb' },
    },
    { id: 'e-e', source: 'a', target: 'e', markerEnd: { type: MarkerType.ArrowClosed, width: 30, height: 30, strokeWidth: 2 }, style: { strokeWidth: 3 } },
  ]);
}
