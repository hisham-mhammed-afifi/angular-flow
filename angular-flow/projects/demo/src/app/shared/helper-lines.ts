import type { Node, NodeChange, XYPosition } from '@heshorg/angular-flow';

/**
 * Helper lines: while one node is dragged, it snaps to the edges and centers of the other nodes when it is closer than
 * `threshold`, and the lines it snapped to are reported so that the page can draw them. A recipe, not library code.
 *
 * Use it in `[nodeChangesMiddleware]` (see the "Helper lines" example):
 *
 * ```ts
 * readonly middleware = (changes: NodeChange[]) => {
 *   const result = snapDraggedNode(changes, this.flow.getNodes(), size, this.snap);
 *   this.lines.set(result.lines);
 *   return result.changes;
 * };
 * ```
 */
export interface HelperLines {
  /** x of the vertical line, in flow coordinates. */
  vertical?: number;
  /** y of the horizontal line. */
  horizontal?: number;
}

export interface Size {
  width: number;
  height: number;
}

/**
 * Remembers where the dragged node was last put. The change that ends a drag carries the pointer's raw position, so
 * without this the node would jump back from its snapped place when it is dropped.
 */
export interface SnapState {
  last?: { id: string; position: XYPosition };
}

export function snapDraggedNode(
  changes: NodeChange[],
  nodes: Node[],
  sizeOf: (node: Node) => Size,
  state: SnapState = {},
  threshold = 6,
): { changes: NodeChange[]; lines: HelperLines } {
  const positions = changes.filter((c) => c.type === 'position');
  // only a single dragged node snaps (a multi-selection moves as it is)
  const move = positions.length === 1 ? positions[0] : null;
  if (!move || move.type !== 'position') return { changes, lines: {} };
  if (!move.dragging) {
    const last = state.last;
    state.last = undefined;
    if (last?.id !== move.id) return { changes, lines: {} };
    return { changes: changes.map((c) => (c === move ? { ...move, position: last.position } : c)), lines: {} };
  }
  if (!move.position) return { changes, lines: {} };

  const node = nodes.find((n) => n.id === move.id);
  if (!node || node.parentId) return { changes, lines: {} };
  const { width, height } = sizeOf(node);
  const { x, y } = move.position;
  const own = { xs: [x, x + width / 2, x + width], ys: [y, y + height / 2, y + height] };

  let best: { dx: number; at: number } | null = null;
  let bestY: { dy: number; at: number } | null = null;
  for (const other of nodes) {
    if (other.id === node.id || other.parentId || other.hidden) continue;
    const s = sizeOf(other);
    const xs = [other.position.x, other.position.x + s.width / 2, other.position.x + s.width];
    const ys = [other.position.y, other.position.y + s.height / 2, other.position.y + s.height];
    for (const a of own.xs) for (const b of xs) {
      const dx = b - a;
      if (Math.abs(dx) < threshold && (!best || Math.abs(dx) < Math.abs(best.dx))) best = { dx, at: b };
    }
    for (const a of own.ys) for (const b of ys) {
      const dy = b - a;
      if (Math.abs(dy) < threshold && (!bestY || Math.abs(dy) < Math.abs(bestY.dy))) bestY = { dy, at: b };
    }
  }

  const position: XYPosition = { x: x + (best?.dx ?? 0), y: y + (bestY?.dy ?? 0) };
  state.last = { id: node.id, position };
  return {
    changes: changes.map((c) => (c === move ? { ...move, position } : c)),
    lines: { vertical: best?.at, horizontal: bestY?.at },
  };
}
