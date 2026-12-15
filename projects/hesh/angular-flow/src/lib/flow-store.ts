import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import {
  ConnectionMode,
  adoptUserNodes,
  addEdge,
  fitViewport,
  getEdgePosition,
  getElementsToRemove,
  getElevatedEdgeZIndex,
  getNodesInside,
  infiniteExtent,
  initialConnection,
  panBy as systemPanBy,
  pointToRendererPoint,
  rendererPointToPoint,
  updateAbsolutePositions,
  updateConnectionLookup,
  updateNodeInternals,
  type Connection,
  type ConnectionLookup,
  type ConnectionState,
  type EdgeChange,
  type EdgeLookup,
  type EdgePosition,
  type InternalNodeUpdate,
  type NodeChange,
  type NodeDragItem,
  type PanZoomInstance,
  type ParentLookup,
  type Rect,
  type Transform,
  type Viewport,
  type XYPosition,
} from '@xyflow/system';

import type { Edge, FitViewOptions, FlowProps, InternalNode, Node } from './types';
import { applyEdgeChanges, applyNodeChanges } from './utils';

/*
 * @xyflow/system reads `process.env.NODE_ENV` for dev warnings. Browser bundles built by the
 * Angular CLI do not define it, so give it a safe value when it is missing.
 */
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const globalScope = globalThis as unknown as { process?: { env?: Record<string, string | undefined> } };
  if (typeof globalScope.process === 'undefined') {
    globalScope.process = { env: { NODE_ENV: 'production' } };
  } else if (!globalScope.process.env) {
    globalScope.process.env = { NODE_ENV: 'production' };
  } else if (globalScope.process.env['NODE_ENV'] === undefined) {
    globalScope.process.env['NODE_ENV'] = 'production';
  }
}

/** The class prefix used by the xyflow CSS: `.xy-flow__node`, `.xy-flow__handle`, ... */
export const LIB = 'xy';

let flowIdCounter = 0;

/** An edge together with its computed coordinates, ready to render. */
export type RenderedEdge = EdgePosition & {
  edge: Edge;
  zIndex: number;
};

/**
 * Internal state of one `<ng-flow>` instance. Provided by `FlowComponent`, so every node, edge,
 * handle and plugin component inside a flow injects the same store.
 */
@Injectable()
export class FlowStore {
  readonly flowId = `ng-flow-${++flowIdCounter}`;

  /** Measuring needs a real DOM, so it is skipped when rendering on the server. */
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /** Set by `FlowComponent` in its constructor. */
  props!: FlowProps;

  readonly nodeLookup = new Map<string, InternalNode>();
  readonly parentLookup: ParentLookup<InternalNode> = new Map();
  readonly edgeLookup: EdgeLookup<Edge> = new Map();
  readonly connectionLookup: ConnectionLookup = new Map();

  /** Viewport transform as [x, y, zoom]. */
  readonly transform = signal<Transform>([0, 0, 1]);
  readonly width = signal(0);
  readonly height = signal(0);
  readonly connection = signal<ConnectionState<InternalNode>>(initialConnection);
  readonly multiSelectionActive = signal(false);
  readonly selectionKeyPressed = signal(false);
  readonly paneDragging = signal(false);
  /** Set to false by the lock button in `<ng-flow-controls>`. */
  readonly interactive = signal(true);

  /** Bumped whenever the lookup maps are mutated outside of `adoptUserNodes`. */
  private readonly internalsVersion = signal(0);

  panZoom: PanZoomInstance | null = null;
  /** True once the pan/zoom behaviour is attached to the DOM. */
  readonly panZoomReady = signal(false);
  domNode: HTMLDivElement | null = null;

