import { ChangeDetectionStrategy, Component, signal, inject } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  MiniMapComponent,
  type Edge,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

/** The React Flow quickstart, in Angular. */
@Component({
  selector: 'app-basic-page',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" fitView elevateEdgesOnSelect>
      <ng-flow-background variant="lines" />
      <ng-flow-controls />
      <ng-flow-minimap />
    </ng-flow>
  `,
  host: { style: 'display: block; height: 100%' },
})
export class BasicPage {
  protected readonly theme = inject(ThemeService);
  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Input' } },
    { id: '2', position: { x: -100, y: 120 }, data: { label: 'Default A' } },
    { id: '3', position: { x: 120, y: 120 }, data: { label: 'Default B' } },
    { id: '4', type: 'output', position: { x: 0, y: 260 }, data: { label: 'Output' } },
  ]);

  readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3', animated: true },
    { id: 'e2-4', source: '2', target: '4', type: 'step', label: 'step edge' },
    { id: 'e3-4', source: '3', target: '4', type: 'straight' },
  ]);
}
