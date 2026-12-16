import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConnectionMode, Position, type AriaLabelConfig, type ZIndexMode } from '@xyflow/system';

import { createDetachedProps } from '../detached-props';
import { FlowStore } from '../flow-store';
import { FlowService } from '../flow.service';
import type { BeforeDelete, DefaultEdgeOptions, Edge, FlowProps, Node } from '../types';

export interface TestFlow {
  store: FlowStore;
  service: FlowService;
  nodes: WritableSignal<Node[]>;
  edges: WritableSignal<Edge[]>;
  /** Writable versions of the inputs the store reads. */
  inputs: {
    elementsSelectable: WritableSignal<boolean>;
    autoConnect: WritableSignal<boolean>;
    elevateEdgesOnSelect: WritableSignal<boolean>;
    onlyRenderVisibleElements: WritableSignal<boolean>;
    zIndexMode: WritableSignal<ZIndexMode>;
    defaultEdgeOptions: WritableSignal<DefaultEdgeOptions | undefined>;
    beforeDelete: WritableSignal<BeforeDelete | undefined>;
    snapToGrid: WritableSignal<boolean>;
    snapGrid: WritableSignal<[number, number]>;
    nodesDraggable: WritableSignal<boolean>;
    nodeExtent: WritableSignal<[[number, number], [number, number]]>;
    ariaLabelConfig: WritableSignal<Partial<AriaLabelConfig> | undefined>;
  };
  emitted: {
    nodeChanges: ReturnType<typeof vi.fn>;
    edgeChanges: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    reconnect: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    nodesDelete: ReturnType<typeof vi.fn>;
    edgesDelete: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    clickConnectStart: ReturnType<typeof vi.fn>;
    clickConnectEnd: ReturnType<typeof vi.fn>;
  };
}

/** A node with a fixed size, so geometry works without measuring the DOM. */
export function testNode(id: string, x: number, y: number, extra: Partial<Node> = {}): Node {
  return {
    id,
    position: { x, y },
    data: {},
    width: 100,
    height: 40,
    measured: { width: 100, height: 40 },
    ...extra,
  };
}

/** Creates a `FlowStore` and `FlowService` wired to signals instead of an `<ng-flow>` component. */
export function createTestFlow(initialNodes: Node[] = [], initialEdges: Edge[] = []): TestFlow {
  TestBed.configureTestingModule({ providers: [FlowStore, FlowService] });
  const store = TestBed.inject(FlowStore);
  const service = TestBed.inject(FlowService);

  const nodes = signal(initialNodes);
  const edges = signal(initialEdges);
  const inputs = {
    elementsSelectable: signal(true),
    autoConnect: signal(true),
    elevateEdgesOnSelect: signal(false),
    onlyRenderVisibleElements: signal(false),
    zIndexMode: signal<ZIndexMode>('basic'),
    defaultEdgeOptions: signal<DefaultEdgeOptions | undefined>(undefined),
    beforeDelete: signal<BeforeDelete | undefined>(undefined),
    snapToGrid: signal(false),
    snapGrid: signal<[number, number]>([15, 15]),
    nodesDraggable: signal(true),
    nodeExtent: signal<[[number, number], [number, number]]>([
      [-Infinity, -Infinity],
      [Infinity, Infinity],
    ]),
    ariaLabelConfig: signal<Partial<AriaLabelConfig> | undefined>(undefined),
  };
  const emitted = {
    nodeChanges: vi.fn(),
    edgeChanges: vi.fn(),
    connect: vi.fn(),
    reconnect: vi.fn(),
    delete: vi.fn(),
    nodesDelete: vi.fn(),
    edgesDelete: vi.fn(),
    error: vi.fn(),
    clickConnectStart: vi.fn(),
    clickConnectEnd: vi.fn(),
  };

  const props = {
    nodes,
    edges,
    nodeOrigin: signal<[number, number]>([0, 0]),
    nodeExtent: inputs.nodeExtent,
    snapToGrid: inputs.snapToGrid,
    snapGrid: inputs.snapGrid,
    nodesDraggable: inputs.nodesDraggable,
    ariaLabelConfig: inputs.ariaLabelConfig,
    elevateNodesOnSelect: signal(true),
    zIndexMode: inputs.zIndexMode,
    elevateEdgesOnSelect: inputs.elevateEdgesOnSelect,
    onlyRenderVisibleElements: inputs.onlyRenderVisibleElements,
    connectionMode: signal(ConnectionMode.Strict),
    elementsSelectable: inputs.elementsSelectable,
    autoConnect: inputs.autoConnect,
    defaultEdgeOptions: inputs.defaultEdgeOptions,
    nodeChanges: { emit: emitted.nodeChanges },
    edgeChanges: { emit: emitted.edgeChanges },
    connect: { emit: emitted.connect },
    reconnect: { emit: emitted.reconnect },
    delete: { emit: emitted.delete },
    nodesDelete: { emit: emitted.nodesDelete },
    edgesDelete: { emit: emitted.edgesDelete },
    error: { emit: emitted.error },
    clickConnectStart: { emit: emitted.clickConnectStart },
    clickConnectEnd: { emit: emitted.clickConnectEnd },
    beforeDelete: inputs.beforeDelete,
    isValidConnection: signal(undefined),
  };
  store.props = { ...createDetachedProps(), ...props } as unknown as FlowProps;
  giveHandles(store);

  return { store, service, nodes, edges, inputs, emitted };
}

/**
 * Adds handle bounds to every internal node, as measuring would. Without them `getNodesInside` treats a node
 * as unmeasured (always inside) and edges cannot find their handle positions.
 */
export function giveHandles(store: FlowStore): void {
  for (const node of store.getNodeLookup().values()) {
    const handle = (type: 'source' | 'target', position: Position, x: number, y: number) => ({
      id: null,
      type,
      nodeId: node.id,
      position,
      x,
      y,
      width: 6,
      height: 6,
    });
    node.internals.handleBounds = {
      source: [handle('source', Position.Bottom, 47, 37)],
      target: [handle('target', Position.Top, 47, -3)],
    };
  }
}
