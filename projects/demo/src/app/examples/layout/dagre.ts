import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  PanelComponent,
  injectNodesInitialized,
  type Edge,
  type Node,
} from '@heshorg/angular-flow';
import { autoLayout, type LayoutDirection } from '@heshorg/angular-flow/layout';

import { ThemeService } from '../../theme.service';

/** `autoLayout(nodes, edges, { engine: 'dagre', direction })`. The engine is loaded the first time it is needed. */
@Component({
  selector: 'app-dagre-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar">
          @for (d of directions; track d.value) {
            <button type="button" (click)="layout(d.value)">{{ d.label }}</button>
          }
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class DagreExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  private readonly initialized = injectNodesInitialized();
  readonly directions: { value: LayoutDirection; label: string }[] = [
    { value: 'TB', label: 'Vertical (TB)' },
    { value: 'LR', label: 'Horizontal (LR)' },
    { value: 'BT', label: 'Bottom to top' },
    { value: 'RL', label: 'Right to left' },
  ];

  readonly nodes = signal<Node[]>(
    ['Start', 'Greeting', 'Menu', 'Orders', 'Pricing', 'Human', 'Check VIP', 'Order API', 'Plans', 'Hand off', 'Thanks'].map((label, i) => ({
      id: String(i),
      position: { x: 0, y: 0 },
      data: { label },
    })),
  );
  readonly edges = signal<Edge[]>(
    [
      [0, 1], [1, 2], [2, 3], [2, 4], [2, 5], [3, 6], [6, 7], [6, 9], [4, 8], [5, 9], [7, 10], [8, 10], [9, 10],
    ].map(([a, b]) => ({ id: `e${a}-${b}`, source: String(a), target: String(b) })),
  );

  constructor() {
    let first = true;
    // the first layout needs the real node sizes, so it waits until everything was measured
    effect(() => {
      if (this.initialized() && first) {
        first = false;
        untracked(() => void this.layout('TB'));
      }
    });
  }

  async layout(direction: LayoutDirection): Promise<void> {
    const nodes = await autoLayout(this.flow.getNodes(), this.flow.getEdges(), { engine: 'dagre', direction });
    this.flow.setNodes(nodes);
    setTimeout(() => void this.flow.fitView({ duration: 300 }), 50);
  }
}
