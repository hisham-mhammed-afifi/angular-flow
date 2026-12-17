import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  BaseEdgeComponent,
  ControlsComponent,
  EdgeTypeTemplateDirective,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  HandleComponent,
  NodeTypeTemplateDirective,
  getBezierPath,
  injectConnection,
  injectKeyPress,
  injectNodes,
  injectNodesData,
  injectNodesInitialized,
  injectViewport,
  onSelectionChange,
  onViewportChange,
  type Edge,
  type EdgeTemplateProps,
  type Node,
  type NodeChange,
  type NodeDragEvent,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

const defaultNodes: Node[] = [
  { id: 'n1', type: 'note', position: { x: 0, y: 40 }, data: { text: 'A template node type' } },
  { id: 'n2', type: 'color', position: { x: 280, y: 0 }, data: { color: '#fde68a' } },
  { id: 'n3', type: 'color', position: { x: 280, y: 160 }, data: { color: '#bfdbfe' } },
  { id: 'locked', type: 'note', position: { x: 560, y: 80 }, data: { text: '🔒 Locked: cannot be deleted' } },
];

const defaultEdges: Edge[] = [
  { id: 'e1', source: 'n1', target: 'n2', type: 'thick' },
  { id: 'e2', source: 'n1', target: 'n3' },
  { id: 'e3', source: 'n2', target: 'locked' },
];

/**
 * Everything on the right works with `inject*` helpers only: this component sits outside `<ng-flow>` and gets
 * its flow from the `ngFlowProvider` on the page.
 */
