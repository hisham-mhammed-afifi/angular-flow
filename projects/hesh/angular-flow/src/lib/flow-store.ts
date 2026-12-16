import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal, type TemplateRef } from '@angular/core';
import {
  ConnectionMode,
  adoptUserNodes,
  addEdge,
  calculateNodePosition,
  mergeAriaLabelConfig,
  snapPosition,
  fitViewport,
  getEdgePosition,
  getElementsToRemove,
  getElevatedEdgeZIndex,
  getConnectionLookupKey,
  getConnectionsFromLookup,
  getHostForElement,
  getNodesInside,
  getViewportForBounds,
  handleExpandParent,
  infiniteExtent,
  isEdgeVisible,
  initialConnection,
  panBy as systemPanBy,
  reconnectEdge,
  pointToRendererPoint,
  rendererPointToPoint,
  updateConnectionLookup,
  updateNodeInternals,
  XYHandle,
  type AriaLabelConfig,
  type Connection,
  type ConnectionLookup,
  type ConnectionState,
  type EdgeChange,
  type EdgeLookup,
  type EdgePosition,
  type FitBoundsOptions,
  type HandleType,
  type InternalNodeUpdate,
  type IsValidConnection,
  type NodeConnection,
  type NodeChange,
  type NodeDragItem,
  type PanZoomInstance,
  type ParentLookup,
  type Rect,
  type SetCenterOptions,
  type Transform,
  type ViewportHelperFunctionOptions,
  type Viewport,
  type XYPosition,
  type ZIndexMode,
} from '@xyflow/system';

import { createDetachedProps } from './detached-props';
import type { FlowService } from './flow.service';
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

