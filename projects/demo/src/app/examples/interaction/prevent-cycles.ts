import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  PanelComponent,
  getOutgoers,
  type Connection,
  type Edge,
  type IsValidConnection,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** `isValidConnection` that refuses a link which would close a loop. */
@Component({
  selector: 'app-prevent-cycles-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [isValidConnection]="isValidConnection" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar"><span class="toolbar__stats">Try to connect the last node back to the first one.</span></div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class PreventCyclesExample {
  protected readonly theme = inject(ThemeService);
  readonly nodes = signal<Node[]>(
    ['A', 'B', 'C', 'D'].map((label, i) => ({ id: label, position: { x: i * 180, y: (i % 2) * 80 }, data: { label } })),
  );
  readonly edges = signal<Edge[]>([
    { id: 'A-B', source: 'A', target: 'B' },
    { id: 'B-C', source: 'B', target: 'C' },
  ]);

  readonly isValidConnection: IsValidConnection<Edge> = (connection) => {
    const { source, target } = connection as Connection;
    if (source === target) return false;
    const nodes = this.nodes();
    const edges = this.edges();
    const start = nodes.find((n) => n.id === target);
    if (!start) return true;
    // is `source` reachable from `target`? then the new edge would close a loop
    const seen = new Set<string>();
    const reaches = (node: Node): boolean => {
      if (seen.has(node.id)) return false;
      seen.add(node.id);
      return getOutgoers(node, nodes, edges).some((next) => next.id === source || reaches(next));
    };
    return !reaches(start);
  };
}
