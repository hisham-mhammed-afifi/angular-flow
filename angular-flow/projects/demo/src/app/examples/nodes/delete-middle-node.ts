import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  PanelComponent,
  type DeleteEvent,
  type Edge,
  type Node,
} from '@heshorg/angular-flow';

import { bridgeDeletedNodes } from '../../shared/reconnect-around';
import { ThemeService } from '../../theme.service';

/** Delete a node in the middle of a chain and its neighbours are joined, so the chain stays connected. */
@Component({
  selector: 'app-delete-middle-node-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" (delete)="onDelete($event)" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar">
          <span class="toolbar__stats" data-testid="status">Select a node and press Backspace. {{ message() }}</span>
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class DeleteMiddleNodeExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  readonly message = signal('');

  readonly nodes = signal<Node[]>(
    ['Start', 'Welcome', 'Ask name', 'Ask email', 'Thanks'].map((label, i) => ({
      id: `n${i}`,
      position: { x: i * 190, y: i % 2 ? 60 : 0 },
      data: { label },
    })),
  );
  readonly edges = signal<Edge[]>(
    [0, 1, 2, 3].map((i) => ({ id: `e${i}`, source: `n${i}`, target: `n${i + 1}` })),
  );

  onDelete({ nodes, edges }: DeleteEvent): void {
    const bridges = bridgeDeletedNodes(nodes, edges, this.flow.getEdges());
    if (bridges.length) this.flow.addEdges(bridges);
    this.message.set(bridges.length ? `Joined ${bridges.map((b) => `${b.source} → ${b.target}`).join(', ')}.` : '');
  }
}
