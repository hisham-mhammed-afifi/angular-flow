import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  MarkerType,
  MiniMapComponent,
  NodeToolbarComponent,
  PanelComponent,
  type Connection,
  type DefaultEdgeOptions,
  type ConnectEndEvent,
  type Edge,
  type IsValidConnection,
  type ReconnectEndEvent,
  type ReconnectStartEvent,
} from '@hesh/angular-flow';

import { chatNodeTypes, paletteItems, type ChatNode, type ChatNodeData } from './chatbot-nodes';

const initialNodes: ChatNode[] = [
  { id: 'start', type: 'start', position: { x: 0, y: 160 }, data: { text: 'User opens the chat' }, deletable: false },
  { id: 'welcome', type: 'message', position: { x: 260, y: 150 }, data: { text: 'Hi! I am your assistant 🤖' } },
  {
    id: 'menu',
    type: 'question',
    position: { x: 540, y: 110 },
    data: {
      text: 'How can I help you today?',
      buttons: [
        { id: 'orders', label: 'Track my order' },
        { id: 'pricing', label: 'Pricing' },
        { id: 'human', label: 'Talk to a human' },
      ],
    },
  },
  { id: 'vip', type: 'condition', position: { x: 860, y: 0 }, data: { condition: 'user.isVip == true' } },
  { id: 'orders-api', type: 'api', position: { x: 1140, y: -40 }, data: { url: 'GET /api/orders/{userId}' } },
  { id: 'pricing-msg', type: 'message', position: { x: 860, y: 230 }, data: { text: 'Our plans start at $29/month.' } },
  { id: 'agent', type: 'handoff', position: { x: 860, y: 380 }, data: { text: 'Transfer to support team' } },
];

const initialEdges: Edge[] = [
  { id: 'e-start-welcome', source: 'start', target: 'welcome' },
  { id: 'e-welcome-menu', source: 'welcome', target: 'menu' },
  { id: 'e-menu-vip', source: 'menu', sourceHandle: 'orders', target: 'vip' },
  { id: 'e-vip-api', source: 'vip', sourceHandle: 'true', target: 'orders-api', label: 'VIP' },
  { id: 'e-vip-agent', source: 'vip', sourceHandle: 'false', target: 'agent', animated: true },
  { id: 'e-menu-pricing', source: 'menu', sourceHandle: 'pricing', target: 'pricing-msg' },
  { id: 'e-menu-agent', source: 'menu', sourceHandle: 'human', target: 'agent' },
];

const DND_TYPE = 'application/x-chatbot-node';

