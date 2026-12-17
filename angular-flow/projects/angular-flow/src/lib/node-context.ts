import type { Signal } from '@angular/core';

import type { FlowStore } from './flow-store';
import type { InternalNode } from './types';

/**
 * Available to every component rendered inside a node (custom nodes, handles, toolbars).
 * Inject it to read the current node.
 */
export class NodeContext {
  constructor(
    /** The node id. */
    readonly id: Signal<string>,
    /** The internal node, including measured size and absolute position. */
    readonly node: Signal<InternalNode>,
    /** Whether handles of this node may start or end connections. */
    readonly isConnectable: Signal<boolean>,
    private readonly store: FlowStore,
  ) {}

  /** Re-measures the node, e.g. after handles were added, removed or moved. */
  updateInternals(): void {
    this.store.requestNodeUpdate(this.id());
  }
}
