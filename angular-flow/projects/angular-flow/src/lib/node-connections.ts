import { computed, effect, inject, isSignal, untracked, type Signal } from '@angular/core';
import {
  areConnectionMapsEqual,
  errorMessages,
  handleConnectionChange,
  type HandleType,
  type NodeConnection,
} from '@xyflow/system';

import { FlowStore } from './flow-store';
import { NodeContext } from './node-context';

export interface InjectNodeConnectionsOptions {
  /** The node. Filled in automatically inside a custom node. May be a signal. */
  id?: string | Signal<string>;
  /** Only connections of handles of this type. */
  handleType?: HandleType;
  /** Only connections of the handle with this id. Needs `handleType`. */
  handleId?: string | null;
  /** Called with the connections that were added. */
  onConnect?: (connections: NodeConnection[]) => void;
  /** Called with the connections that were removed. */
  onDisconnect?: (connections: NodeConnection[]) => void;
}

/**
 * The connections of a node as a signal, like React Flow's `useNodeConnections`. Call it in an injection
 * context, usually in a custom node or handle:
 *
 * ```ts
 * readonly connections = injectNodeConnections({ handleType: 'target' });
 * // <ng-flow-handle type="target" [isConnectable]="connections().length < 1" />
 * ```
 */
export function injectNodeConnections(options: InjectNodeConnectionsOptions = {}): Signal<NodeConnection[]> {
  const store = inject(FlowStore);
  const context = inject(NodeContext, { optional: true });
  const idOption = options.id;
  const nodeId = idOption === undefined ? context?.id : isSignal(idOption) ? idOption : () => idOption;
  if (!nodeId) throw new Error(errorMessages['error014']());

  const lookup = computed(
    () => {
      store.edgesSynced();
      return store.connectionLookup.get(store.connectionKey(nodeId(), options.handleType, options.handleId));
    },
    { equal: areConnectionMapsEqual },
  );
  const connections = computed(() => [...(lookup()?.values() ?? [])]);

  if (options.onConnect || options.onDisconnect) {
    let previous: Map<string, NodeConnection> | null = null;
    effect(() => {
      const next = lookup() ?? new Map<string, NodeConnection>();
      untracked(() => {
        if (previous && previous !== next) {
          handleConnectionChange(previous, next, options.onDisconnect);
          handleConnectionChange(next, previous, options.onConnect);
        }
        previous = next;
      });
    });
  }
  return connections;
}
