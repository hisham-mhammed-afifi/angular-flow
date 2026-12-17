import { ChangeDetectionStrategy, Component, signal, inject } from '@angular/core';
import {
  BackgroundComponent,
  ConnectionLineTemplateDirective,
  ControlsComponent,
  FlowComponent,
  HandleComponent,
  MiniMapComponent,
  SelectionMode,
  getBezierPath,
  injectNodeConnections,
  type BeforeDelete,
  type ConnectionLineTemplateContext,
  type Edge,
  type Node,
  type Viewport,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

/** A node whose input accepts a single connection: the "connection limit" example. */
@Component({
  selector: 'app-limited-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" [isConnectable]="connections().length < 1" />
    <div>One input only ({{ connections().length }}/1)</div>
    <ng-flow-handle type="source" position="right" />
  `,
  host: { class: 'limited-node' },
})
export class LimitedNodeComponent {
  readonly connections = injectNodeConnections({ handleType: 'target' });
}

/** Every output of `<ng-flow>` writes to the log, and the options switch the new interaction features on. */
@Component({
  selector: 'app-events-page',
  imports: [
    FlowComponent,
    BackgroundComponent,
    ControlsComponent,
    MiniMapComponent,
    ConnectionLineTemplateDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: flex; height: 100%; }
    main { flex: 1; min-width: 0; }
    aside { width: 340px; display: flex; flex-direction: column; border-left: 1px solid #e2e8f0; background: #fff; font-size: 12px; }
    .options { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; display: grid; gap: 4px; }
    .options label { display: flex; align-items: center; gap: 6px; }
    .viewport { font-family: monospace; }
    .viewport button { margin-left: 6px; }
    .fired { padding: 8px 12px; border-bottom: 1px solid #e2e8f0; display: flex; flex-wrap: wrap; gap: 4px; max-height: 140px; overflow: auto; }
    .chip { padding: 1px 6px; border-radius: 999px; background: #f1f5f9; color: #475569; }
    .chip.on { background: #dcfce7; color: #166534; }
    .log { flex: 1; overflow: auto; margin: 0; padding: 8px 12px; font-family: monospace; list-style: none; }
    .log li { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .log b { color: #4338ca; }
  `,
  template: `
    <main>
      <ng-flow data-testid="flow" [colorMode]="theme.mode()"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [(viewport)]="viewport"
        [nodeTypes]="nodeTypes"
        [selectionOnDrag]="selectionOnDrag()"
        [panOnDrag]="selectionOnDrag() ? [1, 2] : true"
        [selectionMode]="partial() ? 'partial' : 'full'"
        [connectOnClick]="connectOnClick()"
        [beforeDelete]="confirmDelete() ? beforeDelete : undefined"
        [connectionLineStyle]="{ stroke: '#f43f5e' }"
        (nodeChanges)="log('nodeChanges', $event.length + ' change(s)')"
        (edgeChanges)="log('edgeChanges', $event.length + ' change(s)')"
        (connect)="log('connect', $event.source + ' → ' + $event.target)"
        (connectStart)="log('connectStart', $event.params.nodeId ?? '')"
        (connectEnd)="log('connectEnd', $event.connectionState.isValid ? 'valid' : 'dropped')"
        (nodeClick)="log('nodeClick', $event.node.id)"
        (nodeDoubleClick)="log('nodeDoubleClick', $event.node.id)"
        (nodeDragStart)="log('nodeDragStart', $event.node.id)"
        (nodeDrag)="log('nodeDrag', $event.node.id)"
        (nodeDragStop)="log('nodeDragStop', $event.node.id)"
        (nodeMouseEnter)="log('nodeMouseEnter', $event.node.id)"
        (nodeMouseMove)="log('nodeMouseMove', $event.node.id)"
        (nodeMouseLeave)="log('nodeMouseLeave', $event.node.id)"
        (nodeContextMenu)="$event.event.preventDefault(); log('nodeContextMenu', $event.node.id)"
        (edgeClick)="log('edgeClick', $event.edge.id)"
        (edgeDoubleClick)="log('edgeDoubleClick', $event.edge.id)"
        (edgeContextMenu)="$event.event.preventDefault(); log('edgeContextMenu', $event.edge.id)"
        (edgeMouseEnter)="log('edgeMouseEnter', $event.edge.id)"
        (edgeMouseMove)="log('edgeMouseMove', $event.edge.id)"
        (edgeMouseLeave)="log('edgeMouseLeave', $event.edge.id)"
        (paneClick)="log('paneClick')"
        (paneContextMenu)="$event.preventDefault(); log('paneContextMenu')"
        (paneMouseEnter)="log('paneMouseEnter')"
        (paneMouseMove)="log('paneMouseMove')"
        (paneMouseLeave)="log('paneMouseLeave')"
        (paneScroll)="log('paneScroll', '' + $event.deltaY)"
        (moveStart)="log('moveStart')"
        (move)="log('move')"
        (moveEnd)="log('moveEnd')"
        (viewportChange)="log('viewportChange')"
        (delete)="log('delete', $event.nodes.length + ' node(s), ' + $event.edges.length + ' edge(s)')"
        (nodesDelete)="log('nodesDelete', '' + $event.length)"
        (edgesDelete)="log('edgesDelete', '' + $event.length)"
        (init)="log('init')"
        (error)="log('error', $event.message)"
        (reconnect)="log('reconnect', $event.oldEdge.id)"
        (reconnectStart)="log('reconnectStart', $event.edge.id + ' ' + $event.handleType)"
        (reconnectEnd)="log('reconnectEnd', $event.edge.id)"
        (clickConnectStart)="log('clickConnectStart', $event.params.nodeId)"
        (clickConnectEnd)="log('clickConnectEnd')"
        (selectionStart)="log('selectionStart')"
        (selectionEnd)="log('selectionEnd')"
        (selectionDragStart)="log('selectionDragStart', $event.nodes.length + ' node(s)')"
        (selectionDrag)="log('selectionDrag', $event.nodes.length + ' node(s)')"
        (selectionDragStop)="log('selectionDragStop', $event.nodes.length + ' node(s)')"
        (selectionContextMenu)="$event.event.preventDefault(); log('selectionContextMenu', $event.nodes.length + ' node(s)')"
        (selectionChange)="log('selectionChange', $event.nodes.length + ' node(s), ' + $event.edges.length + ' edge(s)')"
        fitView
      >
        <ng-template ngFlowConnectionLine let-line>
          @if (customLine()) {
            <svg:path
              [attr.d]="'M' + line.fromX + ',' + line.fromY + ' L' + line.toX + ',' + line.toY"
              stroke="#f43f5e"
              stroke-width="2"
              stroke-dasharray="6 4"
              fill="none"
            />
            <svg:circle [attr.cx]="line.toX" [attr.cy]="line.toY" r="6" fill="#f43f5e" />
          } @else {
            <svg:path class="xy-flow__connection-path" [attr.d]="bezier(line)" fill="none" />
          }
        </ng-template>
        <ng-flow-background variant="dots" />
        <ng-flow-controls />
        <ng-flow-minimap />
      </ng-flow>
    </main>
    <aside>
      <div class="options">
        <label><input type="checkbox" [checked]="selectionOnDrag()" (change)="selectionOnDrag.set(!selectionOnDrag())" /> selectionOnDrag (pan with middle / right button)</label>
        <label><input type="checkbox" [checked]="partial()" (change)="partial.set(!partial())" /> selectionMode: partial</label>
        <label><input type="checkbox" [checked]="connectOnClick()" (change)="connectOnClick.set(!connectOnClick())" /> connectOnClick</label>
        <label><input type="checkbox" [checked]="customLine()" (change)="customLine.set(!customLine())" /> custom connection line</label>
        <label><input type="checkbox" [checked]="confirmDelete()" (change)="confirmDelete.set(!confirmDelete())" /> confirm before delete</label>
        <label><input type="checkbox" [checked]="muteNoisy()" (change)="muteNoisy.set(!muteNoisy())" /> mute move events in the log</label>
        <div class="viewport">
          viewport {{ viewport()?.x?.toFixed(0) }}, {{ viewport()?.y?.toFixed(0) }}, {{ viewport()?.zoom?.toFixed(2) }}
          <button type="button" (click)="viewport.set({ x: 0, y: 0, zoom: 1 })">reset</button>
        </div>
      </div>
      <div class="fired" tabindex="0" role="group" aria-label="Events fired so far">
        @for (name of outputNames; track name) {
          <span class="chip" [class.on]="fired().has(name)">{{ name }}</span>
        }
      </div>
      <ol class="log">
        @for (entry of entries(); track entry.n) {
          <li><b>{{ entry.name }}</b> {{ entry.detail }}</li>
        }
      </ol>
    </aside>
  `,
})
export class EventsPage {
  protected readonly theme = inject(ThemeService);
  readonly nodeTypes = { limited: LimitedNodeComponent };

  readonly nodes = signal<Node[]>([
    { id: 'a', type: 'input', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 220, y: -60 }, data: { label: 'B' } },
    { id: 'c', position: { x: 220, y: 80 }, data: { label: 'C' } },
    { id: 'limited', type: 'limited', position: { x: 460, y: 0 }, data: {} },
    { id: 'd', type: 'output', position: { x: 700, y: 0 }, data: { label: 'D' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e-a-b', source: 'a', target: 'b' },
    { id: 'e-b-limited', source: 'b', target: 'limited' },
    { id: 'e-limited-d', source: 'limited', target: 'd' },
  ]);
  readonly viewport = signal<Viewport | undefined>(undefined);

  readonly selectionOnDrag = signal(false);
  readonly partial = signal(false);
  readonly connectOnClick = signal(true);
  readonly customLine = signal(true);
  readonly confirmDelete = signal(false);
  readonly muteNoisy = signal(true);

  readonly outputNames = [
    'init', 'nodeChanges', 'edgeChanges', 'connect', 'connectStart', 'connectEnd',
    'nodeClick', 'nodeDoubleClick', 'nodeDragStart', 'nodeDrag', 'nodeDragStop',
    'nodeMouseEnter', 'nodeMouseMove', 'nodeMouseLeave', 'nodeContextMenu',
    'edgeClick', 'edgeDoubleClick', 'edgeContextMenu', 'edgeMouseEnter', 'edgeMouseMove', 'edgeMouseLeave',
    'paneClick', 'paneContextMenu', 'paneMouseEnter', 'paneMouseMove', 'paneMouseLeave', 'paneScroll',
    'moveStart', 'move', 'moveEnd', 'viewportChange',
    'delete', 'nodesDelete', 'edgesDelete', 'error',
    'reconnect', 'reconnectStart', 'reconnectEnd', 'clickConnectStart', 'clickConnectEnd',
    'selectionStart', 'selectionEnd', 'selectionDragStart', 'selectionDrag', 'selectionDragStop',
    'selectionContextMenu', 'selectionChange',
  ];
  private readonly noisy = new Set([
    'nodeMouseMove', 'edgeMouseMove', 'paneMouseMove', 'move', 'viewportChange', 'nodeDrag', 'selectionDrag',
    'nodeChanges', 'paneScroll',
  ]);

  readonly fired = signal<ReadonlySet<string>>(new Set());
  readonly entries = signal<{ n: number; name: string; detail: string }[]>([]);
  private counter = 0;

  readonly beforeDelete: BeforeDelete = async (params) => (confirm('Delete the selected elements?') ? params : false);

  bezier(line: ConnectionLineTemplateContext): string {
    return getBezierPath({
      sourceX: line.fromX,
      sourceY: line.fromY,
      sourcePosition: line.fromPosition,
      targetX: line.toX,
      targetY: line.toY,
      targetPosition: line.toPosition,
    })[0];
  }

  log(name: string, detail = ''): void {
    if (!this.fired().has(name)) this.fired.update((set) => new Set(set).add(name));
    if (this.muteNoisy() && this.noisy.has(name)) return;
    this.entries.update((entries) => [{ n: ++this.counter, name, detail }, ...entries].slice(0, 150));
  }
}