  /**
   * Syncs the user's nodes into the internal lookup. A computed with a side effect on plain maps
   * (never on signals): it re-runs only when the nodes input or the adoption options change.
   */
  private readonly adopted = computed(() => {
    const nodes = this.props.nodes();
    const result = adoptUserNodes(nodes, this.nodeLookup, this.parentLookup, {
      nodeOrigin: this.props.nodeOrigin(),
      nodeExtent: this.props.nodeExtent(),
      elevateNodesOnSelect: this.props.elevateNodesOnSelect(),
      checkEquality: true,
    });
    return { nodes, nodesInitialized: result.nodesInitialized };
  });

  private readonly edgesSynced = computed(() => {
    const edges = this.props.edges();
    updateConnectionLookup(this.connectionLookup, this.edgeLookup, edges);
    return edges;
  });

  /** All visible internal nodes, in render order. */
  readonly internalNodes = computed<InternalNode[]>(() => {
    this.adopted();
    this.internalsVersion();
    const nodes: InternalNode[] = [];
    for (const node of this.nodeLookup.values()) {
      if (!node.hidden) nodes.push(node);
    }
    return nodes;
  });

  /** True once every visible node has been measured in the DOM. */
  readonly nodesInitialized = computed(() => {
    const nodes = this.internalNodes();
    return nodes.length > 0 && nodes.every((n) => !!n.measured.width && !!n.measured.height);
  });

  /** Visible edges with their computed source/target coordinates. */
  readonly renderedEdges = computed<RenderedEdge[]>(() => {
    this.internalNodes();
    const edges = this.edgesSynced();
    const connectionMode = this.props.connectionMode();
    const elevateOnSelect = this.props.elevateEdgesOnSelect();
    const result: RenderedEdge[] = [];

    for (const edge of edges) {
      if (edge.hidden) continue;
      const sourceNode = this.nodeLookup.get(edge.source);
      const targetNode = this.nodeLookup.get(edge.target);
      if (!sourceNode || !targetNode || sourceNode.hidden || targetNode.hidden) continue;

      const position = getEdgePosition({
        id: edge.id,
        sourceNode,
        targetNode,
        sourceHandle: edge.sourceHandle ?? null,
        targetHandle: edge.targetHandle ?? null,
        connectionMode,
      });
      if (!position) continue;

      result.push({
        ...position,
        edge,
        zIndex: getElevatedEdgeZIndex({
          selected: edge.selected,
          zIndex: edge.zIndex,
          sourceNode,
          targetNode,
          elevateOnSelect,
        }),
      });
    }
    return result;
  });

  readonly viewport = computed<Viewport>(() => {
    const [x, y, zoom] = this.transform();
    return { x, y, zoom };
  });

  // ---------------------------------------------------------------------------------------------
  // Lookups
  // ---------------------------------------------------------------------------------------------

  /** Returns the node lookup, synced with the current nodes input. */
  getNodeLookup(): Map<string, InternalNode> {
    this.adopted();
    return this.nodeLookup;
  }

  getInternalNode(id: string): InternalNode | undefined {
    return this.getNodeLookup().get(id);
  }

  // ---------------------------------------------------------------------------------------------
  // Changes
  // ---------------------------------------------------------------------------------------------

  triggerNodeChanges(changes: NodeChange<Node>[]): void {
    if (!changes.length) return;
    this.props.nodeChanges.emit(changes);
    this.props.nodes.set(applyNodeChanges(changes, this.props.nodes()));
  }

  triggerEdgeChanges(changes: EdgeChange<Edge>[]): void {
    if (!changes.length) return;
    this.props.edgeChanges.emit(changes);
    this.props.edges.set(applyEdgeChanges(changes, this.props.edges()));
  }

  /** Called with measured DOM nodes. Updates dimensions and handle positions. */
  updateNodeInternals(updates: Map<string, InternalNodeUpdate>): void {
    this.adopted();
    const { changes, updatedInternals } = updateNodeInternals(
      updates,
      this.nodeLookup,
      this.parentLookup,
      this.domNode,
      this.props.nodeOrigin(),
      this.props.nodeExtent(),
    );
    if (!updatedInternals) return;

    updateAbsolutePositions(this.nodeLookup, this.parentLookup, {
      nodeOrigin: this.props.nodeOrigin(),
      nodeExtent: this.props.nodeExtent(),
    });
    this.internalsVersion.update((v) => v + 1);
    this.triggerNodeChanges(changes as NodeChange<Node>[]);
  }

