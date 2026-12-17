import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  HandleComponent,
  PanelComponent,
  injectNodesInitialized,
  type Edge,
  type Node,
  type NodeTypes,
} from '@heshorg/angular-flow';
import { autoLayout } from '@heshorg/angular-flow/layout';

import { ThemeService } from '../../theme.service';

/** A node with three outputs, one below the other. */
@Component({
  selector: 'app-branch-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div class="branch__title">{{ data()['label'] }}</div>
    @for (h of ['a', 'b', 'c']; track h) {
      <div class="branch__row">
        Option {{ h }}
        <ng-flow-handle type="source" position="right" [id]="h" />
      </div>
    }
  `,
  styles: `
    :host { display: block; width: 150px; background: #fff; color: #1e293b; border: 1px solid #94a3b8; border-radius: 8px; font-size: 12px; }
    .branch__title { padding: 6px 10px; font-weight: 600; background: #ede9fe; border-radius: 7px 7px 0 0; }
    .branch__row { position: relative; padding: 6px 10px; border-top: 1px solid #e2e8f0; }
  `,
})
export class BranchNode {
  readonly data = input<Record<string, unknown>>({});
}

/** ELK with ports: each edge leaves its own handle and the handle order is kept, so edges do not cross. */
@Component({
  selector: 'app-elk-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar">
          <button type="button" (click)="layout(true)">Layout with ports</button>
          <button type="button" (click)="layout(false)">Layout without ports</button>
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class ElkExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  private readonly initialized = injectNodesInitialized();
  readonly nodeTypes: NodeTypes = { branch: BranchNode };

  readonly nodes = signal<Node[]>([
    { id: 'menu', type: 'branch', position: { x: 0, y: 0 }, data: { label: 'Menu' } },
    { id: 'b', type: 'branch', position: { x: 0, y: 0 }, data: { label: 'Orders' } },
    { id: 'orders', position: { x: 0, y: 0 }, data: { label: 'Track order' } },
    { id: 'pricing', position: { x: 0, y: 0 }, data: { label: 'Show pricing' } },
    { id: 'human', position: { x: 0, y: 0 }, data: { label: 'Talk to human' } },
    { id: 'x', position: { x: 0, y: 0 }, data: { label: 'Cancel' } },
    { id: 'y', position: { x: 0, y: 0 }, data: { label: 'Refund' } },
  ]);
  readonly edges = signal<Edge[]>([
    // listed in a different order than the handles on purpose
    { id: 'm-c', source: 'menu', sourceHandle: 'c', target: 'human' },
    { id: 'm-a', source: 'menu', sourceHandle: 'a', target: 'orders' },
    { id: 'm-b', source: 'menu', sourceHandle: 'b', target: 'pricing' },
    { id: 'o-b', source: 'orders', target: 'b' },
    { id: 'b-a', source: 'b', sourceHandle: 'a', target: 'x' },
    { id: 'b-c', source: 'b', sourceHandle: 'c', target: 'y' },
  ]);

  constructor() {
    let first = true;
    effect(() => {
      if (this.initialized() && first) {
        first = false;
        untracked(() => void this.layout(true));
      }
    });
  }

  async layout(ports: boolean): Promise<void> {
    const handles = ['a', 'b', 'c'].map((id) => ({ id, type: 'source' as const, position: 'right' as never, x: 0, y: 0 }));
    const nodes = this.flow.getNodes().map((n) => (n.type === 'branch' ? ({ ...n, handles } as Node) : n));
    const next = await autoLayout(nodes, this.flow.getEdges(), { engine: 'elk', direction: 'LR', ports });
    this.flow.setNodes(next);
    setTimeout(() => void this.flow.fitView({ duration: 300 }), 50);
  }
}
