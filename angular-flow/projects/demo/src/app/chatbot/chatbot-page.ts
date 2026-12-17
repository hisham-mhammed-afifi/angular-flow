import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  MarkerType,
  MiniMapComponent,
  NodeToolbarComponent,
  PanelComponent,
  type Connection,
  type DefaultEdgeOptions,
  type ConnectEndEvent,
  type DeleteEvent,
  type Edge,
  type IsValidConnection,
  type NodeMouseEvent,
  type ReconnectEndEvent,
  type ReconnectStartEvent,
  type SelectionContextMenuEvent,
} from '@heshorg/angular-flow';
import { withHistory } from '@heshorg/angular-flow/history';
import { autoLayout } from '@heshorg/angular-flow/layout';

import { bindClipboardKeys, createFlowClipboard } from '../shared/clipboard';
import { ContextMenu, type ContextMenuState } from '../shared/context-menu';
import { bridgeDeletedNodes } from '../shared/reconnect-around';
import { ThemeService } from '../theme.service';

import { chatNodeTypes, withAriaLabel, type ChatNode, type ChatNodeData } from './chatbot-nodes';
import { ChatInspector } from './chat-inspector';
import { ChatPalette, DND_TYPE, createChatBlock } from './chat-palette';

const initialNodes: ChatNode[] = ([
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
        { id: 'signup', label: 'Newsletter' },
      ],
    },
  },
  { id: 'vip', type: 'condition', position: { x: 860, y: 0 }, data: { condition: 'user.isVip == true' } },
  { id: 'orders-api', type: 'api', position: { x: 1140, y: -40 }, data: { url: 'GET /api/orders/{userId}' } },
  { id: 'pricing-msg', type: 'message', position: { x: 860, y: 230 }, data: { text: 'Our plans start at $29/month.' } },
  { id: 'agent', type: 'handoff', position: { x: 860, y: 380 }, data: { text: 'Transfer to support team' } },
  // A reusable "collect email" sub-dialog: a group with three child blocks.
  { id: 'collect-email', type: 'subdialog', position: { x: 860, y: 520 }, width: 780, height: 230, data: { text: '📧 Collect email' } },
  { id: 'collect-email-ask', type: 'message', parentId: 'collect-email', extent: 'parent', position: { x: 20, y: 50 }, data: { text: 'What is your email address?' } },
  { id: 'collect-email-check', type: 'condition', parentId: 'collect-email', extent: 'parent', position: { x: 280, y: 40 }, data: { condition: 'isValidEmail(answer)' } },
  { id: 'collect-email-thanks', type: 'message', parentId: 'collect-email', extent: 'parent', position: { x: 540, y: 50 }, data: { text: 'Thanks, we will write to you!' } },
] as ChatNode[]).map(withAriaLabel);

const initialEdges: Edge[] = [
  { id: 'e-start-welcome', source: 'start', target: 'welcome' },
  { id: 'e-welcome-menu', source: 'welcome', target: 'menu' },
  { id: 'e-menu-vip', source: 'menu', sourceHandle: 'orders', target: 'vip' },
  { id: 'e-vip-api', source: 'vip', sourceHandle: 'true', target: 'orders-api', label: 'VIP' },
  { id: 'e-vip-agent', source: 'vip', sourceHandle: 'false', target: 'agent', animated: true },
  { id: 'e-menu-pricing', source: 'menu', sourceHandle: 'pricing', target: 'pricing-msg' },
  { id: 'e-menu-agent', source: 'menu', sourceHandle: 'human', target: 'agent' },
  { id: 'e-menu-signup', source: 'menu', sourceHandle: 'signup', target: 'collect-email' },
  { id: 'e-ce-1', source: 'collect-email-ask', target: 'collect-email-check' },
  { id: 'e-ce-2', source: 'collect-email-check', sourceHandle: 'true', target: 'collect-email-thanks' },
];

const STORAGE_KEY = 'ng-flow-chatbot-saved';