@Component({
  selector: 'app-hooks-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Signal helpers</h2>
    <dl>
      <dt>injectNodes()</dt>
      <dd data-testid="node-count">{{ nodes().length }} nodes</dd>
      <dt>injectViewport()</dt>
      <dd data-testid="viewport">x {{ viewport().x.toFixed(0) }}, y {{ viewport().y.toFixed(0) }}, zoom {{ viewport().zoom.toFixed(2) }}</dd>
      <dt>injectKeyPress('Shift')</dt>
      <dd data-testid="shift">{{ shift() ? 'Shift is down' : 'not pressed' }}</dd>
      <dt>injectNodesInitialized()</dt>
      <dd>{{ initialized() }}</dd>
      <dt>injectConnection()</dt>
      <dd>{{ connecting() ? 'connecting…' : 'idle' }}</dd>
      <dt>injectNodesData(selected)</dt>
      <dd data-testid="selected-data">{{ selectedData() ? json(selectedData()) : 'select a node' }}</dd>
      <dt>getIntersectingNodes(dragged)</dt>
      <dd data-testid="overlap">{{ overlap().length ? overlap().join(', ') : 'none' }}</dd>
    </dl>

    <h2>Viewport options</h2>
    <div class="hooks__buttons">
      <button type="button" (click)="flow.zoomIn({ duration: 600, interpolate: 'linear' })">Zoom in (linear)</button>
      <button type="button" (click)="flow.zoomOut({ duration: 600 })">Zoom out</button>
      <button type="button" (click)="center()">Center (ease-out)</button>
      <button type="button" (click)="fitSelected()">Fit selected</button>
      <button type="button" (click)="saveCount.set(flow.toObject().nodes.length)">toObject(): {{ saveCount() }}</button>
    </div>

    <h2>Events</h2>
    <ul class="hooks__log" data-testid="log">
      @for (entry of log(); track $index) {
        <li>{{ entry }}</li>
      }
    </ul>
  `,
  host: { class: 'inspector-pane hooks__sidebar' },
})
export class HooksSidebar {
  protected readonly flow = inject(FlowService);
  protected readonly nodes = injectNodes();
  protected readonly viewport = injectViewport();
  protected readonly shift = injectKeyPress('Shift');
  protected readonly initialized = injectNodesInitialized();
  protected readonly connecting = injectConnection((c) => c.inProgress);

  /** The page marks nodes that the dragged node touches with `data.overlap`. */
  protected readonly overlap = computed(() => this.nodes().filter((n) => n.data['overlap']).map((n) => n.id));
  protected readonly log = signal<string[]>([]);
  protected readonly saveCount = signal(0);

  private readonly selectedId = signal('');
  protected readonly selectedData = injectNodesData(this.selectedId);

  constructor() {
    onSelectionChange(({ nodes, edges }) => {
      this.selectedId.set(nodes.length === 1 ? nodes[0].id : '');
      this.push(`selection: ${nodes.length} node(s), ${edges.length} edge(s)`);
    });
    onViewportChange({
      onEnd: (v) => this.push(`viewport ended at zoom ${v.zoom.toFixed(2)}`),
    });
  }

  push(message: string): void {
    this.log.update((log) => [message, ...log].slice(0, 6));
  }

  protected json(value: unknown): string {
    return JSON.stringify(value);
  }

  protected center(): void {
    void this.flow.setCenter(100, 100, { zoom: 1.5, duration: 800, ease: (t) => 1 - Math.pow(1 - t, 3) });
  }

  protected fitSelected(): void {
    const selected = this.nodes().filter((n) => n.selected);
    if (!selected.length) return this.push('select nodes first');
    void this.flow.fitBounds(this.flow.getNodesBounds(selected), { padding: 0.5, duration: 500 });
  }
}

@Component({
  selector: 'app-hooks-page',
  imports: [
    FlowComponent,
    BackgroundComponent,
    ControlsComponent,
    NodeTypeTemplateDirective,
    EdgeTypeTemplateDirective,
    HandleComponent,
    BaseEdgeComponent,
    HooksSidebar,
  ],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="canvas">
      <ng-flow data-testid="flow" [colorMode]="theme.mode()"
        [defaultNodes]="defaultNodes"
        [defaultEdges]="defaultEdges"
        [nodeChangesMiddleware]="keepLocked"
        (nodeDrag)="onDrag($event)"
        (nodeDragStop)="onDragStop()"
        fitView
      >
        <ng-flow-background variant="dots" [gap]="18" />
        <ng-flow-controls />

        <ng-template ngFlowNodeType="note" let-node>
          <div class="hooks-note" [class.overlap]="node.data.overlap">
            <ng-flow-handle type="target" position="left" />
            {{ node.data.text }}
            <ng-flow-handle type="source" position="right" />
          </div>
        </ng-template>

        <ng-template ngFlowNodeType="color" let-node>
          <div class="hooks-note hooks-note--color" [style.background]="node.data.color" [class.overlap]="node.data.overlap">
            <ng-flow-handle type="target" position="left" />
            <label class="nodrag">
              Color
              <input type="color" [value]="node.data.color" (input)="setColor(node.id, $any($event.target).value)" />
            </label>
            <ng-flow-handle type="source" position="right" />
          </div>
        </ng-template>

        <ng-template ngFlowEdgeType="thick" let-edge>
          <ng-flow-base-edge [id]="edge.id" [path]="path(edge)" [style]="thick" [markerEnd]="edge.markerEnd" />
        </ng-template>
      </ng-flow>
    </main>
    <app-hooks-sidebar />
  `,
  host: { class: 'chatbot-page' },
})
export class HooksPage {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);

  readonly defaultNodes = defaultNodes;
  readonly defaultEdges = defaultEdges;
  readonly thick = { 'stroke-width': 5, stroke: '#6366f1' };

  private lastOverlap = '';

  /** `[nodeChangesMiddleware]`: the locked node cannot be removed. */
  readonly keepLocked = (changes: NodeChange<Node>[]): NodeChange<Node>[] =>
    changes.filter((c) => !(c.type === 'remove' && c.id === 'locked'));

  path(edge: EdgeTemplateProps): string {
    return getBezierPath({
      sourceX: edge.sourceX,
      sourceY: edge.sourceY,
      targetX: edge.targetX,
      targetY: edge.targetY,
      sourcePosition: edge.sourcePosition,
      targetPosition: edge.targetPosition,
    })[0];
  }

  setColor(id: string, color: string): void {
    this.flow.updateNodeData(id, { color });
  }

  /** Marks the nodes the dragged node touches, with `getIntersectingNodes`. */
  onDrag({ node }: NodeDragEvent): void {
    const ids = this.flow.getIntersectingNodes(node).map((n) => n.id);
    const key = ids.join(',');
    if (key === this.lastOverlap) return;
    this.lastOverlap = key;
    this.flow.setNodes((nodes) =>
      nodes.map((n) => {
        const overlap = ids.includes(n.id);
        return !!n.data['overlap'] === overlap ? n : { ...n, data: { ...n.data, overlap } };
      }),
    );
  }

  onDragStop(): void {
    this.lastOverlap = '';
    this.flow.setNodes((nodes) => nodes.map((n) => (n.data['overlap'] ? { ...n, data: { ...n.data, overlap: false } } : n)));
  }
}
