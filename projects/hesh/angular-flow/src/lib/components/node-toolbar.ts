import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  booleanAttribute,
  computed,
  inject,
  input,
  numberAttribute,
  viewChild,
} from '@angular/core';
import {
  Position,
  getInternalNodesBounds,
  getNodeToolbarTransform,
  type Align,
  type Rect,
  type Viewport,
} from '@xyflow/system';

import { FlowStore } from '../flow-store';
import { NodeContext } from '../node-context';
import { injectPortal } from '../portal';
import type { InternalNode } from '../types';

export interface NodeToolbarState {
  visible: boolean;
  transform: string;
  zIndex: number;
  rect: Rect | null;
}

/**
 * Decides whether a node toolbar shows and where. Without `isVisible` it shows when its single node
 * is selected and no other node is selected.
 */
export function getNodeToolbarState(
  nodes: InternalNode[],
  selectedCount: number,
  viewport: Viewport,
  options: { isVisible?: boolean; position: Position; offset: number; align: Align },
): NodeToolbarState {
  const active =
    typeof options.isVisible === 'boolean'
      ? options.isVisible
      : nodes.length === 1 && !!nodes[0].selected && selectedCount === 1;
  if (!active || !nodes.length) return { visible: false, transform: '', zIndex: 0, rect: null };

  const lookup = new Map(nodes.map((n) => [n.id, n]));
  const rect = getInternalNodesBounds(lookup);
  return {
    visible: true,
    rect,
    transform: getNodeToolbarTransform(rect, viewport, options.position, options.offset, options.align),
    zIndex: Math.max(...nodes.map((n) => n.internals.z + 1)),
  };
}

/**
 * A toolbar next to a node. It does not scale with the zoom. Place it in a custom node, or set `nodeId`
 * (one id or several) to attach it from anywhere inside `<ng-flow>`:
 *
 * ```html
 * <ng-flow-node-toolbar position="top"><button>Delete</button></ng-flow-node-toolbar>
 * ```
 */
@Component({
  selector: 'ng-flow-node-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #content>
      <div
        class="xy-flow__node-toolbar"
        [class]="className() ?? ''"
        [style.position]="'absolute'"
        [style.transform]="state().transform"
        [style.z-index]="state().zIndex"
        [style]="style() ?? null"
        [attr.data-id]="ids().join(' ')"
      >
        <ng-content />
      </div>
    </ng-template>
  `,
  host: { style: 'display: contents' },
})
export class NodeToolbarComponent {
  /** One or several node ids. Defaults to the node this toolbar is rendered in. */
  readonly nodeId = input<string | string[]>();
  /** Force the toolbar on or off. By default it shows while its node is the only selected node. */
  readonly isVisible = input<boolean | undefined, boolean | string | undefined>(undefined, {
    transform: (v) => (v === undefined ? undefined : booleanAttribute(v)),
  });
  readonly position = input<Position | `${Position}`>(Position.Top);
  readonly offset = input(10, { transform: numberAttribute });
  readonly align = input<Align>('center');
  readonly className = input<string>();
  readonly style = input<Record<string, string | number>>();

  private readonly store = inject(FlowStore);
  private readonly context = inject(NodeContext, { optional: true });
  private readonly content = viewChild.required('content', { read: TemplateRef });

  protected readonly ids = computed(() => {
    const id = this.nodeId();
    if (Array.isArray(id)) return id;
    const own = id ?? this.context?.id();
    return own ? [own] : [];
  });

  protected readonly state = computed(() => {
    const nodes = this.ids()
      .map((id) => this.store.getInternalNode(id))
      .filter((n): n is InternalNode => !!n);
    this.store.internalNodes();
    const [x, y, zoom] = this.store.transform();
    return getNodeToolbarState(nodes, this.store.selectedNodeCount(), { x, y, zoom }, {
      isVisible: this.isVisible(),
      position: this.position() as Position,
      offset: this.offset(),
      align: this.align(),
    });
  });

  constructor() {
    injectPortal(
      'nodeToolbars',
      computed(() => this.content()),
      computed(() => this.state().visible),
    );
  }
}
