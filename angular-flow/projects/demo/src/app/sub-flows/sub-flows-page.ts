import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  HandleComponent,
  MiniMapComponent,
  NodeResizerComponent,
  PanelComponent,
  type Edge,
  type Node,
  type NodeDragEvent,
  type NodeTypes,
  type ZIndexMode,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

/** A resizable container for other nodes. */
@Component({
  selector: 'app-group-box',
  imports: [NodeResizerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-node-resizer [isVisible]="selected()" [minWidth]="120" [minHeight]="80" />
    <div class="group-box__label">{{ data()['label'] }}</div>
  `,
  styles: `
    :host { display: block; width: 100%; height: 100%; min-width: 120px; min-height: 80px; }
    .group-box__label { padding: 4px 8px; font-size: 12px; font-weight: 600; color: #475569; }
  `,
})
export class GroupBox {
  readonly data = input<Record<string, unknown>>({});
  readonly selected = input(false);
}

/** A node with a target and a source handle. */
@Component({
  selector: 'app-item-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    {{ data()['label'] }}
    <ng-flow-handle type="source" position="right" />
  `,
})
export class ItemNode {
  readonly data = input<Record<string, unknown>>({});
}

const GROUP_STYLE = { background: 'rgba(99, 102, 241, .07)', border: '1px dashed #6366f1', borderRadius: '8px' };

const initialNodes: Node[] = [
  // The parent of "inner" is listed after its children: the order does not matter.
  { id: 'item-1', type: 'item', parentId: 'inner', extent: 'parent', position: { x: 20, y: 36 }, data: { label: 'Item 1' } },
  { id: 'item-2', type: 'item', parentId: 'inner', extent: 'parent', position: { x: 20, y: 100 }, data: { label: 'Item 2 (extent: parent)' } },
  {
    id: 'inner',
    type: 'box',
    parentId: 'outer',
    position: { x: 30, y: 50 },
    width: 260,
    height: 170,
    style: { ...GROUP_STYLE, background: 'rgba(16, 185, 129, .08)', borderColor: '#10b981' },
    data: { label: 'Inner group' },
  },
  {
    id: 'outer',
    type: 'box',
    position: { x: 0, y: 0 },
    width: 420,
    height: 300,
    style: GROUP_STYLE,
    data: { label: 'Outer group' },
  },
  { id: 'grower', type: 'item', parentId: 'outer', expandParent: true, position: { x: 30, y: 240 }, data: { label: 'expandParent: drag me out' } },
  { id: 'free-1', type: 'item', position: { x: 520, y: 20 }, data: { label: 'Free 1' } },
  { id: 'free-2', type: 'item', position: { x: 520, y: 100 }, data: { label: 'Free 2' } },
  { id: 'free-3', type: 'item', position: { x: 520, y: 180 }, data: { label: 'Free 3' } },
  {
    id: 'empty',
    type: 'box',
    position: { x: 520, y: 290 },
    width: 240,
    height: 150,
    style: GROUP_STYLE,
    data: { label: 'Drop a node here' },
  },
];

const initialEdges: Edge[] = [
  { id: 'e1', source: 'item-1', target: 'item-2' },
  { id: 'e2', source: 'item-2', target: 'free-1' },
];

/** Nested groups, `extent: 'parent'`, `expandParent`, dropping nodes into groups and grouping the selection. */
@Component({
  selector: 'app-sub-flows-page',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      [zIndexMode]="zIndexMode()"
      (nodeDragStart)="dragging = true"
      (nodeDrag)="onDrag($event)"
      (nodeDragStop)="onDragStop($event)"
      fitView
    >
      <ng-flow-background variant="dots" [gap]="18" />
      <ng-flow-controls />
      <ng-flow-minimap />
      <ng-flow-panel position="top-left">
        <div class="sub-flows__panel">
          <button type="button" (click)="groupSelection()" [disabled]="selectedRoots().length < 1">
            Group selection ({{ selectedRoots().length }})
          </button>
          <button type="button" (click)="ungroupSelected()" [disabled]="!selectedGroup()">Ungroup</button>
          <label>
            zIndexMode
            <select [value]="zIndexMode()" (change)="zIndexMode.set($any($event.target).value)">
              <option value="basic">basic</option>
              <option value="auto">auto</option>
              <option value="manual">manual</option>
            </select>
          </label>
          <small>Drag a node onto a group to put it inside, out of all groups to take it out.</small>
          @if (message()) {
            <small class="sub-flows__message" data-testid="subflows-message">{{ message() }}</small>
          }
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .sub-flows__panel { display: flex; flex-direction: column; gap: 6px; padding: 8px; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 12px; max-width: 220px; }
    .sub-flows__message { color: #4338ca; }
  `,
})
export class SubFlowsPage {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);

  readonly nodes = signal<Node[]>(initialNodes);
  readonly edges = signal<Edge[]>(initialEdges);
  readonly zIndexMode = signal<ZIndexMode>('basic');
  readonly message = signal('');
  readonly nodeTypes: NodeTypes = { box: GroupBox, item: ItemNode };

  private dropTarget: string | null = null;
  /** XYDrag can deliver a last `nodeDrag` after `nodeDragStop`; it must not highlight a group again. */
  protected dragging = false;

  /** Selected nodes that are not inside a group yet. */
  readonly selectedRoots = computed(() => this.nodes().filter((n) => n.selected && !n.parentId));
  readonly selectedGroup = computed(() => {
    const selected = this.nodes().filter((n) => n.selected);
    return selected.length === 1 && selected[0].type === 'box' ? selected[0] : null;
  });

  private depth(node: Node): number {
    let depth = 0;
    for (let p = node.parentId; p; p = this.flow.getNode(p)?.parentId) depth++;
    return depth;
  }

  private isDescendant(node: Node, ancestorId: string): boolean {
    for (let p = node.parentId; p; p = this.flow.getNode(p)?.parentId) if (p === ancestorId) return true;
    return false;
  }

  /** The innermost group that overlaps the node, not counting the node itself or its own children. */
  private groupAt(node: Node): Node | null {
    const candidates = this.flow
      .getIntersectingNodes({ id: node.id })
      .filter((n) => n.type === 'box' && n.id !== node.id && !this.isDescendant(n, node.id));
    candidates.sort((a, b) => this.depth(b) - this.depth(a));
    return candidates[0] ?? null;
  }

  onDrag({ node }: NodeDragEvent): void {
    if (!this.dragging) return;
    const target = this.groupAt(node)?.id ?? null;
    if (target === this.dropTarget) return;
    this.dropTarget = target;
    this.nodes.update((nodes) =>
      nodes.map((n) => (n.type === 'box' ? { ...n, class: n.id === target ? 'drop-target' : '' } : n)),
    );
  }

  onDragStop({ node }: NodeDragEvent): void {
    this.dragging = false;
    this.dropTarget = null;
    // a node with `extent: 'parent'` cannot leave its group
    const group = node.extent === 'parent' || node.expandParent ? null : this.groupAt(node);
    const parentId = group?.id ?? null;
    const moves = !(node.extent === 'parent' || node.expandParent) && (node.parentId ?? null) !== parentId;
    // `changeParent` works on the flow's own copy of the nodes (which still holds the highlight):
    // clear the highlight there, not on the signal, or the move would bring it back
    this.flow.setNodes((nodes) => nodes.map((n) => (n.class === 'drop-target' ? { ...n, class: '' } : n)));
    if (!moves) return;
    this.flow.changeParent(node.id, parentId);
    this.message.set(parentId ? `${node.id} moved into ${parentId}` : `${node.id} moved out of its group`);
  }

  /** Wraps the selected top-level nodes in a new group that fits them. */
  groupSelection(): void {
    const roots = this.selectedRoots();
    if (!roots.length) return;
    const pad = 30;
    const bounds = this.flow.getNodesBounds(roots.map((n) => n.id));
    const id = `group-${crypto.randomUUID().slice(0, 6)}`;
    const group: Node = {
      id,
      type: 'box',
      position: { x: bounds.x - pad, y: bounds.y - pad - 12 },
      width: bounds.width + pad * 2,
      height: bounds.height + pad * 2 + 12,
      style: GROUP_STYLE,
      data: { label: 'New group' },
    };
    // the group goes first so it renders below, though the order would not matter
    // through the service, not `this.nodes`: the flow must know the group before `changeParent` looks for it
    this.flow.setNodes((nodes) => [group, ...nodes.map((n) => ({ ...n, selected: false }))]);
    for (const node of roots) this.flow.changeParent(node.id, id);
    this.message.set(`Grouped ${roots.length} node(s)`);
  }

  /** Takes the children out of the selected group and removes it. */
  ungroupSelected(): void {
    const group = this.selectedGroup();
    if (!group) return;
    const children = this.nodes().filter((n) => n.parentId === group.id);
    for (const child of children) this.flow.changeParent(child.id, group.parentId ?? null);
    void this.flow.deleteElements({ nodes: [{ id: group.id }] });
    this.message.set('Ungrouped');
  }
}
