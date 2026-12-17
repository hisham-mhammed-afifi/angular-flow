import type { Edge, Node } from '@heshorg/angular-flow';

/**
 * "Delete middle node": the edges that make up for the nodes that were just deleted, so that a chain stays connected.
 *
 * Call it from the flow's `(delete)` output with the deleted nodes and edges and the edges that are left:
 *
 * ```ts
 * onDelete({ nodes, edges }: DeleteEvent) {
 *   this.flow.addEdges(bridgeDeletedNodes(nodes, edges, this.flow.getEdges()));
 * }
 * ```
 *
 * For every edge that led from a surviving node into a deleted one, it follows the single path through the deleted
 * nodes to the first surviving node and joins the two (keeping the source and target handles). A deleted node with
 * several ways out is ambiguous, so it is not bridged. Joins that already exist are skipped.
 */
export function bridgeDeletedNodes(
  deletedNodes: Pick<Node, 'id'>[],
  deletedEdges: Edge[],
  remainingEdges: Edge[] = [],
  makeEdge: (edge: Pick<Edge, 'source' | 'sourceHandle' | 'target' | 'targetHandle'>) => Edge = (e) => ({
    ...e,
    id: `e-${e.source}${e.sourceHandle ? ':' + e.sourceHandle : ''}-${e.target}${e.targetHandle ? ':' + e.targetHandle : ''}`,
  }),
): Edge[] {
  const gone = new Set(deletedNodes.map((n) => n.id));
  const created: Edge[] = [];
  const exists = (e: Edge) =>
    [...remainingEdges, ...created].some(
      (x) =>
        x.source === e.source &&
        (x.sourceHandle ?? null) === (e.sourceHandle ?? null) &&
        x.target === e.target &&
        (x.targetHandle ?? null) === (e.targetHandle ?? null),
    );

  for (const incoming of deletedEdges) {
    if (gone.has(incoming.source) || !gone.has(incoming.target)) continue;
    let current = incoming.target;
    let outgoing: Edge | undefined;
    const seen = new Set<string>();
    while (gone.has(current) && !seen.has(current)) {
      seen.add(current);
      const outs = deletedEdges.filter((e) => e.source === current);
      if (outs.length !== 1) {
        outgoing = undefined;
        break;
      }
      outgoing = outs[0];
      current = outgoing.target;
    }
    if (!outgoing || gone.has(current)) continue;
    const edge = makeEdge({
      source: incoming.source,
      sourceHandle: incoming.sourceHandle,
      target: outgoing.target,
      targetHandle: outgoing.targetHandle,
    });
    if (!exists(edge)) created.push(edge);
  }
  return created;
}