@Component({
  selector: 'app-chatbot-page',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent, PanelComponent, NodeToolbarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="palette">
      <h2>Chatbot builder</h2>
      <p class="hint">Drag a block onto the canvas.</p>
      @for (item of palette; track item.type) {
        <div class="palette__item" draggable="true" (dragstart)="onDragStart($event, item.type)">
          <span>{{ item.icon }}</span> {{ item.label }}
        </div>
      }
      <div class="hint">
        <p><b>Connect:</b> drag from a dot to another dot.</p>
        <p><b>Reconnect:</b> drag the end of a link to another dot. Drop it on the canvas to delete it.</p>
        <p><b>New block:</b> drop a link on the empty canvas.</p>
        <p><b>Click to connect:</b> click a dot, then another.</p>
        <p><b>Select many:</b> Shift + drag on the canvas, then drag the box.</p>
        <p><b>Pan:</b> hold Space and drag.</p>
        <p><b>Delete:</b> select, then Backspace / Delete.</p>
      </div>
    </aside>

    <main class="canvas" (dragover)="onDragOver($event)" (drop)="onDrop($event)">
      <ng-flow
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [defaultEdgeOptions]="defaultEdgeOptions"
        [isValidConnection]="isValidConnection"
        (reconnectStart)="onReconnectStart($event)"
        (reconnectEnd)="onReconnectEnd($event)"
        (connectEnd)="onConnectEnd($event)"
        (connect)="lastEvent.set('Connected ' + describe($event))"
        (delete)="lastEvent.set('Deleted ' + $event.nodes.length + ' node(s), ' + $event.edges.length + ' edge(s)')"
        fitView
      >
        <ng-flow-background variant="dots" [gap]="18" />
        <ng-flow-controls />
        <ng-flow-minimap [nodeColor]="miniMapColor" />
        <ng-flow-panel position="top-right">
          <div class="toolbar">
            <span class="toolbar__stats">{{ nodes().length }} blocks · {{ edges().length }} links</span>
            <button type="button" (click)="exportJson()">Export JSON</button>
          </div>
        </ng-flow-panel>
        @if (selectedNode(); as node) {
          <ng-flow-node-toolbar [nodeId]="node.id" position="top">
            <div class="node-actions">
              @if (node.type !== 'start') {
                <button type="button" (click)="duplicateSelected()">Duplicate</button>
              }
              @if (node.deletable !== false) {
                <button type="button" class="danger" (click)="deleteSelected()">Delete</button>
              }
            </div>
          </ng-flow-node-toolbar>
          <ng-flow-panel position="bottom-center">
            <div class="inspector">
              <b>{{ node.type }}</b>
              @if (node.data.text !== undefined) {
                <input [value]="node.data.text" (input)="updateSelected('text', $any($event.target).value)" />
              } @else if (node.data.condition !== undefined) {
                <input [value]="node.data.condition" (input)="updateSelected('condition', $any($event.target).value)" />
              } @else if (node.data.url !== undefined) {
                <input [value]="node.data.url" (input)="updateSelected('url', $any($event.target).value)" />
              }
            </div>
          </ng-flow-panel>
        }
      </ng-flow>
      @if (lastEvent()) {
        <div class="event-log">{{ lastEvent() }}</div>
      }
    </main>

    @if (exported()) {
      <div class="modal" (click)="exported.set(null)">
        <pre (click)="$event.stopPropagation()">{{ exported() }}</pre>
      </div>
    }
  `,
  host: { class: 'chatbot-page' },
})
export class ChatbotPage {
  private readonly flow = viewChild.required(FlowComponent);

  readonly nodes = signal<ChatNode[]>(initialNodes);
  readonly edges = signal<Edge[]>(initialEdges);
  readonly lastEvent = signal('');
  readonly exported = signal<string | null>(null);

  readonly nodeTypes = chatNodeTypes;
  readonly palette = paletteItems;

  readonly defaultEdgeOptions: DefaultEdgeOptions = {
    type: 'smoothstep',
    markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
  };

  /** The edge whose end is being dragged, if any. It does not count as an existing link. */
  private readonly reconnecting = signal<Edge | null>(null);

  /** No self-loops, and a source handle can only lead to one block. */
  readonly isValidConnection: IsValidConnection<Edge> = (connection) => {
    if (connection.source === connection.target) return false;
    const moving = this.reconnecting();
    return !this.edges().some(
      (e) =>
        e.id !== moving?.id &&
        e.source === connection.source &&
        (e.sourceHandle ?? null) === (connection.sourceHandle ?? null),
    );
  };

  onReconnectStart({ edge }: ReconnectStartEvent): void {
    this.reconnecting.set(edge);
  }

  /** "Delete edge on drop": an edge end that is dropped on the empty canvas removes the link. */
  onReconnectEnd({ edge, connectionState }: ReconnectEndEvent): void {
    this.reconnecting.set(null);
    if (connectionState.isValid) {
      this.lastEvent.set('Link moved');
      return;
    }
    this.edges.update((edges) => edges.filter((e) => e.id !== edge.id));
    this.lastEvent.set('Link deleted');
  }

  /** "Add node on edge drop": a new link that ends on the empty canvas creates a message block there. */
  onConnectEnd({ event, connectionState }: ConnectEndEvent): void {
    if (this.reconnecting() || connectionState.isValid || !connectionState.fromHandle) return;
    if (connectionState.fromHandle.type !== 'source') return;
    const point = 'changedTouches' in event ? event.changedTouches[0] : event;
    const position = this.flow().screenToFlowPosition({ x: point.clientX, y: point.clientY });
    const id = `message-${crypto.randomUUID().slice(0, 8)}`;
    const { nodeId, id: handleId } = connectionState.fromHandle;
    this.nodes.update((nodes) => [
      ...nodes,
      { id, type: 'message', position: { x: position.x, y: position.y - 30 }, data: { text: 'New message' } },
    ]);
    this.edges.update((edges) => [
      ...edges,
      { ...this.defaultEdgeOptions, id: `e-${nodeId}-${id}`, source: nodeId, sourceHandle: handleId, target: id },
    ]);
    this.lastEvent.set('Added a message block');
  }

  readonly selectedNode = computed(() => {
    const selected = this.nodes().filter((n) => n.selected);
    return selected.length === 1 ? selected[0] : null;
  });

  readonly miniMapColor = (node: { type?: string }) =>
    ({
      start: '#22c55e',
      message: '#3b82f6',
      question: '#a855f7',
      condition: '#f59e0b',
      api: '#06b6d4',
      handoff: '#ef4444',
    })[node.type ?? ''] ?? '#94a3b8';

  describe(c: Connection): string {
    return `${c.source}${c.sourceHandle ? ':' + c.sourceHandle : ''} → ${c.target}`;
  }

  onDragStart(event: DragEvent, type: string): void {
    event.dataTransfer?.setData(DND_TYPE, type);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    const type = event.dataTransfer?.getData(DND_TYPE);
    const item = this.palette.find((p) => p.type === type);
    if (!item) return;

    const position = this.flow().screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const node: ChatNode = {
      id: `${type}-${crypto.randomUUID().slice(0, 8)}`,
      type: item.type,
      position,
      data: structuredClone(item.data),
    };
    this.nodes.update((nodes) => [...nodes, node]);
    this.lastEvent.set(`Added ${item.label}`);
  }

  updateSelected(key: keyof ChatNodeData, value: string): void {
    const node = this.selectedNode();
    if (!node) return;
    this.flow().api.updateNodeData(node.id, { [key]: value });
  }

  /** Node toolbar: copy the selected block, offset a little, and select the copy. */
  duplicateSelected(): void {
    const node = this.selectedNode();
    if (!node) return;
    const id = `${node.type}-${crypto.randomUUID().slice(0, 8)}`;
    const copy: ChatNode = {
      id,
      type: node.type,
      position: { x: node.position.x + 40, y: node.position.y + 60 },
      data: structuredClone(node.data),
      selected: true,
    };
    this.nodes.update((nodes) => [...nodes.map((n) => ({ ...n, selected: false })), copy]);
    this.lastEvent.set('Duplicated a block');
  }

  /** Node toolbar: delete the selected block and its links. */
  deleteSelected(): void {
    const node = this.selectedNode();
    if (node) void this.flow().api.deleteElements({ nodes: [{ id: node.id }] });
  }

  exportJson(): void {
    const strip = <T extends object>(o: T) => {
      const { selected, dragging, measured, ...rest } = o as Record<string, unknown>;
      void selected;
      void dragging;
      void measured;
      return rest;
    };
    this.exported.set(
      JSON.stringify({ nodes: this.nodes().map(strip), edges: this.edges().map(strip) }, null, 2),
    );
  }
}
