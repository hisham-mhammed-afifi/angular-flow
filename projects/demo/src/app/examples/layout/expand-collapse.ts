import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  PanelComponent,
  type Edge,
  type Node,
  type NodeMouseEvent,
} from '@heshorg/angular-flow';
import { autoLayout } from '@heshorg/angular-flow/layout';

import { ThemeService } from '../../theme.service';

const TREE: Record<string, string[]> = {
  root: ['menu', 'faq'],
  menu: ['orders', 'pricing', 'human'],
  orders: ['track', 'cancel'],
  pricing: ['plans', 'enterprise'],
  faq: ['shipping', 'returns'],
};

/** Click a node to collapse or expand its subtree. The visible rest is laid out again with dagre. */
@Component({
  selector: 'app-expand-collapse-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" (nodeClick)="toggle($event)" [nodesDraggable]="false" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left"><div class="toolbar"><span class="toolbar__stats">Click a node with ▾ or ▸.</span></div></ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class ExpandCollapseExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  private readonly collapsed = new Set<string>();

  readonly nodes = signal<Node[]>([]);
  readonly edges = signal<Edge[]>([]);

  constructor() {
    const ids = new Set(Object.entries(TREE).flatMap(([p, c]) => [p, ...c]));
    this.edges.set(Object.entries(TREE).flatMap(([p, kids]) => kids.map((k) => ({ id: `${p}-${k}`, source: p, target: k }))));
    this.nodes.set([...ids].map((id) => this.make(id)));
    void this.relayout();
  }

  toggle({ node }: NodeMouseEvent): void {
    if (!TREE[node.id]) return;
    if (!this.collapsed.delete(node.id)) this.collapsed.add(node.id);
    void this.relayout();
  }

  private make(id: string, position = { x: 0, y: 0 }, hidden = false): Node {
    const kids = TREE[id];
    const mark = kids ? (this.collapsed.has(id) ? '▸ ' : '▾ ') : '';
    return { id, position, hidden, data: { label: mark + id } };
  }

  private async relayout(): Promise<void> {
    const hidden = new Set<string>();
    const hide = (id: string) => TREE[id]?.forEach((k) => (hidden.add(k), hide(k)));
    this.collapsed.forEach(hide);
    const nodes = this.nodes().map((n) => ({ ...this.make(n.id, n.position, hidden.has(n.id)) }));
    const edges = this.edges().map((e) => ({ ...e, hidden: hidden.has(e.target) }));
    const laidOut = await autoLayout(nodes, edges, { engine: 'dagre', direction: 'LR', defaultSize: { width: 150, height: 40 } });
    this.edges.set(edges);
    this.nodes.set(laidOut);
    setTimeout(() => void this.flow.fitView({ duration: 300 }), 50);
  }
}
