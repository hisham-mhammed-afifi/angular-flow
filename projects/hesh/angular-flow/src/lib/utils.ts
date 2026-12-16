import { EdgeChangeset, NodeChangeset, type EdgeChange, type NodeChange, type XYPosition } from '@xyflow/system';

import type { Edge, Node } from './types';

/** Arrow key to the direction a selected node moves in. */
export const arrowKeyDiffs: Record<string, XYPosition> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

/** Attributes of `domAttributes` that must not override what the wrapper sets itself. */
export function isAllowedDomAttribute(name: string): boolean {
  const lower = name.toLowerCase();
  return !(
    ['id', 'style', 'class', 'role', 'aria-label', 'tabindex'].includes(lower) || lower.startsWith('on')
  );
}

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

/** True when the pressed key matches one of `codes`, compared with `event.key` and `event.code` (so `'Space'` works). */
export function matchesKey(event: { key: string; code?: string }, codes: string | string[] | null | undefined): boolean {
  if (!codes) return false;
  const list = Array.isArray(codes) ? codes : [codes];
  return list.includes(event.key) || (!!event.code && list.includes(event.code));
}
