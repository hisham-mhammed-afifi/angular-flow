import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  type Edge,
  type EdgeMouseEvent,
  type Node,
  type NodeMouseEvent,
} from '@heshorg/angular-flow';

import { createFlowClipboard } from '../../shared/clipboard';
import { ContextMenu, type ContextMenuState } from '../../shared/context-menu';
import { ThemeService } from '../../theme.service';

/** Right-click a node, an edge or the canvas. */
@Component({
  selector: 'app-context-menu-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, ContextMenu],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow
      [colorMode]="theme.mode()"
      [(nodes)]="nodes"
      [(edges)]="edges"
      (nodeContextMenu)="onNode($event)"
      (edgeContextMenu)="onEdge($event)"
      (paneContextMenu)="onPane($event)"
      (paneClick)="menu.set(null)"
      (moveStart)="menu.set(null)"
      fitView
    >
      <ng-flow-background />
      <ng-flow-controls />
    </ng-flow>
    <app-context-menu [menu]="menu()" (closed)="menu.set(null)" />
  `,
  host: { class: 'ex-page' },
})
export class ContextMenuExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  private readonly clipboard = createFlowClipboard(this.flow);
  readonly menu = signal<ContextMenuState | null>(null);
  private count = 3;

  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Right-click me' } },
    { id: '2', position: { x: 200, y: 90 }, data: { label: 'Or me' } },
    { id: '3', position: { x: 400, y: 0 }, data: { label: 'Or the edge' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e2-3', source: '2', target: '3' },
  ]);

  onNode({ event, node }: NodeMouseEvent): void {
    event.preventDefault();
    this.menu.set({
      x: event.clientX,
      y: event.clientY,
      items: [
        { label: 'Duplicate', action: () => this.duplicate(node) },
        { label: 'Delete', danger: true, action: () => void this.flow.deleteElements({ nodes: [{ id: node.id }] }) },
      ],
    });
  }

  onEdge({ event, edge }: EdgeMouseEvent): void {
    event.preventDefault();
    this.menu.set({
      x: event.clientX,
      y: event.clientY,
      items: [
        { label: edge.animated ? 'Stop animation' : 'Animate', action: () => this.flow.updateEdge(edge.id, { animated: !edge.animated }) },
        { label: 'Delete', danger: true, action: () => void this.flow.deleteElements({ edges: [{ id: edge.id }] }) },
      ],
    });
  }

  onPane(event: MouseEvent): void {
    event.preventDefault();
    const at = this.flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    this.menu.set({
      x: event.clientX,
      y: event.clientY,
      items: [
        { label: 'Add node here', action: () => this.flow.addNodes({ id: String(++this.count), position: at, data: { label: `Node ${this.count}` } }) },
        { label: 'Paste here', disabled: !this.clipboard.hasData(), action: () => this.clipboard.paste(at) },
        { label: 'Fit view', action: () => void this.flow.fitView({ duration: 300 }) },
      ],
    });
  }

  private duplicate(node: Node): void {
    this.flow.setNodes((nodes) => nodes.map((n) => ({ ...n, selected: n.id === node.id })));
    this.clipboard.duplicate();
  }
}
