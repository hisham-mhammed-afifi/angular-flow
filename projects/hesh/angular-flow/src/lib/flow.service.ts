import { Injectable, computed, inject } from '@angular/core';
import type { HandleType, NodeConnection, Viewport, XYPosition } from '@xyflow/system';

import { FlowStore } from './flow-store';
import type { Edge, FitViewOptions, InternalNode, Node } from './types';

type Updater<T> = T | ((current: T) => T);

/**
 * The public API of one flow, like React Flow's `useReactFlow()`.
 *
 * Inject it in any component rendered inside `<ng-flow>` (custom nodes, edges, panels), or get it
 * from the flow's `(init)` output or from the `FlowComponent` instance via `viewChild`.
 */
@Injectable()
export class FlowService {
  private readonly store = inject(FlowStore);

  /** The current nodes. */
  readonly nodes = computed(() => this.store.props.nodes());
  /** The current edges. */
  readonly edges = computed(() => this.store.props.edges());
  /** The current viewport `{ x, y, zoom }`. */
  readonly viewport = this.store.viewport;
  /** The connection the user is currently dragging, if any. */
  readonly connection = this.store.connection.asReadonly();
  /** True once all nodes were measured. */
  readonly nodesInitialized = this.store.nodesInitialized;

  getNodes(): Node[] {
    return this.store.props.nodes();
  }

  getNode(id: string): Node | undefined {
    return this.store.props.nodes().find((n) => n.id === id);
  }

  /** The node with its measured size and absolute position. */
  getInternalNode(id: string): InternalNode | undefined {
    return this.store.getInternalNode(id);
  }

  getEdges(): Edge[] {
    return this.store.props.edges();
  }

  getEdge(id: string): Edge | undefined {
    return this.store.props.edges().find((e) => e.id === id);
  }

  setNodes(nodes: Updater<Node[]>): void {
    const current = this.store.props.nodes();
    this.store.props.nodes.set(typeof nodes === 'function' ? nodes(current) : nodes);
  }

  setEdges(edges: Updater<Edge[]>): void {
    const current = this.store.props.edges();
    this.store.props.edges.set(typeof edges === 'function' ? edges(current) : edges);
  }

  addNodes(nodes: Node | Node[]): void {
    const list = Array.isArray(nodes) ? nodes : [nodes];
    this.store.triggerNodeChanges(list.map((item) => ({ type: 'add' as const, id: item.id, item })));
  }

  addEdges(edges: Edge | Edge[]): void {
    const list = Array.isArray(edges) ? edges : [edges];
    this.store.triggerEdgeChanges(list.map((item) => ({ type: 'add' as const, id: item.id, item })));
  }

  updateNode(id: string, update: Partial<Node> | ((node: Node) => Partial<Node>), { replace = false } = {}): void {
    this.setNodes((nodes) =>
      nodes.map((node) => {
        if (node.id !== id) return node;
        const next = typeof update === 'function' ? update(node) : update;
        return replace ? ({ ...next, id } as Node) : { ...node, ...next };
      }),
    );
  }

  updateNodeData(
    id: string,
    data: Record<string, unknown> | ((node: Node) => Record<string, unknown>),
    { replace = false } = {},
  ): void {
    this.updateNode(id, (node) => {
      const next = typeof data === 'function' ? data(node) : data;
      return { data: replace ? next : { ...node.data, ...next } };
    });
  }

  updateEdge(id: string, update: Partial<Edge> | ((edge: Edge) => Partial<Edge>)): void {
    this.setEdges((edges) =>
      edges.map((edge) => (edge.id === id ? { ...edge, ...(typeof update === 'function' ? update(edge) : update) } : edge)),
    );
  }

  /** Deletes nodes and edges. Edges connected to deleted nodes are deleted too. */
  deleteElements(params: { nodes?: Pick<Node, 'id'>[]; edges?: Pick<Edge, 'id'>[] }) {
    return this.store.deleteElements(params);
  }

  fitView(options?: FitViewOptions): Promise<boolean> {
    return this.store.fitView(options);
  }

  zoomIn(options?: { duration?: number }): Promise<boolean> {
    return this.store.zoomIn(options);
  }

  zoomOut(options?: { duration?: number }): Promise<boolean> {
    return this.store.zoomOut(options);
  }

  zoomTo(zoom: number, options?: { duration?: number }): Promise<boolean> {
    return this.store.zoomTo(zoom, options);
  }

  getZoom(): number {
    return this.store.transform()[2];
  }

  getViewport(): Viewport {
    return this.store.viewport();
  }

  setViewport(viewport: Viewport, options?: { duration?: number }): Promise<boolean> {
    return this.store.setViewport(viewport, options);
  }

  setCenter(x: number, y: number, options?: { zoom?: number; duration?: number }): Promise<boolean> {
    return this.store.setCenter(x, y, options);
  }

  /** Converts screen coordinates (e.g. from a drop event) to flow coordinates. */
  screenToFlowPosition(position: XYPosition, options?: { snapToGrid?: boolean }): XYPosition {
    return this.store.screenToFlowPosition(position, options);
  }

  flowToScreenPosition(position: XYPosition): XYPosition {
    return this.store.flowToScreenPosition(position);
  }

  /** The connections of a node, optionally only of one handle type and handle id. */
  getNodeConnections(params: { nodeId: string; type?: HandleType; handleId?: string | null }): NodeConnection[] {
    return this.store.getNodeConnections(params);
  }

  /** Re-measures nodes, e.g. after handles were added dynamically. */
  updateNodeInternals(ids: string | string[]): void {
    for (const id of Array.isArray(ids) ? ids : [ids]) this.store.requestNodeUpdate(id);
  }
}
