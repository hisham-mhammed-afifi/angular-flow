/*
 * Public API of @hesh/angular-flow
 */

// main component and API
export { FlowComponent } from './lib/flow.component';
export { FlowService } from './lib/flow.service';
export { NodeContext } from './lib/node-context';

// nodes, handles, edges
export { HandleComponent } from './lib/handle.component';
export {
  DefaultNodeComponent,
  InputNodeComponent,
  OutputNodeComponent,
  GroupNodeComponent,
} from './lib/nodes/default-nodes';
export { BaseEdgeComponent, EdgeLabelComponent } from './lib/edges/base-edge.component';
export {
  EdgeInputs,
  BezierEdgeComponent,
  StraightEdgeComponent,
  StepEdgeComponent,
  SmoothStepEdgeComponent,
} from './lib/edges/builtin-edges';

// plugins
export {
  BackgroundComponent,
  ControlsComponent,
  MiniMapComponent,
  PanelComponent,
  type BackgroundVariant,
} from './lib/components/plugins';

// types
export type {
  Node,
  Edge,
  InternalNode,
  NodeTypes,
  EdgeTypes,
  DefaultEdgeOptions,
  FitViewOptions,
  ColorMode,
  NodeMouseEvent,
  EdgeMouseEvent,
  NodeDragEvent,
  ConnectStartEvent,
  ConnectEndEvent,
  DeleteEvent,
  ViewportEvent,
} from './lib/types';

export { applyNodeChanges, applyEdgeChanges } from './lib/utils';

// re-exports from @xyflow/system, same names as in React Flow
export {
  Position,
  MarkerType,
  ConnectionMode,
  ConnectionLineType,
  PanOnScrollMode,
  addEdge,
  NodeChangeset,
  EdgeChangeset,
  reconnectEdge,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  getEdgeCenter,
  getIncomers,
  getOutgoers,
  getConnectedEdges,
  getNodesBounds,
  getViewportForBounds,
} from '@xyflow/system';
export type {
  Connection,
  NodeChange,
  EdgeChange,
  NodeProps,
  Viewport,
  XYPosition,
  Rect,
  Dimensions,
  CoordinateExtent,
  SnapGrid,
  NodeOrigin,
  HandleType,
  IsValidConnection,
  EdgeMarker,
  EdgeMarkerType,
  PanelPosition,
} from '@xyflow/system';
