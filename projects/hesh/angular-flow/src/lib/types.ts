import type { InputSignal, ModelSignal, OutputEmitterRef, Signal, TemplateRef, Type } from '@angular/core';
import type {
  AriaLabelConfig,
  Connection,
  ConnectionLineType,
  ConnectionMode,
  CoordinateExtent,
  ZIndexMode,
  EdgeBase,
  EdgeChange,
  ConnectionInProgress,
  FinalConnectionState,
  FitViewOptionsBase,
  HandleType,
  InternalNodeBase,
  IsValidConnection,
  NodeBase,
  NodeChange,
  NodeOrigin,
  OnBeforeDeleteBase,
  OnConnectStartParams,
  Position,
  SelectionMode,
  SnapGrid,
  Viewport,
} from '@xyflow/system';

/** The props every template node type receives, the same ones component node types may declare as inputs. */
export interface NodeTemplateProps {
  id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  type: string;
  selected: boolean;
  dragging: boolean;
  draggable: boolean;
  selectable: boolean;
  deletable: boolean;
  isConnectable: boolean;
  positionAbsoluteX: number;
  positionAbsoluteY: number;
  width: number | undefined;
  height: number | undefined;
  sourcePosition: Position;
  targetPosition: Position;
  zIndex: number;
  parentId: string | undefined;
  dragHandle: string | undefined;
}

/** The context of an `<ng-template ngFlowNodeType="..." let-node>`. */
export interface NodeTemplateContext {
  $implicit: NodeTemplateProps;
}

/** The props every template edge type receives, the same ones component edge types may declare as inputs. */
export interface EdgeTemplateProps {
  id: string;
  type: string;
  source: string;
  target: string;
  sourceHandleId: string | null;
  targetHandleId: string | null;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
  selected: boolean;
  animated: boolean;
  label: string | undefined;
  labelStyle: Record<string, string | number> | undefined;
  labelShowBg: boolean | undefined;
  labelBgStyle: Record<string, string | number> | undefined;
  labelBgPadding: [number, number] | undefined;
  labelBgBorderRadius: number | undefined;
  pathOptions: EdgePathOptions | undefined;
  markerStart: string | undefined;
  markerEnd: string | undefined;
  style: Record<string, string | number> | undefined;
  interactionWidth: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  selectable: boolean;
  deletable: boolean;
}

/** The context of an `<ng-template ngFlowEdgeType="..." let-edge>`. */
export interface EdgeTemplateContext {
  $implicit: EdgeTemplateProps;
}

/** What `FlowService.toObject()` returns: everything needed to save and restore a flow. */
export interface FlowJsonObject {
  nodes: Node[];
  edges: Edge[];
  viewport: Viewport;
}

/** Receives the changes before they are emitted and applied. Return the changes that should go ahead. */
export type NodeChangesMiddleware = (changes: NodeChange<Node>[]) => NodeChange<Node>[];
export type EdgeChangesMiddleware = (changes: EdgeChange<Edge>[]) => EdgeChange<Edge>[];

/** Extra attributes set on the wrapper of a node or edge. `id`, `style`, `class`, `role`, `aria-label`, `tabindex` and `on*` handlers are ignored. */
export type DomAttributes = Record<string, string | number | boolean | null | undefined>;

/** A node in the flow. Same shape as a React Flow node. */
export type Node<
  NodeData extends Record<string, unknown> = Record<string, unknown>,
  NodeType extends string | undefined = string | undefined,
> = NodeBase<NodeData, NodeType> & {
  /** Extra CSS class(es) for the node wrapper. */
  class?: string;
  /** Inline styles for the node wrapper. */
  style?: Record<string, string | number>;
  /** Whether the node can be focused with the keyboard. Overrides `nodesFocusable`. */
  focusable?: boolean;
  /** The ARIA role of the node wrapper. Default `group` for focusable nodes. */
  ariaRole?: string;
  /** Extra attributes for the node wrapper, e.g. `{ 'data-foo': 'bar' }`. */
  domAttributes?: DomAttributes;
};

