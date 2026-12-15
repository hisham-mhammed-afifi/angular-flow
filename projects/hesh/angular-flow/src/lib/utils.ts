import { EdgeChangeset, NodeChangeset, type EdgeChange, type NodeChange } from '@xyflow/system';

import type { Edge, Node } from './types';

/**
 * Applies node changes to an array of nodes and returns a new array.
 * Same signature as React Flow's `applyNodeChanges(changes, nodes)`.
 */
export function applyNodeChanges<NodeType extends Node = Node>(
  changes: NodeChange<NodeType>[],
  nodes: NodeType[],
): NodeType[] {
  return new NodeChangeset<NodeType>(changes).applyTo(nodes);
}

/**
 * Applies edge changes to an array of edges and returns a new array.
 * Same signature as React Flow's `applyEdgeChanges(changes, edges)`.
 */
export function applyEdgeChanges<EdgeType extends Edge = Edge>(
  changes: EdgeChange<EdgeType>[],
  edges: EdgeType[],
): EdgeType[] {
  return new EdgeChangeset<EdgeType>(changes).applyTo(edges);
}
