/*
 * Public API of @heshorg/angular-flow
 */

// main component and API
export { FlowComponent } from './lib/flow.component';
export { FlowService } from './lib/flow.service';
export { NodeContext } from './lib/node-context';
export { injectNodeConnections, type InjectNodeConnectionsOptions } from './lib/node-connections';
export { ConnectionLineTemplateDirective } from './lib/connection-line.component';
export { FlowProviderDirective } from './lib/flow-provider.directive';
export { NodeTypeTemplateDirective, EdgeTypeTemplateDirective } from './lib/type-templates';
export {
  injectNodes,
  injectEdges,
  injectNode,
  injectEdge,
  injectInternalNode,
  injectNodesData,
  injectConnection,
  injectViewport,
  injectNodesInitialized,
  injectKeyPress,
  onSelectionChange,
  onViewportChange,
  type MaybeSignal,
  type NodeData,
  type InjectKeyPressOptions,
  type ViewportChangeHandlers,
} from './lib/hooks';

// nodes, handles, edges
export { HandleComponent } from './lib/handle.component';
export {
  DefaultNodeComponent,
  InputNodeComponent,
  OutputNodeComponent,
  GroupNodeComponent,
} from './lib/nodes/default-nodes';
export {
  BaseEdgeComponent,
  EdgeLabelComponent,
  edgeLabelBgCss,
  edgeLabelTextCss,
  edgeLabelBoxStyle,
} from './lib/edges/base-edge.component';
export { EdgeTextComponent } from './lib/edges/edge-text.component';
export { SimpleBezierEdgeComponent, getSimpleBezierPath, type GetSimpleBezierPathParams } from './lib/edges/simple-bezier';
export { EdgeContext } from './lib/edge-context';
export {
  EdgeInputs,
  BezierEdgeComponent,
  StraightEdgeComponent,
  StepEdgeComponent,
  SmoothStepEdgeComponent,
} from './lib/edges/builtin-edges';

// plugins and additional components
export {
  BackgroundComponent,
  ControlsComponent,
  ControlButtonComponent,
  MiniMapComponent,
  MiniMapNodeTemplateDirective,
  PanelComponent,
  getBackgroundPattern,
  type BackgroundVariant,
  type BackgroundPattern,
  type MiniMapNodeTemplateContext,
  type MiniMapClickEvent,
  type MiniMapNodeClickEvent,
} from './lib/components/plugins';
export {
  NodeResizerComponent,
  NodeResizeControlComponent,
  getResizeChanges,
  type ResizeVariant,
  type ResizeEvent,
  type ResizeEventWithDirection,
} from './lib/components/node-resizer';
export { NodeToolbarComponent, getNodeToolbarState, type NodeToolbarState } from './lib/components/node-toolbar';
export { EdgeToolbarComponent } from './lib/components/edge-toolbar';
export { ViewportPortalComponent } from './lib/components/viewport-portal';

// types
export type {
  Node,
  Edge,
  InternalNode,
  NodeTypes,
  EdgeTypes,
  DefaultEdgeOptions,
  FitViewOptions,
  EdgePathOptions,
  ColorMode,
  NodeMouseEvent,
  EdgeMouseEvent,
  NodeDragEvent,
  ConnectStartEvent,
  ConnectEndEvent,
  DeleteEvent,
  ViewportEvent,
  ReconnectEvent,
  ReconnectStartEvent,
  ReconnectEndEvent,
  SelectionDragEvent,
  SelectionContextMenuEvent,
  SelectionChangeEvent,
  ClickConnectStartEvent,
  ClickConnectEndEvent,
  FlowErrorEvent,
  BeforeDelete,
  ConnectionLineTemplateContext,
  NodeTemplateContext,
  NodeTemplateProps,
  EdgeTemplateContext,
  EdgeTemplateProps,
  FlowJsonObject,
  NodeChangesMiddleware,
  EdgeChangesMiddleware,
} from './lib/types';

export { applyNodeChanges, applyEdgeChanges, matchesKey } from './lib/utils';

// re-exports from @xyflow/system, same names as in React Flow
export {
  Position,
  MarkerType,
  ConnectionMode,
  ConnectionLineType,
  PanOnScrollMode,
  ResizeControlVariant,
  SelectionMode,
  addEdge,
  NodeChangeset,
  EdgeChangeset,
  reconnectEdge,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  getBezierEdgeCenter,
  getEdgeCenter,
  getIncomers,
  getOutgoers,
  getConnectedEdges,
  getNodesBounds,
  getViewportForBounds,
  defaultAriaLabelConfig,
} from '@xyflow/system';
export type {
  AriaLabelConfig,
  Connection,
  NodeConnection,
  NodeChange,
  EdgeChange,
  NodeProps,
  Viewport,
  XYPosition,
  Rect,
  Dimensions,
  CoordinateExtent,
  ZIndexMode,
  SnapGrid,
  NodeOrigin,
  HandleType,
  IsValidConnection,
  EdgeMarker,
  EdgeMarkerType,
  Align,
  ControlPosition,
  ResizeParams,
  ResizeParamsWithDirection,
  ResizeControlDirection,
  ShouldResize,
  BezierPathOptions,
  SmoothStepPathOptions,
  StepPathOptions,
  PanelPosition,
  ViewportHelperFunctionOptions,
  SetCenterOptions,
  FitBoundsOptions,
  ConnectionState,
} from '@xyflow/system';

export { resolveColorMode, type ResolvedColorMode } from './lib/color-mode';