/** Options passed to the path function of the built-in edges. */
export interface EdgePathOptions {
  /** Bezier curvature. Default 0.25. */
  curvature?: number;
  /** Distance of the step edge from the node. Default 20. */
  offset?: number;
  /** Corner radius of the smoothstep edge. Default 5. */
  borderRadius?: number;
  /** Where the step edge turns, 0 to 1. Default 0.5. */
  stepPosition?: number;
}

/** An edge in the flow. Same shape as a React Flow edge. */
export type Edge<
  EdgeData extends Record<string, unknown> = Record<string, unknown>,
  EdgeType extends string | undefined = string | undefined,
> = EdgeBase<EdgeData, EdgeType> & {
  label?: string;
  class?: string;
  style?: Record<string, string | number>;
  /** Styles of the label text. */
  labelStyle?: Record<string, string | number>;
  /** Show a background behind the label. Default `true`. */
  labelShowBg?: boolean;
  /** Styles of the label background. SVG keys (`fill`, `stroke`) are mapped to CSS. */
  labelBgStyle?: Record<string, string | number>;
  /** Horizontal and vertical padding of the label background, in pixels. Default `[4, 2]`. */
  labelBgPadding?: [number, number];
  labelBgBorderRadius?: number;
  /** Options of the path function: `curvature` (bezier), `offset`, `borderRadius`, `stepPosition` (step edges). */
  pathOptions?: EdgePathOptions;
  /** Whether the edge ends can be dragged to other handles. Overrides `edgesReconnectable`. */
  reconnectable?: boolean | 'source' | 'target';
  /** Whether the edge can be focused with the keyboard. Overrides `edgesFocusable`. */
  focusable?: boolean;
  /** The ARIA role of the edge. Default `group` for focusable edges, `img` otherwise. */
  ariaRole?: string;
  /** Extra attributes for the edge element. */
  domAttributes?: DomAttributes;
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

export interface ReconnectEvent {
  oldEdge: Edge;
  newConnection: Connection;
}

export interface ReconnectStartEvent {
  event: MouseEvent | TouchEvent;
  edge: Edge;
  handleType: HandleType;
}

export interface ReconnectEndEvent {
  event: MouseEvent | TouchEvent;
  edge: Edge;
  handleType: HandleType;
  connectionState: FinalConnectionState<InternalNode>;
}

export interface SelectionDragEvent {
  event: MouseEvent | TouchEvent;
  nodes: Node[];
}

export interface SelectionContextMenuEvent {
  event: MouseEvent;
  nodes: Node[];
}

export interface SelectionChangeEvent {
  nodes: Node[];
  edges: Edge[];
}

export interface ClickConnectStartEvent {
  event: MouseEvent;
  params: { nodeId: string; handleId: string | null; handleType: HandleType };
}

export interface ClickConnectEndEvent {
  event: MouseEvent;
  connectionState: FinalConnectionState<InternalNode>;
}

export interface FlowErrorEvent {
  id: string;
  message: string;
}

/** Called before elements are deleted. Return `false` to cancel, or the subset that may be deleted. */
export type BeforeDelete = OnBeforeDeleteBase<Node, Edge>;

/** What a `ngFlowConnectionLine` template receives as its implicit context. */
export interface ConnectionLineTemplateContext {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromPosition: Position;
  toPosition: Position;
  fromNode: InternalNode;
  fromHandle: ConnectionInProgress['fromHandle'];
  toNode: InternalNode | null;
  toHandle: ConnectionInProgress['fromHandle'] | null;
  connectionStatus: 'valid' | 'invalid' | null;
  connectionLineType: ConnectionLineType;
  connectionLineStyle: Record<string, string | number> | undefined;
  pointer: { x: number; y: number };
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
  edgeLabelsAboveNodes: Signal<boolean>;
  minZoom: Signal<number>;
  maxZoom: Signal<number>;
  snapToGrid: Signal<boolean>;
  snapGrid: InputSignal<SnapGrid>;
  nodesDraggable: Signal<boolean>;
  nodesFocusable: Signal<boolean>;
  edgesFocusable: Signal<boolean>;
  autoPanOnNodeFocus: Signal<boolean>;
  disableKeyboardA11y: Signal<boolean>;
  ariaLabelConfig: Signal<Partial<AriaLabelConfig> | undefined>;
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
  zIndexMode: Signal<ZIndexMode>;
  elevateEdgesOnSelect: Signal<boolean>;
  onlyRenderVisibleElements: Signal<boolean>;
  multiSelectionKeyCode: Signal<string | string[] | null>;
  autoPanOnNodeDrag: Signal<boolean>;
  autoPanOnConnect: Signal<boolean>;
  edgesReconnectable: Signal<boolean>;
  reconnectRadius: Signal<number>;
  connectOnClick: Signal<boolean>;
  selectionMode: Signal<SelectionMode | `${SelectionMode}`>;
  selectionOnDrag: Signal<boolean>;
  autoPanOnSelection: Signal<boolean>;
  panOnDrag: Signal<boolean | number[]>;
  connectionLineStyle: Signal<Record<string, string | number> | undefined>;
  connectionLineContainerStyle: Signal<Record<string, string | number> | undefined>;
  connectionLineTemplate: Signal<TemplateRef<{ $implicit: ConnectionLineTemplateContext }> | undefined>;
  beforeDelete: Signal<BeforeDelete | undefined>;
  nodeChangesMiddleware: Signal<NodeChangesMiddleware | undefined>;
  edgeChangesMiddleware: Signal<EdgeChangesMiddleware | undefined>;
  /** Template node types found in the content of `<ng-flow>`, by type name. */
  nodeTemplates: Signal<Map<string, TemplateRef<NodeTemplateContext>>>;
  /** Template edge types found in the content of `<ng-flow>`, by type name. */
  edgeTemplates: Signal<Map<string, TemplateRef<EdgeTemplateContext>>>;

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
  edgeDoubleClick: OutputEmitterRef<EdgeMouseEvent>;
  edgeContextMenu: OutputEmitterRef<EdgeMouseEvent>;
  edgeMouseEnter: OutputEmitterRef<EdgeMouseEvent>;
  edgeMouseMove: OutputEmitterRef<EdgeMouseEvent>;
  edgeMouseLeave: OutputEmitterRef<EdgeMouseEvent>;
  nodeMouseEnter: OutputEmitterRef<NodeMouseEvent>;
  nodeMouseMove: OutputEmitterRef<NodeMouseEvent>;
  nodeMouseLeave: OutputEmitterRef<NodeMouseEvent>;
  nodeContextMenu: OutputEmitterRef<NodeMouseEvent>;
  reconnect: OutputEmitterRef<ReconnectEvent>;
  reconnectStart: OutputEmitterRef<ReconnectStartEvent>;
  reconnectEnd: OutputEmitterRef<ReconnectEndEvent>;
  clickConnectStart: OutputEmitterRef<ClickConnectStartEvent>;
  clickConnectEnd: OutputEmitterRef<ClickConnectEndEvent>;
  selectionDragStart: OutputEmitterRef<SelectionDragEvent>;
  selectionDrag: OutputEmitterRef<SelectionDragEvent>;
  selectionDragStop: OutputEmitterRef<SelectionDragEvent>;
  selectionContextMenu: OutputEmitterRef<SelectionContextMenuEvent>;
  nodesDelete: OutputEmitterRef<Node[]>;
  edgesDelete: OutputEmitterRef<Edge[]>;
  delete: OutputEmitterRef<DeleteEvent>;
  error: OutputEmitterRef<FlowErrorEvent>;
}

/** Handle type re-export for convenience. */
export type { HandleType };
