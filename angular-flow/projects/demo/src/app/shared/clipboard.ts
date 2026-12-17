import { DOCUMENT } from '@angular/common';
import { DestroyRef, computed, inject, signal, type Signal } from '@angular/core';
import type { Edge, FlowService, Node, XYPosition } from '@heshorg/angular-flow';

/**
 * Copy, cut and paste for selected nodes and the edges between them. This is a recipe, not part of the library:
 * copy the file into your app and adjust it (ids, which nodes may be copied, where a paste lands).
 */
export interface FlowClipboardOptions {
  /** A new id for a pasted node. Default: `<type>-<random>`. */
  newNodeId?: (node: Node) => string;
  /** Nodes that cannot be copied, cut or deleted by cut (e.g. a start block). */
  canCopy?: (node: Node) => boolean;
  /** Called after a paste with the new nodes and edges. */
  onPaste?: (pasted: { nodes: Node[]; edges: Edge[] }) => void;
}

export interface FlowClipboard {
  /** True when something can be pasted. */
  readonly hasData: Signal<boolean>;
  /** Copies the selected nodes (a selected group takes its children) and the edges between them. */
  copy(): boolean;
  /** Copy, then delete. */
  cut(): Promise<boolean>;
  /** Pastes the copy: with `at` (flow coordinates) its top-left corner lands there, else a bit down and right. */
  paste(at?: XYPosition): { nodes: Node[]; edges: Edge[] } | null;
  /** Copy + paste of the current selection in one go, offset a little. */
  duplicate(): { nodes: Node[]; edges: Edge[] } | null;
}

interface Entry {
  node: Node;
  /** Absolute position (the position itself for top-level nodes). */
  absolute: XYPosition;
}

const rand = () => crypto.randomUUID().slice(0, 8);

export function createFlowClipboard(flow: FlowService, options: FlowClipboardOptions = {}): FlowClipboard {
  const newNodeId = options.newNodeId ?? ((n: Node) => `${n.type ?? 'node'}-${rand()}`);
  const canCopy = options.canCopy ?? (() => true);
  const data = signal<{ entries: Entry[]; edges: Edge[] } | null>(null);
  /** Each paste of the same copy goes a bit further, like in a design tool. */
  let pastes = 0;

  const copy = () => {
    const nodes = flow.getNodes();
    const selected = new Set(nodes.filter((n) => n.selected && canCopy(n)).map((n) => n.id));
    // children of selected groups come along
    for (let grew = true; grew; ) {
      grew = false;
      for (const n of nodes) {
        if (n.parentId && selected.has(n.parentId) && !selected.has(n.id)) {
          selected.add(n.id);
          grew = true;
        }
      }
    }
    if (!selected.size) return false;
    const entries = nodes
      .filter((n) => selected.has(n.id))
      .map((node) => ({
        node: structuredClone(stripState(node)),
        absolute: flow.getInternalNode(node.id)?.internals.positionAbsolute ?? node.position,
      }));
    const edges = flow
      .getEdges()
      .filter((e) => selected.has(e.source) && selected.has(e.target))
      .map((e) => structuredClone(stripState(e)));
    data.set({ entries, edges });
    pastes = 0;
    return true;
  };

  const paste = (at?: XYPosition) => {
    const clip = data();
    if (!clip) return null;
    const ids = new Map(clip.entries.map(({ node }) => [node.id, newNodeId(node)]));
    const topLevel = clip.entries.filter(({ node }) => !node.parentId || !ids.has(node.parentId));
    const minX = Math.min(...topLevel.map((e) => e.absolute.x));
    const minY = Math.min(...topLevel.map((e) => e.absolute.y));
    pastes++;
    const shift = at ? { x: at.x - minX, y: at.y - minY } : { x: 40 * pastes, y: 40 * pastes };

    const nodes: Node[] = clip.entries.map(({ node, absolute }) => {
      const copy = structuredClone(node) as Node;
      copy.id = ids.get(node.id)!;
      copy.selected = true;
      if (node.parentId && ids.has(node.parentId)) {
        copy.parentId = ids.get(node.parentId);
      } else {
        // a child whose parent was not copied becomes a top-level node where it was on screen
        delete copy.parentId;
        delete copy.extent;
        delete copy.expandParent;
        copy.position = { x: absolute.x + shift.x, y: absolute.y + shift.y };
      }
      return copy;
    });
    const edges: Edge[] = clip.edges.map((e) => {
      const source = ids.get(e.source)!;
      const target = ids.get(e.target)!;
      return { ...structuredClone(e), id: `e-${source}-${target}-${rand()}`, source, target, selected: false };
    });

    flow.setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
    flow.setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
    flow.addNodes(nodes);
    if (edges.length) flow.addEdges(edges);
    options.onPaste?.({ nodes, edges });
    return { nodes, edges };
  };

  return {
    hasData: computed(() => data() !== null),
    copy,
    cut: async () => {
      if (!copy()) return false;
      const ids = data()!.entries.map((e) => ({ id: e.node.id }));
      await flow.deleteElements({ nodes: ids });
      return true;
    },
    paste,
    duplicate: () => (copy() ? paste() : null),
  };
}

function stripState<T extends object>(item: T): T {
  const { selected, dragging, measured, ...rest } = item as Record<string, unknown>;
  void selected;
  void dragging;
  void measured;
  return rest as T;
}

/** Ctrl/Cmd+C, X and V on the document, except while typing in a field. Call it in an injection context. */
export function bindClipboardKeys(clipboard: FlowClipboard): void {
  const document = inject(DOCUMENT);
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    // leave a text selection alone
    if (event.key.toLowerCase() === 'c' && document.getSelection()?.toString()) return;
    switch (event.key.toLowerCase()) {
      case 'c':
        if (clipboard.copy()) event.preventDefault();
        break;
      case 'x':
        void clipboard.cut();
        event.preventDefault();
        break;
      case 'v':
        if (clipboard.paste()) event.preventDefault();
        break;
    }
  };
  document.addEventListener('keydown', onKeyDown);
  inject(DestroyRef).onDestroy(() => document.removeEventListener('keydown', onKeyDown));
}
