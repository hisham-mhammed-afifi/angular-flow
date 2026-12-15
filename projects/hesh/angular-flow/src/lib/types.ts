import type { InputSignal, ModelSignal, OutputEmitterRef, Signal, Type } from '@angular/core';
import type {
  Connection,
  ConnectionLineType,
  ConnectionMode,
  CoordinateExtent,
  EdgeBase,
  EdgeChange,
  FinalConnectionState,
  FitViewOptionsBase,
  HandleType,
  InternalNodeBase,
  IsValidConnection,
  NodeBase,
  NodeChange,
  NodeOrigin,
  OnConnectStartParams,
  SnapGrid,
  Viewport,
} from '@xyflow/system';

/** A node in the flow. Same shape as a React Flow node. */
export type Node<
  NodeData extends Record<string, unknown> = Record<string, unknown>,
  NodeType extends string | undefined = string | undefined,
> = NodeBase<NodeData, NodeType> & {
  /** Extra CSS class(es) for the node wrapper. */
  class?: string;
  /** Inline styles for the node wrapper. */
  style?: Record<string, string | number>;
};

/** An edge in the flow. Same shape as a React Flow edge. */
export type Edge<
  EdgeData extends Record<string, unknown> = Record<string, unknown>,
  EdgeType extends string | undefined = string | undefined,
> = EdgeBase<EdgeData, EdgeType> & {
  label?: string;
  class?: string;
  style?: Record<string, string | number>;
};

export type InternalNode<NodeType extends Node = Node> = InternalNodeBase<NodeType>;

/** Map of node type name to the Angular component that renders it. */
export type NodeTypes = Record<string, Type<unknown>>;
/** Map of edge type name to the Angular component that renders it. */
export type EdgeTypes = Record<string, Type<unknown>>;

export type DefaultEdgeOptions = Partial<Omit<Edge, 'id' | 'source' | 'target' | 'sourceHandle' | 'targetHandle'>>;

export type FitViewOptions = FitViewOptionsBase<Node>;

export type ColorMode = 'light' | 'dark' | 'system';

export interface NodeMouseEvent {
  event: MouseEvent;
  node: Node;
}

export interface EdgeMouseEvent {
  event: MouseEvent;
  edge: Edge;
}

export interface NodeDragEvent {
  event: MouseEvent | TouchEvent;
  node: Node;
  nodes: Node[];
}

export interface ConnectStartEvent {
  event: MouseEvent | TouchEvent;
  params: OnConnectStartParams;
}

export interface ConnectEndEvent {
  event: MouseEvent | TouchEvent;
  connectionState: FinalConnectionState<InternalNode>;
}

export interface DeleteEvent {
  nodes: Node[];
  edges: Edge[];
}

export interface ViewportEvent {
  event: MouseEvent | TouchEvent | null;
  viewport: Viewport;
}

/**
 * The inputs and outputs of `<ng-flow>` that the internal store reads.
 * Implemented by `FlowComponent`.
 * @internal
 */
export interface FlowProps {
  nodes: ModelSignal<Node[]>;
  edges: ModelSignal<Edge[]>;
  nodeTypes: InputSignal<NodeTypes>;
  edgeTypes: InputSignal<EdgeTypes>;
  defaultEdgeOptions: InputSignal<DefaultEdgeOptions | undefined>;
  minZoom: Signal<number>;
  maxZoom: Signal<number>;
  snapToGrid: Signal<boolean>;
  snapGrid: InputSignal<SnapGrid>;
  nodesDraggable: Signal<boolean>;
  nodesConnectable: Signal<boolean>;
  elementsSelectable: Signal<boolean>;
  connectionMode: InputSignal<ConnectionMode>;
  connectionLineType: InputSignal<ConnectionLineType>;
  connectionRadius: Signal<number>;
  isValidConnection: InputSignal<IsValidConnection<Edge> | undefined>;
  autoConnect: Signal<boolean>;
  nodeOrigin: InputSignal<NodeOrigin>;
  nodeExtent: InputSignal<CoordinateExtent>;
  translateExtent: InputSignal<CoordinateExtent>;
  elevateNodesOnSelect: Signal<boolean>;
  elevateEdgesOnSelect: Signal<boolean>;
  multiSelectionKeyCode: Signal<string | string[] | null>;
  autoPanOnNodeDrag: Signal<boolean>;
  autoPanOnConnect: Signal<boolean>;

  nodeChanges: OutputEmitterRef<NodeChange<Node>[]>;
  edgeChanges: OutputEmitterRef<EdgeChange<Edge>[]>;
  connect: OutputEmitterRef<Connection>;
  connectStart: OutputEmitterRef<ConnectStartEvent>;
  connectEnd: OutputEmitterRef<ConnectEndEvent>;
  nodeClick: OutputEmitterRef<NodeMouseEvent>;
  nodeDoubleClick: OutputEmitterRef<NodeMouseEvent>;
  nodeDragStart: OutputEmitterRef<NodeDragEvent>;
  nodeDrag: OutputEmitterRef<NodeDragEvent>;
  nodeDragStop: OutputEmitterRef<NodeDragEvent>;
  edgeClick: OutputEmitterRef<EdgeMouseEvent>;
}

/** Handle type re-export for convenience. */
export type { HandleType };
