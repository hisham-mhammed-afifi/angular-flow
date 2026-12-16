import { Injectable, computed, inject } from '@angular/core';
import {
  changeParentNode,
  getNodesBounds,
  getOverlappingArea,
  isRectFullyOverlapped,
  isRectObject,
  nodeToRect,
  type FitBoundsOptions,
  type HandleType,
  type NodeConnection,
  type Rect,
  type SetCenterOptions,
  type Viewport,
  type ViewportHelperFunctionOptions,
  type XYPosition,
} from '@xyflow/system';

import { FlowStore } from './flow-store';
import type { Edge, FitViewOptions, FlowJsonObject, InternalNode, Node } from './types';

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
  /** True once the `<ng-flow>` is rendered and has taken over the nodes and edges. `withHistory` waits for it. */
  readonly ready = computed(() => this.store.panZoomReady());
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

  updateEdge(
    id: string,
    update: Partial<Edge> | ((edge: Edge) => Partial<Edge>),
    { replace = false } = {},
  ): void {
    this.setEdges((edges) =>
      edges.map((edge) => {
        if (edge.id !== id) return edge;
        const next = typeof update === 'function' ? update(edge) : update;
        return replace ? ({ ...next, id } as Edge) : { ...edge, ...next };
      }),
    );
  }

  updateEdgeData(
    id: string,
    data: Record<string, unknown> | ((edge: Edge) => Record<string, unknown>),
    { replace = false } = {},
  ): void {
    this.updateEdge(id, (edge) => {
      const next = typeof data === 'function' ? data(edge) : data;
      return { data: replace ? next : { ...edge.data, ...next } };
    });
  }

  /** Moves a node into another parent (or out of its parent with `null`) and keeps it where it is on screen. */
  changeParent(nodeId: string, parentId: string | null): void {
    this.store.getNodeLookup();
    changeParentNode(nodeId, this.store.nodeLookup, parentId, this.store.props.nodeOrigin(), (change) => {
      this.updateNode(change.nodeId, {
        parentId: change.parentId ?? undefined,
        position: { x: change.x, y: change.y },
      });
    });
  }

  /** Same as `changeParent`, the name used in the React Flow 13 docs. */
  changeParentNode(nodeId: string, parentId: string | null): void {
    this.changeParent(nodeId, parentId);
  }

  /** The nodes, edges and viewport as a plain object, for saving and restoring a flow. */
  toObject(): FlowJsonObject {
    return {
      nodes: this.store.props.nodes().map((n) => ({ ...n })),
      edges: this.store.props.edges().map((e) => ({ ...e })),
      viewport: this.store.viewport(),
    };
  }

  /** The absolute rectangle of a node (or a user node object that is not in the flow). */
  private getNodeRect(node: Node | { id: string }): Rect | null {
    const nodeOrigin = this.store.props.nodeOrigin();
    const internal = this.store.getNodeLookup().get(node.id);
    if (internal) return nodeToRect(internal, nodeOrigin);
    return 'position' in node ? nodeToRect(node as Node, nodeOrigin) : null;
  }

  /**
   * The nodes that intersect a node or a rectangle. With `partially` (default) touching is enough, otherwise one
   * of the two must contain the other completely. `nodes` limits the search.
   */
  getIntersectingNodes(nodeOrRect: Node | { id: string } | Rect, partially = true, nodes?: Node[]): Node[] {
    const isRect = isRectObject(nodeOrRect);
    const rect = isRect ? nodeOrRect : this.getNodeRect(nodeOrRect);
    if (!rect) return [];
    const nodeOrigin = this.store.props.nodeOrigin();
    const lookup = this.store.getNodeLookup();

    return (nodes ?? this.store.props.nodes()).filter((n) => {
      const internal = lookup.get(n.id);
      if (internal && !isRect && (n.id === (nodeOrRect as { id: string }).id || !internal.internals.positionAbsolute)) {
        return false;
      }
      const current = nodeToRect(nodes ? n : (internal ?? n), nodeOrigin);
      const overlap = getOverlappingArea(current, rect);
      return (partially && overlap > 0) || isRectFullyOverlapped(overlap, current) || isRectFullyOverlapped(overlap, rect);
    });
  }

  /** True when a node or rectangle intersects `area`. See `getIntersectingNodes` for `partially`. */
  isNodeIntersecting(nodeOrRect: Node | { id: string } | Rect, area: Rect, partially = true): boolean {
    const rect = isRectObject(nodeOrRect) ? nodeOrRect : this.getNodeRect(nodeOrRect);
    if (!rect) return false;
    const overlap = getOverlappingArea(rect, area);
    return (partially && overlap > 0) || isRectFullyOverlapped(overlap, area) || isRectFullyOverlapped(overlap, rect);
  }

  /** The bounding rectangle of nodes (or node ids), in flow coordinates. */
  getNodesBounds(nodes: (Node | InternalNode | string)[]): Rect {
    return getNodesBounds(nodes, { nodeLookup: this.store.getNodeLookup(), nodeOrigin: this.store.props.nodeOrigin() });
  }

  /** Deletes nodes and edges. Edges connected to deleted nodes are deleted too. */
  deleteElements(params: { nodes?: Pick<Node, 'id'>[]; edges?: Pick<Edge, 'id'>[] }) {
    return this.store.deleteElements(params);
  }

  fitView(options?: FitViewOptions): Promise<boolean> {
    return this.store.fitView(options);
  }

  zoomIn(options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.store.zoomIn(options);
  }

  zoomOut(options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.store.zoomOut(options);
  }

  zoomTo(zoom: number, options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.store.zoomTo(zoom, options);
  }

  getZoom(): number {
    return this.store.transform()[2];
  }

  getViewport(): Viewport {
    return this.store.viewport();
  }

  setViewport(viewport: Viewport, options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.store.setViewport(viewport, options);
  }

  setCenter(x: number, y: number, options?: SetCenterOptions): Promise<boolean> {
    return this.store.setCenter(x, y, options);
  }

  /** Moves the viewport so that a rectangle (in flow coordinates) fills the pane. */
  fitBounds(bounds: Rect, options?: FitBoundsOptions): Promise<boolean> {
    return this.store.fitBounds(bounds, options);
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

/**
 * Provider factory for `FlowService`: one instance per store, so a flow and the `ngFlowProvider` around it share it.
 * @internal
 */
export function flowServiceFactory(): FlowService {
  const store = inject(FlowStore);
  return (store.service ??= new FlowService());
}