  // ---------------------------------------------------------------------------------------------
  // Measuring nodes
  // ---------------------------------------------------------------------------------------------

  private readonly nodeElements = new Map<string, HTMLDivElement>();
  private readonly pendingUpdates = new Map<string, InternalNodeUpdate>();
  private updateScheduled = false;
  private resizeObserver: ResizeObserver | null = null;

  /** Created lazily so nothing touches `ResizeObserver` during server rendering. */
  private getResizeObserver(): ResizeObserver | null {
    if (!this.resizeObserver && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).getAttribute('data-id');
          if (id) this.queueNodeUpdate(id, entry.target as HTMLDivElement, false);
        }
        this.flushNodeUpdates();
      });
    }
    return this.resizeObserver;
  }

  observeNode(id: string, element: HTMLDivElement): void {
    if (!this.isBrowser) return;
    this.nodeElements.set(id, element);
    this.getResizeObserver()?.observe(element);
  }

  unobserveNode(id: string, element: HTMLDivElement): void {
    if (this.nodeElements.get(id) === element) this.nodeElements.delete(id);
    this.resizeObserver?.unobserve(element);
  }

  /** Re-measures a node on the next frame, e.g. after a handle was added or moved. */
  requestNodeUpdate(id: string): void {
    if (!this.isBrowser) return;
    const element = this.nodeElements.get(id);
    if (!element) return;
    this.queueNodeUpdate(id, element, true);
    if (this.updateScheduled) return;
    this.updateScheduled = true;
    requestAnimationFrame(() => {
      this.updateScheduled = false;
      this.flushNodeUpdates();
    });
  }

  private queueNodeUpdate(id: string, nodeElement: HTMLDivElement, force: boolean): void {
    const existing = this.pendingUpdates.get(id);
    this.pendingUpdates.set(id, { id, nodeElement, force: force || !!existing?.force });
  }

  private flushNodeUpdates(): void {
    if (!this.pendingUpdates.size) return;
    const updates = new Map(this.pendingUpdates);
    this.pendingUpdates.clear();
    this.updateNodeInternals(updates);
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.panZoom?.destroy();
    this.panZoom = null;
  }

  /** Called by XYDrag while nodes are dragged. */
  updateNodePositions(dragItems: Map<string, NodeDragItem | InternalNode>, dragging = false): void {
    const changes: NodeChange<Node>[] = [];
    for (const [id, dragItem] of dragItems) {
      changes.push({ id, type: 'position', position: dragItem.position, dragging });
    }
    this.triggerNodeChanges(changes);
  }

  // ---------------------------------------------------------------------------------------------
  // Selection
  // ---------------------------------------------------------------------------------------------

  /** Selects the given nodes and deselects everything else. */
  selectNodes(ids: string[], { additive = false } = {}): void {
    const selected = new Set(ids);
    const nodeChanges: NodeChange<Node>[] = [];
    for (const node of this.props.nodes()) {
      const shouldSelect = selected.has(node.id) || (additive && !!node.selected);
      if (!!node.selected !== shouldSelect) {
        nodeChanges.push({ id: node.id, type: 'select', selected: shouldSelect });
      }
    }
    this.triggerNodeChanges(nodeChanges);
    if (!additive) this.unselectEdges();
  }

  selectEdges(ids: string[], { additive = false } = {}): void {
    const selected = new Set(ids);
    const edgeChanges: EdgeChange<Edge>[] = [];
    for (const edge of this.props.edges()) {
      const shouldSelect = selected.has(edge.id) || (additive && !!edge.selected);
      if (!!edge.selected !== shouldSelect) {
        edgeChanges.push({ id: edge.id, type: 'select', selected: shouldSelect });
      }
    }
    this.triggerEdgeChanges(edgeChanges);
    if (!additive) this.unselectNodes();
  }

  unselectNodes(nodes: Node[] = this.props.nodes()): void {
    this.triggerNodeChanges(
      nodes.filter((n) => n.selected).map((n) => ({ id: n.id, type: 'select' as const, selected: false })),
    );
  }

  unselectEdges(edges: Edge[] = this.props.edges()): void {
    this.triggerEdgeChanges(
      edges.filter((e) => e.selected).map((e) => ({ id: e.id, type: 'select' as const, selected: false })),
    );
  }

  unselectNodesAndEdges(params?: { nodes?: Node[]; edges?: Edge[] }): void {
    this.unselectNodes(params?.nodes);
    this.unselectEdges(params?.edges);
  }

  /** Click / mousedown on a node: select it, honoring multi-selection. */
  handleNodeSelection(id: string, { toggle = false, multi }: { toggle?: boolean; multi?: boolean } = {}): void {
    if (!this.props.elementsSelectable()) return;
    const node = this.getInternalNode(id);
    if (!node || node.selectable === false) return;
    const multiSelection = multi ?? this.multiSelectionActive();

    if (!node.selected) {
      this.selectNodes([id], { additive: multiSelection });
    } else if (toggle && multiSelection) {
      this.triggerNodeChanges([{ id, type: 'select', selected: false }]);
    }
  }

  handleEdgeSelection(id: string): void {
    if (!this.props.elementsSelectable()) return;
    const edge = this.edgeLookup.get(id);
    if (!edge || edge.selectable === false) return;

    if (!edge.selected) {
      this.selectEdges([id], { additive: this.multiSelectionActive() });
    } else if (this.multiSelectionActive()) {
      this.triggerEdgeChanges([{ id, type: 'select', selected: false }]);
    }
  }

  /** Selects nodes (and edges between them) inside a rectangle given in pane pixels. */
  selectInRect(rect: Rect, additive: boolean): void {
    const inside = getNodesInside(this.getNodeLookup(), rect, this.transform(), false, true);
    const ids = new Set(inside.map((n) => n.id));
    this.selectNodes([...ids], { additive });
    const edgeIds = this.props
      .edges()
      .filter((e) => ids.has(e.source) && ids.has(e.target) && e.selectable !== false)
      .map((e) => e.id);
    // edges are selected additively so the node selection above is kept
    const edgeChanges: EdgeChange<Edge>[] = [];
    const edgeIdSet = new Set(edgeIds);
    for (const edge of this.props.edges()) {
      const shouldSelect = edgeIdSet.has(edge.id) || (additive && !!edge.selected);
      if (!!edge.selected !== shouldSelect) edgeChanges.push({ id: edge.id, type: 'select', selected: shouldSelect });
    }
    this.triggerEdgeChanges(edgeChanges);
  }

  // ---------------------------------------------------------------------------------------------
  // Deleting
  // ---------------------------------------------------------------------------------------------

  /** Deletes the given nodes and edges, plus edges connected to deleted nodes. */
  async deleteElements({
    nodes: nodesToRemove = [],
    edges: edgesToRemove = [],
  }: {
    nodes?: Pick<Node, 'id'>[];
    edges?: Pick<Edge, 'id'>[];
  }): Promise<{ nodes: Node[]; edges: Edge[] }> {
    const { nodes: deletedNodes, edges: deletedEdges } = await getElementsToRemove<Node, Edge>({
      nodesToRemove,
      edgesToRemove,
      nodes: this.props.nodes(),
      edges: this.props.edges(),
    });

    if (deletedEdges.length) {
      this.triggerEdgeChanges(deletedEdges.map((e) => ({ id: e.id, type: 'remove' as const })));
    }
    if (deletedNodes.length) {
      this.triggerNodeChanges(deletedNodes.map((n) => ({ id: n.id, type: 'remove' as const })));
    }
    return { nodes: deletedNodes, edges: deletedEdges };
  }

  deleteSelected(): Promise<{ nodes: Node[]; edges: Edge[] }> {
    return this.deleteElements({
      nodes: this.props.nodes().filter((n) => n.selected),
      edges: this.props.edges().filter((e) => e.selected),
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Connecting
  // ---------------------------------------------------------------------------------------------

  onConnect(connection: Connection): void {
    this.props.connect.emit(connection);
    if (this.props.autoConnect()) {
      const edge = { ...this.props.defaultEdgeOptions(), ...connection } as Edge;
      this.props.edges.set(addEdge(edge, this.props.edges()));
    }
  }

  cancelConnection(): void {
    this.connection.set(initialConnection);
  }

  // ---------------------------------------------------------------------------------------------
  // Viewport
  // ---------------------------------------------------------------------------------------------

  panBy(delta: XYPosition): Promise<boolean> {
    return systemPanBy({
      delta,
      panZoom: this.panZoom,
      transform: this.transform(),
      translateExtent: this.props.translateExtent() ?? infiniteExtent,
      width: this.width(),
      height: this.height(),
    });
  }

  fitView(options?: FitViewOptions): Promise<boolean> {
    if (!this.panZoom) return Promise.resolve(false);
    const lookup = this.getNodeLookup();
    let nodes = lookup;
    if (options?.nodes?.length) {
      const ids = new Set(options.nodes.map((n) => n.id));
      nodes = new Map([...lookup].filter(([id]) => ids.has(id)));
    }
    return fitViewport(
      {
        nodes,
        width: this.width(),
        height: this.height(),
        panZoom: this.panZoom,
        minZoom: this.props.minZoom(),
        maxZoom: this.props.maxZoom(),
      },
      { ...options, nodes: undefined } as Omit<FitViewOptions, 'nodes' | 'includeHiddenNodes'>,
    );
  }

  zoomIn(options?: { duration?: number }): Promise<boolean> {
    return this.panZoom?.scaleBy(1.2, options) ?? Promise.resolve(false);
  }

  zoomOut(options?: { duration?: number }): Promise<boolean> {
    return this.panZoom?.scaleBy(1 / 1.2, options) ?? Promise.resolve(false);
  }

  zoomTo(zoom: number, options?: { duration?: number }): Promise<boolean> {
    return this.panZoom?.scaleTo(zoom, options) ?? Promise.resolve(false);
  }

  setViewport(viewport: Viewport, options?: { duration?: number }): Promise<boolean> {
    return this.panZoom?.setViewport(viewport, options) ?? Promise.resolve(false);
  }

  setCenter(x: number, y: number, options?: { zoom?: number; duration?: number }): Promise<boolean> {
    const zoom = options?.zoom ?? this.props.maxZoom();
    return this.setViewport(
      { x: this.width() / 2 - x * zoom, y: this.height() / 2 - y * zoom, zoom },
      { duration: options?.duration },
    );
  }

  /** Converts a screen position (e.g. `event.clientX/Y`) to a flow position. */
  screenToFlowPosition(position: XYPosition, { snapToGrid = this.props.snapToGrid() } = {}): XYPosition {
    const bounds = this.domNode?.getBoundingClientRect() ?? { left: 0, top: 0 };
    return pointToRendererPoint(
      { x: position.x - bounds.left, y: position.y - bounds.top },
      this.transform(),
      snapToGrid,
      this.props.snapGrid(),
    );
  }

  /** Converts a flow position to a screen position. */
  flowToScreenPosition(position: XYPosition): XYPosition {
    const bounds = this.domNode?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const point = rendererPointToPoint(position, this.transform());
    return { x: point.x + bounds.left, y: point.y + bounds.top };
  }

  /** The connection mode as a value, for handles. */
  connectionMode(): ConnectionMode {
    return this.props.connectionMode();
  }
}