function sameItems<T>(a: T[], b: T[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** The class prefix used by the xyflow CSS: `.xy-flow__node`, `.xy-flow__handle`, ... */
export const LIB = 'xy';

let flowIdCounter = 0;

/** Something rendered in one of the flow's layers while it is declared somewhere else, e.g. inside a node. */
export interface PortalEntry {
  template: TemplateRef<unknown>;
}
export type PortalLayer = 'viewport' | 'edgeLabels' | 'nodeToolbars';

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

  private readonly propsSignal = signal<FlowProps>(createDetachedProps());

  /**
   * The inputs and outputs of the attached `<ng-flow>`, or plain detached signals while there is none. Reactive:
   * computeds that read it update when a flow attaches or detaches.
   */
  get props(): FlowProps {
    return this.propsSignal();
  }
  set props(value: FlowProps) {
    this.propsSignal.set(value);
  }

  /** True for the store of an `ngFlowProvider`: it outlives the flow and may be reused by one `<ng-flow>`. */
  shared = false;
  /** True while an `<ng-flow>` uses this store. */
  isAttached = false;
  /** The `FlowService` of this store, so a provider and its flow share one instance. */
  service?: FlowService;

  /** Handlers registered with `onViewportChange`. */
  readonly viewportHandlers = new Set<{
    onStart?: (viewport: Viewport) => void;
    onChange?: (viewport: Viewport) => void;
    onEnd?: (viewport: Viewport) => void;
  }>();

  /**
   * Connects an `<ng-flow>` to this store. Nodes and edges that were added while no flow was attached (through a
   * provider) are handed to the flow, unless the flow has its own.
   */
  attach(next: FlowProps): void {
    if (!this.isAttached) {
      const previous = this.propsSignal();
      if (!next.nodes().length && previous.nodes().length) next.nodes.set(previous.nodes());
      if (!next.edges().length && previous.edges().length) next.edges.set(previous.edges());
    }
    this.isAttached = true;
    this.propsSignal.set(next);
  }

  /** Disconnects the flow. The nodes and edges stay, so a provider keeps its state. */
  detach(): void {
    if (!this.isAttached) return;
    const current = this.propsSignal();
    this.isAttached = false;
    this.propsSignal.set(createDetachedProps(current.nodes(), current.edges()));
    this.nodeElements.clear();
    this.forcedIds.clear();
    this.panZoomReady.set(false);
  }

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
  readonly panActivationKeyPressed = signal(false);
  readonly zoomActivationKeyPressed = signal(false);
  /** True while the user drags a selection rectangle. */
  readonly userSelectionActive = signal(false);
  /** True once a selection box was drawn and nodes are selected: shows the draggable selection box. */
  readonly nodesSelectionActive = signal(false);
  /** The handle a click connection started from, see `connectOnClick`. */
  readonly connectionClickStartHandle = signal<{ nodeId: string; id: string | null; type: HandleType } | null>(null);
  /** Set to false by the lock button in `<ng-flow-controls>`. */
  readonly interactive = signal(true);

  /** The aria labels and descriptions: the defaults with the `ariaLabelConfig` input merged over them. */
  readonly ariaLabelConfig = computed<AriaLabelConfig>(() => mergeAriaLabelConfig(this.props.ariaLabelConfig()));
  /** The text of the live region. Set after a node was moved with the keyboard. */
  readonly ariaLiveMessage = signal('');
  /** Ids of the description elements and the live region, unique per flow. */
  readonly a11yIds = {
    nodeDesc: `${this.flowId}-node-desc`,
    edgeDesc: `${this.flowId}-edge-desc`,
    live: `${this.flowId}-aria-live`,
  };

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
  private adoptedZIndexMode?: ZIndexMode;
  private readonly adopted = computed(() => {
    const nodes = this.props.nodes();
    const zIndexMode = this.props.zIndexMode();
    // unchanged nodes are reused, which would keep a z-index computed with the previous mode
    const modeChanged = this.adoptedZIndexMode !== undefined && this.adoptedZIndexMode !== zIndexMode;
    this.adoptedZIndexMode = zIndexMode;
    const result = adoptUserNodes(nodes, this.nodeLookup, this.parentLookup, {
      nodeOrigin: this.props.nodeOrigin(),
      nodeExtent: this.props.nodeExtent(),
      elevateNodesOnSelect: this.props.elevateNodesOnSelect(),
      zIndexMode,
      checkEquality: !modeChanged,
    });
    return { nodes, nodesInitialized: result.nodesInitialized };
  });

  /** The edges, after the connection lookup was synced with them. */
  readonly edgesSynced = computed(() => {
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

  /** Cache of computed edge positions: an edge is only recomputed when it or one of its nodes changed. */
  private readonly edgeCache = new Map<
    string,
    {
      edge: Edge;
      sourceNode: InternalNode;
      targetNode: InternalNode;
      sourceZ: number;
      targetZ: number;
      connectionMode: ConnectionMode;
      elevateOnSelect: boolean;
      zIndexMode: ZIndexMode;
      result: RenderedEdge;
    }
  >();
  /** Counts `getEdgePosition` runs. For tests and benchmarks. */
  edgePositionComputations = 0;

  /**
   * Visible edges with their computed source/target coordinates. Unchanged edges keep the same object, so
   * their wrappers do not update.
   */
  readonly renderedEdges = computed<RenderedEdge[]>(() => {
    this.internalNodes();
    const edges = this.edgesSynced();
    const connectionMode = this.props.connectionMode();
    const elevateOnSelect = this.props.elevateEdgesOnSelect();
    const zIndexMode = this.props.zIndexMode();
    const result: RenderedEdge[] = [];
    const seen = new Set<string>();

    for (const edge of edges) {
      if (edge.hidden) continue;
      const sourceNode = this.nodeLookup.get(edge.source);
      const targetNode = this.nodeLookup.get(edge.target);
      if (!sourceNode || !targetNode || sourceNode.hidden || targetNode.hidden) continue;
      seen.add(edge.id);

      const cached = this.edgeCache.get(edge.id);
      if (
        cached &&
        cached.edge === edge &&
        cached.sourceNode === sourceNode &&
        cached.targetNode === targetNode &&
        cached.sourceZ === sourceNode.internals.z &&
        cached.targetZ === targetNode.internals.z &&
        cached.connectionMode === connectionMode &&
        cached.elevateOnSelect === elevateOnSelect &&
        cached.zIndexMode === zIndexMode
      ) {
        result.push(cached.result);
        continue;
      }

      this.edgePositionComputations++;
      const position = getEdgePosition({
        id: edge.id,
        sourceNode,
        targetNode,
        sourceHandle: edge.sourceHandle ?? null,
        targetHandle: edge.targetHandle ?? null,
        connectionMode,
        onError: (id, message) => this.onError(id, message),
      });
      if (!position) {
        this.edgeCache.delete(edge.id);
        continue;
      }

      const rendered: RenderedEdge = {
        ...position,
        edge,
        zIndex: getElevatedEdgeZIndex({
          selected: edge.selected,
          zIndex: edge.zIndex,
          sourceNode,
          targetNode,
          elevateOnSelect,
          zIndexMode,
        }),
      };
      this.edgeCache.set(edge.id, {
        edge,
        sourceNode,
        targetNode,
        sourceZ: sourceNode.internals.z,
        targetZ: targetNode.internals.z,
        connectionMode,
        elevateOnSelect,
        zIndexMode,
        result: rendered,
      });
      result.push(rendered);
    }
    if (this.edgeCache.size > seen.size) {
      for (const id of this.edgeCache.keys()) if (!seen.has(id)) this.edgeCache.delete(id);
    }
    return result;
  });

  /** The node that has keyboard focus. It stays rendered with `onlyRenderVisibleElements`. */
  readonly focusedNodeId = signal<string | null>(null);

  /** The nodes to render: all of them, or with `onlyRenderVisibleElements` the ones in the viewport. */
  readonly visibleNodes = computed<InternalNode[]>(
    () => {
      const nodes = this.internalNodes();
      if (!this.props.onlyRenderVisibleElements()) return nodes;
      const inside = new Set<InternalNode>(
        getNodesInside(
          this.nodeLookup,
          { x: 0, y: 0, width: this.width(), height: this.height() },
          this.transform(),
          true,
        ) as InternalNode[],
      );
      const focused = this.focusedNodeId();
      return nodes.filter((n) => inside.has(n) || n.id === focused);
    },
    { equal: sameItems },
  );

  /** The edges to render: all of them, or with `onlyRenderVisibleElements` the ones with an end in the viewport. */
  readonly visibleEdges = computed<RenderedEdge[]>(
    () => {
      const edges = this.renderedEdges();
      if (!this.props.onlyRenderVisibleElements()) return edges;
      const width = this.width();
      const height = this.height();
      const transform = this.transform();
      return edges.filter((r) => {
        const sourceNode = this.nodeLookup.get(r.edge.source);
        const targetNode = this.nodeLookup.get(r.edge.target);
        return !!sourceNode && !!targetNode && isEdgeVisible({ sourceNode, targetNode, width, height, transform });
      });
    },
    { equal: sameItems },
  );

  /** Edges by id, with their computed positions. */
  readonly renderedEdgeLookup = computed(() => new Map(this.renderedEdges().map((r) => [r.edge.id, r])));

  /** The number of selected nodes. */
  readonly selectedNodeCount = computed(() => this.internalNodes().filter((n) => n.selected).length);

  /** The selected nodes and edges. Only changes when the set of selected ids changes. */
  readonly selection = computed(
    () => ({
      nodes: this.props.nodes().filter((n) => n.selected),
      edges: this.props.edges().filter((e) => e.selected),
    }),
    {
      equal: (a, b) =>
        a.nodes.length === b.nodes.length &&
        a.edges.length === b.edges.length &&
        a.nodes.every((n, i) => n.id === b.nodes[i].id) &&
        a.edges.every((e, i) => e.id === b.edges[i].id),
    },
  );

  /** Nodes and edges by id. */
  readonly nodesById = computed(() => new Map(this.props.nodes().map((n) => [n.id, n])));
  readonly edgesById = computed(() => new Map(this.props.edges().map((e) => [e.id, e])));

  /** The highest z-index of any node. Layers that must stay above all nodes use `maxNodeZ + 1`. */
  readonly maxNodeZ = computed(() => this.internalNodes().reduce((max, n) => Math.max(max, n.internals.z), 0));

  /** Content registered by `ng-flow-viewport-portal`, edge toolbars / labels and node toolbars. */
  readonly portals: Record<PortalLayer, ReturnType<typeof signal<PortalEntry[]>>> = {
    viewport: signal<PortalEntry[]>([]),
    edgeLabels: signal<PortalEntry[]>([]),
    nodeToolbars: signal<PortalEntry[]>([]),
  };

  /** Adds an entry to a layer. Returns a function that removes it. */
  addPortal(layer: PortalLayer, entry: PortalEntry): () => void {
    this.portals[layer].update((list) => [...list, entry]);
    return () => this.portals[layer].update((list) => list.filter((e) => e !== entry));
  }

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
    const middleware = this.props.nodeChangesMiddleware?.();
    if (middleware && changes.length) changes = middleware(changes);
    if (!changes.length) return;
    this.props.nodeChanges.emit(changes);
    this.props.nodes.set(applyNodeChanges(changes, this.props.nodes()));
  }

  triggerEdgeChanges(changes: EdgeChange<Edge>[]): void {
    const middleware = this.props.edgeChangesMiddleware?.();
    if (middleware && changes.length) changes = middleware(changes);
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
      this.props.zIndexMode(),
    );
    if (!updatedInternals) return;

    this.internalsVersion.update((v) => v + 1);
    this.triggerNodeChanges(changes as NodeChange<Node>[]);
  }

  // ---------------------------------------------------------------------------------------------
  // Measuring nodes
  // ---------------------------------------------------------------------------------------------

  private readonly nodeElements = new Map<string, HTMLDivElement>();
  private readonly pendingUpdates = new Map<string, InternalNodeUpdate>();
  private resizeObserver: ResizeObserver | null = null;

  /** Created lazily so nothing touches `ResizeObserver` during server rendering. */
  private getResizeObserver(): ResizeObserver | null {
    if (!this.resizeObserver && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).getAttribute('data-id');
          if (!id) continue;
          const force = this.forcedIds.delete(id);
          if (!force && this.isUnchanged(id, entry)) continue;
          this.queueNodeUpdate(id, entry.target as HTMLDivElement, force);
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

  /** Ids that must be measured again, including their handles, the next time the observer reports them. */
  private readonly forcedIds = new Set<string>();

  /** The observer reports a size that the node already has, and its handles are known: nothing to measure. */
  private isUnchanged(id: string, entry: ResizeObserverEntry): boolean {
    const node = this.nodeLookup.get(id);
    if (!node?.internals.handleBounds) return false;
    const box = entry.borderBoxSize?.[0];
    if (!box) return false;
    return Math.round(box.inlineSize) === node.measured.width && Math.round(box.blockSize) === node.measured.height;
  }

  /**
   * Re-measures a node, e.g. after a handle was added or moved. Instead of reading the layout right away (which
   * forces a layout), the node is observed again: the browser reports it after the next layout, when the reads are cheap.
   */
  requestNodeUpdate(id: string): void {
    if (!this.isBrowser) return;
    const element = this.nodeElements.get(id);
    const observer = this.getResizeObserver();
    if (!element || !observer) return;
    this.forcedIds.add(id);
    observer.unobserve(element);
    observer.observe(element);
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
    this.cancelDragFrame();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.panZoom?.destroy();
    this.panZoom = null;
    if (!this.shared) this.viewportHandlers.clear();
    this.detach();
  }

  /** The state XYDrag needs. Shared by node drags and the drag of the selection box. */
  dragStoreItems() {
    const props = this.props;
    return {
      nodes: props.nodes(),
      nodeLookup: this.getNodeLookup() as never,
      edges: props.edges(),
      nodeExtent: props.nodeExtent(),
      snapGrid: props.snapGrid(),
      snapToGrid: props.snapToGrid(),
      nodeOrigin: props.nodeOrigin(),
      multiSelectionActive: this.multiSelectionActive(),
      domNode: this.domNode,
      transform: this.transform(),
      autoPanOnNodeDrag: props.autoPanOnNodeDrag(),
      nodesDraggable: props.nodesDraggable(),
      selectNodesOnDrag: true,
      nodeDragThreshold: 1,
      panBy: (delta: XYPosition) => this.panBy(delta),
      unselectNodesAndEdges: (params?: { nodes?: Node[]; edges?: Edge[] }) => this.unselectNodesAndEdges(params),
      updateNodePositions: (dragItems: Map<string, NodeDragItem | InternalNode>, dragging?: boolean) =>
        this.queueNodePositions(dragItems, dragging),
      onError: (id: string, message: string) => this.onError(id, message),
      onNodeDragStart: (event: MouseEvent | TouchEvent, node: Node, nodes: Node[]) =>
        props.nodeDragStart.emit({ event, node, nodes }),
      onNodeDrag: (event: MouseEvent | TouchEvent, node: Node, nodes: Node[]) =>
        props.nodeDrag.emit({ event, node, nodes }),
      onNodeDragStop: (event: MouseEvent | TouchEvent, node: Node, nodes: Node[]) =>
        props.nodeDragStop.emit({ event, node, nodes }),
      onSelectionDragStart: (event: MouseEvent | TouchEvent, nodes: Node[]) =>
        props.selectionDragStart.emit({ event, nodes }),
      onSelectionDrag: (event: MouseEvent | TouchEvent, nodes: Node[]) => props.selectionDrag.emit({ event, nodes }),
      onSelectionDragStop: (event: MouseEvent | TouchEvent, nodes: Node[]) =>
        props.selectionDragStop.emit({ event, nodes }),
    };
  }

  private pendingDragItems: Map<string, NodeDragItem | InternalNode> | null = null;
  private dragFrame = 0;

  /**
   * What XYDrag calls on every pointer move. While dragging, the positions are applied once per animation frame
   * (XYDrag updates the same `dragItems` in place, so the frame sees the latest ones). The end of a drag applies
   * right away, so the final position is never lost.
   */
  queueNodePositions(dragItems: Map<string, NodeDragItem | InternalNode>, dragging = false): void {
    if (!dragging || !this.isBrowser || typeof requestAnimationFrame === 'undefined') {
      this.cancelDragFrame();
      this.updateNodePositions(dragItems, dragging);
      return;
    }
    this.pendingDragItems = dragItems;
    if (this.dragFrame) return;
    this.dragFrame = requestAnimationFrame(() => {
      this.dragFrame = 0;
      const items = this.pendingDragItems;
      this.pendingDragItems = null;
      if (items) this.updateNodePositions(items, true);
    });
  }

  private cancelDragFrame(): void {
    if (this.dragFrame) cancelAnimationFrame(this.dragFrame);
    this.dragFrame = 0;
    this.pendingDragItems = null;
  }

  /** Called by XYDrag while nodes are dragged. */
  updateNodePositions(dragItems: Map<string, NodeDragItem | InternalNode>, dragging = false): void {
    const changes: NodeChange<Node>[] = [];
    const expandChildren: { id: string; parentId: string; rect: Rect }[] = [];
    for (const [id, dragItem] of dragItems) {
      const node = this.nodeLookup.get(id);
      const expand = !!(node?.expandParent && node.parentId);
      // like React Flow: a child that expands its parent cannot go above/left of it, the parent grows instead
      const position = expand
        ? { x: Math.max(0, dragItem.position.x), y: Math.max(0, dragItem.position.y) }
        : dragItem.position;
      changes.push({ id, type: 'position', position, dragging });
      if (expand && node?.parentId) {
        const measured = (dragItem as InternalNode).measured ?? node.measured;
        expandChildren.push({
          id,
          parentId: node.parentId,
          rect: {
            ...dragItem.internals.positionAbsolute,
            width: measured?.width ?? 0,
            height: measured?.height ?? 0,
          },
        });
      }
    }
    if (expandChildren.length) {
      changes.push(
        ...(handleExpandParent(expandChildren, this.nodeLookup, this.parentLookup, this.props.nodeOrigin()) as NodeChange<Node>[]),
      );
    }
    this.triggerNodeChanges(changes);
  }

  /**
   * Moves the selected, draggable nodes by 5px (the snap grid when `snapToGrid` is on) times `factor`.
   * Respects `nodeExtent`, `extent: 'parent'` and `expandParent`. Used by the arrow keys.
   */
  moveSelectedNodes(direction: XYPosition, factor: number): void {
    if (!this.interactive()) return;
    const props = this.props;
    const snap = props.snapToGrid();
    const snapGrid = props.snapGrid();
    const nodesDraggable = props.nodesDraggable();
    const lookup = this.getNodeLookup();
    const updates = new Map<string, InternalNode>();
    const dx = direction.x * (snap ? snapGrid[0] : 5) * factor;
    const dy = direction.y * (snap ? snapGrid[1] : 5) * factor;

    for (const node of lookup.values()) {
      if (!node.selected) continue;
      if (!(node.draggable || (nodesDraggable && typeof node.draggable === 'undefined'))) continue;
      let nextPosition = {
        x: node.internals.positionAbsolute.x + dx,
        y: node.internals.positionAbsolute.y + dy,
      };
      if (snap) nextPosition = snapPosition(nextPosition, snapGrid);
      const { position, positionAbsolute } = calculateNodePosition({
        nodeId: node.id,
        nextPosition,
        nodeLookup: lookup,
        nodeExtent: props.nodeExtent(),
        nodeOrigin: props.nodeOrigin(),
        onError: (id, message) => this.onError(id, message),
      });
      updates.set(node.id, {
        ...node,
        position,
        internals: { ...node.internals, positionAbsolute },
      });
    }
    if (updates.size) this.updateNodePositions(updates);
  }

  /** Announces a keyboard move in the live region, e.g. "Moved selected node right. New position, x: 5, y: 0". */
  announceMove(direction: string, position: XYPosition): void {
    this.ariaLiveMessage.set(
      this.ariaLabelConfig()['node.a11yDescription.ariaLiveMessage']({
        direction,
        x: ~~position.x,
        y: ~~position.y,
      }),
    );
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
  handleNodeSelection(
    id: string,
    { toggle = false, multi, unselect = false }: { toggle?: boolean; multi?: boolean; unselect?: boolean } = {},
  ): void {
    if (!this.props.elementsSelectable()) return;
    const node = this.getInternalNode(id);
    if (!node || node.selectable === false) return;
    const multiSelection = multi ?? this.multiSelectionActive();

    if (!node.selected) {
      if (unselect) return;
      this.nodesSelectionActive.set(false);
      this.selectNodes([id], { additive: multiSelection });
    } else if (unselect || (toggle && multiSelection)) {
      this.nodesSelectionActive.set(false);
      this.triggerNodeChanges([{ id, type: 'select', selected: false }]);
    }
  }

  /** Deselects one edge, e.g. on Escape. */
  unselectEdge(id: string): void {
    const edge = this.props.edges().find((e) => e.id === id);
    if (edge?.selected) this.triggerEdgeChanges([{ id, type: 'select', selected: false }]);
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
  selectInRect(rect: Rect, additive: boolean, partially = false): void {
    const inside = getNodesInside(this.getNodeLookup(), rect, this.transform(), partially, true);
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

  /**
   * Deletes the given nodes and edges, plus edges connected to deleted nodes. The `beforeDelete` input can
   * cancel the deletion or narrow it down. Emits `edgesDelete`, `nodesDelete` and `delete`.
   */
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
      onBeforeDelete: this.props.beforeDelete?.(),
    });

    if (deletedEdges.length) {
      this.triggerEdgeChanges(deletedEdges.map((e) => ({ id: e.id, type: 'remove' as const })));
    }
    if (deletedNodes.length) {
      this.triggerNodeChanges(deletedNodes.map((n) => ({ id: n.id, type: 'remove' as const })));
    }
    if (deletedNodes.length || deletedEdges.length) {
      if (deletedEdges.length) this.props.edgesDelete.emit(deletedEdges);
      if (deletedNodes.length) this.props.nodesDelete.emit(deletedNodes);
      this.props.delete.emit({ nodes: deletedNodes, edges: deletedEdges });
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
      this.props.edges.set(addEdge(edge, this.props.edges(), { onError: (id, msg) => this.onError(id, msg) }));
    }
  }

  /** An edge end was dropped on another handle. With `autoConnect` the edge is updated, like `reconnectEdge`. */
  onReconnect(oldEdge: Edge, newConnection: Connection): void {
    this.props.reconnect.emit({ oldEdge, newConnection });
    if (this.props.autoConnect()) {
      this.props.edges.set(
        reconnectEdge(oldEdge, newConnection, this.props.edges(), { onError: (id, msg) => this.onError(id, msg) }),
      );
    }
  }

  /** Reports a problem, like React Flow's `onError`. */
  onError(id: string, message: string): void {
    this.props.error.emit({ id, message });
  }

  /** Combines the flow's `isValidConnection` with an optional one of the handle. */
  combineValidation(handleValidation?: IsValidConnection<Edge>): IsValidConnection<Edge> | undefined {
    const flowValidation = this.props.isValidConnection();
    if (!handleValidation && !flowValidation) return undefined;
    return (connection) => (flowValidation?.(connection) ?? true) && (handleValidation?.(connection) ?? true);
  }

  /** The parts of `XYHandle.onPointerDown` that are the same for handles and edge anchors. */
  handlePointerDownParams() {
    const props = this.props;
    return {
      connectionMode: props.connectionMode(),
      connectionRadius: props.connectionRadius(),
      domNode: this.domNode,
      nodeLookup: this.getNodeLookup() as never,
      lib: LIB,
      flowId: this.flowId,
      autoPanOnConnect: props.autoPanOnConnect(),
      panBy: (delta: XYPosition) => this.panBy(delta),
      cancelConnection: () => this.cancelConnection(),
      updateConnection: (connection: ConnectionState) => this.connection.set(connection as never),
      getTransform: () => this.transform(),
      getFromHandle: () => {
        const connection = this.connection();
        return connection.inProgress ? connection.fromHandle : null;
      },
    };
  }

  /**
   * Click to connect: the first click on a handle starts, the second one ends the connection.
   * Returns false when the click should be ignored.
   */
  clickConnect(
    event: MouseEvent,
    handle: { nodeId: string; id: string | null; type: HandleType },
    { isConnectableStart, handleValidation }: { isConnectableStart: boolean; handleValidation?: IsValidConnection<Edge> },
  ): void {
    const start = this.connectionClickStartHandle();
    if (!start && !isConnectableStart) return;

    if (!start) {
      this.props.clickConnectStart.emit({
        event,
        params: { nodeId: handle.nodeId, handleId: handle.id, handleType: handle.type },
      });
      this.connectionClickStartHandle.set(handle);
      return;
    }

    const { connection, isValid } = XYHandle.isValid(event, {
      handle,
      connectionMode: this.props.connectionMode(),
      fromNodeId: start.nodeId,
      fromHandleId: start.id || null,
      fromType: start.type,
      isValidConnection: this.combineValidation(handleValidation) as never,
      flowId: this.flowId,
      doc: getHostForElement(event.target),
      lib: LIB,
      nodeLookup: this.getNodeLookup() as never,
    });
    if (isValid && connection) this.onConnect(connection);
    this.endClickConnect(event);
  }

  /** Ends a pending click connection, e.g. when the pane is clicked. */
  endClickConnect(event: MouseEvent): void {
    if (!this.connectionClickStartHandle()) return;
    const connectionState = { ...this.connection(), toPosition: null } as never;
    this.props.clickConnectEnd.emit({ event, connectionState });
    this.connectionClickStartHandle.set(null);
  }

  /** The connections of a node, optionally of one handle type and id. */
  getNodeConnections({
    nodeId,
    type,
    handleId,
  }: {
    nodeId: string;
    type?: HandleType;
    handleId?: string | null;
  }): NodeConnection[] {
    this.edgesSynced();
    return getConnectionsFromLookup(this.connectionLookup, { nodeId, type, handleId });
  }

  /** The key used in `connectionLookup` for a node, handle type and handle id. */
  connectionKey(nodeId: string, type?: HandleType, handleId?: string | null): string {
    return getConnectionLookupKey(nodeId, type, handleId);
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

  zoomIn(options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.panZoom?.scaleBy(1.2, options) ?? Promise.resolve(false);
  }

  zoomOut(options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.panZoom?.scaleBy(1 / 1.2, options) ?? Promise.resolve(false);
  }

  zoomTo(zoom: number, options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.panZoom?.scaleTo(zoom, options) ?? Promise.resolve(false);
  }

  setViewport(viewport: Viewport, options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.panZoom?.setViewport(viewport, options) ?? Promise.resolve(false);
  }

  setCenter(x: number, y: number, options?: SetCenterOptions): Promise<boolean> {
    const zoom = options?.zoom ?? this.props.maxZoom();
    const { zoom: _zoom, ...viewportOptions } = options ?? {};
    void _zoom;
    return this.setViewport({ x: this.width() / 2 - x * zoom, y: this.height() / 2 - y * zoom, zoom }, viewportOptions);
  }

  /** Moves the viewport so that `bounds` (in flow coordinates) fills the pane. */
  fitBounds(bounds: Rect, options: FitBoundsOptions = {}): Promise<boolean> {
    const { padding, ...viewportOptions } = options;
    const viewport = getViewportForBounds(
      bounds,
      this.width(),
      this.height(),
      this.props.minZoom(),
      this.props.maxZoom(),
      padding ?? 0.1,
    );
    return this.setViewport(viewport, viewportOptions);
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
