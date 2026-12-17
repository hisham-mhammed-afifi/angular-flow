import { signal } from '@angular/core';
import { ConnectionLineType, ConnectionMode, SelectionMode, infiniteExtent, type ZIndexMode } from '@xyflow/system';

import type { Edge, FlowProps, Node } from './types';

const noop = { emit: () => undefined };

/**
 * The props of a store that has no `<ng-flow>` attached, e.g. the store of an `ngFlowProvider` before its flow
 * renders. Plain writable signals with the same defaults as the inputs of `FlowComponent`, and outputs that go nowhere.
 * @internal
 */
export function createDetachedProps(nodes: Node[] = [], edges: Edge[] = []): FlowProps {
  const props = {
    nodes: signal(nodes),
    edges: signal(edges),
    nodeTypes: signal({}),
    edgeTypes: signal({}),
    defaultEdgeOptions: signal(undefined),
    edgeLabelsAboveNodes: signal(false),
    minZoom: signal(0.5),
    maxZoom: signal(2),
    snapToGrid: signal(false),
    snapGrid: signal<[number, number]>([15, 15]),
    nodesDraggable: signal(true),
    nodesFocusable: signal(true),
    edgesFocusable: signal(true),
    autoPanOnNodeFocus: signal(true),
    disableKeyboardA11y: signal(false),
    ariaLabelConfig: signal(undefined),
    nodesConnectable: signal(true),
    elementsSelectable: signal(true),
    connectionMode: signal(ConnectionMode.Strict),
    connectionLineType: signal(ConnectionLineType.Bezier),
    connectionRadius: signal(20),
    isValidConnection: signal(undefined),
    autoConnect: signal(true),
    nodeOrigin: signal<[number, number]>([0, 0]),
    nodeExtent: signal(infiniteExtent),
    translateExtent: signal(infiniteExtent),
    elevateNodesOnSelect: signal(true),
    zIndexMode: signal<ZIndexMode>('basic'),
    elevateEdgesOnSelect: signal(false),
    onlyRenderVisibleElements: signal(false),
    multiSelectionKeyCode: signal<string | string[] | null>(['Meta', 'Control']),
    autoPanOnNodeDrag: signal(true),
    autoPanOnConnect: signal(true),
    edgesReconnectable: signal(true),
    reconnectRadius: signal(10),
    connectOnClick: signal(true),
    selectionMode: signal<SelectionMode | `${SelectionMode}`>(SelectionMode.Full),
    selectionOnDrag: signal(false),
    autoPanOnSelection: signal(true),
    panOnDrag: signal<boolean | number[]>(true),
    connectionLineStyle: signal(undefined),
    connectionLineContainerStyle: signal(undefined),
    connectionLineTemplate: signal(undefined),
    beforeDelete: signal(undefined),
    nodeChangesMiddleware: signal(undefined),
    edgeChangesMiddleware: signal(undefined),
    nodeTemplates: signal(new Map()),
    edgeTemplates: signal(new Map()),
  };
  const outputs = [
    'nodeChanges',
    'edgeChanges',
    'connect',
    'connectStart',
    'connectEnd',
    'nodeClick',
    'nodeDoubleClick',
    'nodeDragStart',
    'nodeDrag',
    'nodeDragStop',
    'edgeClick',
    'edgeDoubleClick',
    'edgeContextMenu',
    'edgeMouseEnter',
    'edgeMouseMove',
    'edgeMouseLeave',
    'nodeMouseEnter',
    'nodeMouseMove',
    'nodeMouseLeave',
    'nodeContextMenu',
    'reconnect',
    'reconnectStart',
    'reconnectEnd',
    'clickConnectStart',
    'clickConnectEnd',
    'selectionDragStart',
    'selectionDrag',
    'selectionDragStop',
    'selectionContextMenu',
    'nodesDelete',
    'edgesDelete',
    'delete',
    'error',
  ];
  const result: Record<string, unknown> = { ...props };
  for (const name of outputs) result[name] = noop;
  return result as unknown as FlowProps;
}
