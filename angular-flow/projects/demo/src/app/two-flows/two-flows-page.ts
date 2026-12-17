import { ChangeDetectionStrategy, Component, signal, inject } from '@angular/core';
import { BackgroundComponent, FlowComponent, type Edge, type Node } from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

/** Two flows on one page: keyboard shortcuts must only affect the active one. */
@Component({
  selector: 'app-two-flows-page',
  imports: [FlowComponent, BackgroundComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="half" data-testid="flow-a">
      <ng-flow [colorMode]="theme.mode()" [(nodes)]="nodesA" [(edges)]="edgesA" fitView><ng-flow-background /></ng-flow>
    </div>
    <div class="half" data-testid="flow-b">
      <ng-flow [colorMode]="theme.mode()" [(nodes)]="nodesB" [(edges)]="edgesB" fitView><ng-flow-background /></ng-flow>
    </div>
  `,
  styles: `
    :host { display: flex; height: 100%; }
    .half { flex: 1; min-width: 0; border-right: 1px solid #ccc; }
  `,
})
export class TwoFlowsPage {
  protected readonly theme = inject(ThemeService);
  readonly nodesA = signal<Node[]>([
    { id: 'a1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'A1' } },
    { id: 'a2', position: { x: 0, y: 100 }, data: { label: 'A2' } },
  ]);
  readonly edgesA = signal<Edge[]>([{ id: 'ea', source: 'a1', target: 'a2' }]);

  readonly nodesB = signal<Node[]>([
    { id: 'b1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'B1' } },
    { id: 'b2', position: { x: 0, y: 100 }, data: { label: 'B2' } },
  ]);
  readonly edgesB = signal<Edge[]>([{ id: 'eb', source: 'b1', target: 'b2' }]);
}