@Component({
  selector: 'app-chatbot-page',
  imports: [
    FlowComponent,
    BackgroundComponent,
    ControlsComponent,
    MiniMapComponent,
    PanelComponent,
    NodeToolbarComponent,
    ChatPalette,
    ChatInspector,
    ContextMenu,
  ],
  // The provider makes `FlowService` available to the palette and the inspector, which sit outside <ng-flow>.
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-chat-palette />

    <main class="canvas" data-testid="canvas" (dragover)="onDragOver($event)" (drop)="onDrop($event)">
      <ng-flow data-testid="flow" [colorMode]="theme.mode()"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [defaultEdgeOptions]="defaultEdgeOptions"
        [isValidConnection]="isValidConnection"
        (reconnectStart)="onReconnectStart($event)"
        (reconnectEnd)="onReconnectEnd($event)"
        (connectEnd)="onConnectEnd($event)"
        (nodeDragStop)="onNodeDragStop($event)"
        (nodeContextMenu)="onNodeContextMenu($event)"
        (selectionContextMenu)="onSelectionContextMenu($event)"
        (paneContextMenu)="onPaneContextMenu($event)"
        (paneClick)="menu.set(null)"
        (moveStart)="menu.set(null)"
        (connect)="lastEvent.set('Connected ' + describe($event))"
        (delete)="onDelete($event)"
        fitView
      >
        <ng-flow-background variant="dots" [gap]="18" />
        <ng-flow-controls />
        <ng-flow-minimap [nodeColor]="miniMapColor" />
        <ng-flow-panel position="top-right">
          <div class="toolbar">
            <span class="toolbar__stats" data-testid="toolbar-stats">{{ nodes().length }} blocks · {{ edges().length }} links</span>
            <button type="button" (click)="history.undo()" [disabled]="!history.canUndo()" title="Undo (Ctrl+Z)">↶ Undo</button>
            <button type="button" (click)="history.redo()" [disabled]="!history.canRedo()" title="Redo (Ctrl+Y)">↷ Redo</button>
            <button type="button" (click)="autoLayout()" title="Arrange the blocks with dagre">Auto-layout</button>
            <button type="button" (click)="save()">Save</button>
            <button type="button" (click)="restore()" [disabled]="!hasSaved()">Restore</button>
            <button type="button" (click)="exportJson()">Export JSON</button>
            <button type="button" (click)="theme.toggle()" [attr.aria-pressed]="theme.dark()">{{ theme.dark() ? '☀ Light' : '🌙 Dark' }}</button>
          </div>
        </ng-flow-panel>
        @if (selectedNode(); as node) {
          <ng-flow-node-toolbar [nodeId]="node.id" position="top">
            <div class="node-actions">
              @if (node.type !== 'start' && node.type !== 'subdialog') {
                <button type="button" (click)="duplicateSelected()">Duplicate</button>
              }
              @if (node.deletable !== false) {
                <button type="button" class="danger" (click)="deleteSelected()">Delete</button>
              }
            </div>
          </ng-flow-node-toolbar>
        }
      </ng-flow>
      @if (lastEvent()) {
        <div class="event-log" data-testid="event-log">{{ lastEvent() }}</div>
      }
      <app-context-menu [menu]="menu()" (closed)="menu.set(null)" />
    </main>
    <app-chat-inspector />

    @if (exported()) {
      <div class="modal" (click)="closeExport()" (keydown.escape)="closeExport()">
        <div
          class="modal__dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-title"
          (click)="$event.stopPropagation()"
        >
          <h2 id="export-title">Exported JSON</h2>
          <pre tabindex="0" aria-label="Exported flow">{{ exported() }}</pre>
          <button type="button" class="modal__close" #closeButton (click)="closeExport()">Close</button>
        </div>
      </div>
    }
  `,
  host: { class: 'chatbot-page' },
})
export class ChatbotPage {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  /** Undo and redo (Ctrl+Z, Ctrl+Y): every settled change is a step, a whole drag is one. */
  readonly history = withHistory(this.flow, { keyboard: true, debounce: 300 });
  /** Copy and paste (Ctrl+C, Ctrl+X, Ctrl+V). The start block is unique, so it cannot be copied. */
  readonly clipboard = createFlowClipboard(this.flow, {
    canCopy: (node) => node.type !== 'start',
    onPaste: ({ nodes }) => this.lastEvent.set(nodes.length === 1 ? 'Pasted a block' : `Pasted ${nodes.length} blocks`),
  });
  readonly menu = signal<ContextMenuState | null>(null);

  constructor() {
    bindClipboardKeys(this.clipboard);
  }

  readonly hasSaved = signal(typeof localStorage !== 'undefined' && !!localStorage.getItem(STORAGE_KEY));

  readonly nodes = signal<ChatNode[]>(initialNodes);
  readonly edges = signal<Edge[]>(initialEdges);
  readonly lastEvent = signal('');
  readonly exported = signal<string | null>(null);

  readonly nodeTypes = chatNodeTypes;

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
    // only a drop on the empty canvas adds a block: a drop on a handle that refused the link must not
    if (this.reconnecting() || connectionState.isValid || connectionState.toHandle || !connectionState.fromHandle) return;
    if (connectionState.fromHandle.type !== 'source') return;
    const point = 'changedTouches' in event ? event.changedTouches[0] : event;
    const position = this.flow.screenToFlowPosition({ x: point.clientX, y: point.clientY });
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
      subdialog: '#c7d2fe',
    })[node.type ?? ''] ?? '#94a3b8';

  describe(c: Connection): string {
    return `${c.source}${c.sourceHandle ? ':' + c.sourceHandle : ''} → ${c.target}`;
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    const type = event.dataTransfer?.getData(DND_TYPE) || event.dataTransfer?.getData('text/plain');
    if (!type) return;
    const block = createChatBlock(type, this.flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    if (!block) return;
    this.flow.addNodes(block.nodes);
    if (block.edges.length) this.flow.addEdges(block.edges);
    this.lastEvent.set(`Added ${type} block`);
  }

  /** A block dropped on a sub-dialog joins it, one dragged out of it leaves. The sub-dialog's own children stay. */
  onNodeDragStop({ node }: { node: ChatNode }): void {
    if (node.type === 'subdialog' || node.type === 'start' || node.extent === 'parent') return;
    const group = this.flow
      .getIntersectingNodes({ id: node.id })
      .find((n) => n.type === 'subdialog' && n.id !== node.parentId);
    const parentId = group?.id ?? null;
    if ((node.parentId ?? null) === parentId) return;
    this.flow.changeParent(node.id, parentId);
    this.lastEvent.set(parentId ? 'Block moved into the sub-dialog' : 'Block moved out of the sub-dialog');
  }

  /** Node toolbar: copy the selected block (with its children, for a sub-dialog) and paste the copy next to it. */
  duplicateSelected(): void {
    this.clipboard.duplicate();
  }

  /** Node toolbar: delete the selected block and its links. */
  deleteSelected(): void {
    const node = this.selectedNode();
    if (node) void this.flow.deleteElements({ nodes: [{ id: node.id }] });
  }

  /** "Delete middle node": the blocks around a deleted block are linked, so the conversation stays connected. */
  onDelete({ nodes, edges }: DeleteEvent): void {
    const bridges = bridgeDeletedNodes(nodes, edges, this.flow.getEdges(), (e) => ({
      ...this.defaultEdgeOptions,
      ...e,
      id: `e-${e.source}-${e.sourceHandle ?? 'out'}-${e.target}`,
    }));
    if (bridges.length) this.flow.addEdges(bridges);
    this.lastEvent.set(
      `Deleted ${nodes.length} block(s), ${edges.length} link(s)` + (bridges.length ? `, joined ${bridges.length} link(s)` : ''),
    );
  }

  /** Arranges the top-level blocks left to right with dagre. The blocks inside a sub-dialog stay where they are in it. */
  async autoLayout(): Promise<void> {
    const nodes = await autoLayout(this.flow.getNodes() as ChatNode[], this.flow.getEdges(), {
      engine: 'dagre',
      direction: 'LR',
      nodeSpacing: 40,
      layerSpacing: 90,
      defaultSize: { width: 220, height: 100 },
    });
    this.flow.setNodes(nodes);
    this.lastEvent.set('Arranged the blocks');
    setTimeout(() => void this.flow.fitView({ duration: 300 }), 50);
  }

  onNodeContextMenu({ event, node }: NodeMouseEvent): void {
    event.preventDefault();
    if (!node.selected) this.flow.setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === node.id })));
    const items = [
      { label: 'Duplicate', disabled: node.type === 'start', action: () => this.clipboard.duplicate() },
      { label: 'Copy', disabled: node.type === 'start', action: () => this.clipboard.copy() },
      { label: 'Delete', danger: true, disabled: node.deletable === false, action: () => void this.flow.deleteElements({ nodes: [{ id: node.id }] }) },
    ];
    this.menu.set({ x: event.clientX, y: event.clientY, items });
  }

  onSelectionContextMenu({ event }: SelectionContextMenuEvent): void {
    event.preventDefault();
    this.menu.set({
      x: event.clientX,
      y: event.clientY,
      items: [
        { label: 'Copy', action: () => this.clipboard.copy() },
        { label: 'Cut', action: () => void this.clipboard.cut() },
        { label: 'Delete', danger: true, action: () => void this.flow.deleteElements({ nodes: this.flow.getNodes().filter((n) => n.selected && n.deletable !== false) }) },
      ],
    });
  }

  onPaneContextMenu(event: MouseEvent): void {
    event.preventDefault();
    const at = this.flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    this.menu.set({
      x: event.clientX,
      y: event.clientY,
      items: [
        { label: 'Paste here', disabled: !this.clipboard.hasData(), action: () => this.clipboard.paste(at) },
        { label: 'Add message here', action: () => this.addBlock('message', at) },
        { label: 'Add question here', action: () => this.addBlock('question', at) },
        { label: 'Auto-layout', action: () => void this.autoLayout() },
      ],
    });
  }

  private addBlock(type: string, at: { x: number; y: number }): void {
    const block = createChatBlock(type, at);
    if (!block) return;
    this.flow.addNodes(block.nodes);
    if (block.edges.length) this.flow.addEdges(block.edges);
    this.lastEvent.set(`Added ${type} block`);
  }

  /** Saves nodes, edges and viewport with `FlowService.toObject()`. */
  save(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.flow.toObject()));
    this.hasSaved.set(true);
    this.lastEvent.set('Saved');
  }

  /** Puts the saved flow back, including where the canvas was looking. */
  restore(): void {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    const { nodes, edges, viewport } = JSON.parse(saved);
    this.flow.setNodes(nodes);
    this.flow.setEdges(edges);
    void this.flow.setViewport(viewport, { duration: 300 });
    this.lastEvent.set('Restored');
  }

  exportJson(): void {
    const strip = <T extends object>(o: T) => {
      const { selected, dragging, measured, ...rest } = o as Record<string, unknown>;
      void selected;
      void dragging;
      void measured;
      return rest;
    };
    this.exportOpener = document.activeElement as HTMLElement | null;
    this.exported.set(
      JSON.stringify({ nodes: this.nodes().map(strip), edges: this.edges().map(strip), viewport: this.flow.getViewport() }, null, 2),
    );
    // move the focus into the dialog once it is rendered
    setTimeout(() => document.querySelector<HTMLElement>('.modal__close')?.focus());
  }

  private exportOpener: HTMLElement | null = null;

  /** Closes the export dialog and gives the focus back to the button that opened it. */
  closeExport(): void {
    this.exported.set(null);
    this.exportOpener?.focus();
    this.exportOpener = null;
  }
}
