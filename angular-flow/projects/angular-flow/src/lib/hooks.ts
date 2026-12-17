import { isPlatformBrowser, DOCUMENT } from '@angular/common';
import {
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  isSignal,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { isInputDOMNode, type ConnectionState, type Viewport } from '@xyflow/system';

import { FlowStore } from './flow-store';
import type { Edge, InternalNode, Node } from './types';

/** A value or a signal of it. Helpers that take ids accept both, so the id may change over time. */
export type MaybeSignal<T> = T | Signal<T>;

function resolve<T>(value: MaybeSignal<T>): Signal<T> {
  return isSignal(value) ? (value as Signal<T>) : computed(() => value as T);
}

/** All nodes, like React Flow's `useNodes()`. */
export function injectNodes(): Signal<Node[]> {
  const store = inject(FlowStore);
  return computed(() => store.props.nodes());
}

/** All edges, like React Flow's `useEdges()`. */
export function injectEdges(): Signal<Edge[]> {
  const store = inject(FlowStore);
  return computed(() => store.props.edges());
}

/** One node by id (or `undefined`), like `useNode(id)`. Only notifies when this node changes. */
export function injectNode(id: MaybeSignal<string>): Signal<Node | undefined> {
  const store = inject(FlowStore);
  const nodeId = resolve(id);
  return computed(() => store.nodesById().get(nodeId()));
}

/** One edge by id (or `undefined`), like `useEdge(id)`. */
export function injectEdge(id: MaybeSignal<string>): Signal<Edge | undefined> {
  const store = inject(FlowStore);
  const edgeId = resolve(id);
  return computed(() => store.edgesById().get(edgeId()));
}

/** The node with its measured size and absolute position, like `useInternalNode(id)`. */
export function injectInternalNode(id: MaybeSignal<string>): Signal<InternalNode | undefined> {
  const store = inject(FlowStore);
  const nodeId = resolve(id);
  return computed(() => {
    store.internalNodes();
    return store.nodeLookup.get(nodeId());
  });
}

/** The part of a node `injectNodesData` returns. */
export type NodeData = Pick<Node, 'id' | 'type' | 'data'>;

/**
 * Only the `id`, `type` and `data` of nodes, like `useNodesData(ids)`. It does not notify when a node moves or is
 * selected. One id gives one node data (or `null`), an array of ids gives an array.
 */
export function injectNodesData(id: MaybeSignal<string>): Signal<NodeData | null>;
export function injectNodesData(ids: MaybeSignal<string[]>): Signal<NodeData[]>;
export function injectNodesData(ids: MaybeSignal<string | string[]>): Signal<NodeData | NodeData[] | null> {
  const store = inject(FlowStore);
  const source = resolve(ids);
  const pick = (id: string): NodeData | null => {
    const node = store.nodesById().get(id);
    return node ? { id: node.id, type: node.type, data: node.data } : null;
  };
  const same = (a: NodeData | null, b: NodeData | null) =>
    a === b || (!!a && !!b && a.id === b.id && a.type === b.type && a.data === b.data);

  return computed(
    () => {
      const value = source();
      return Array.isArray(value) ? value.map(pick).filter((d): d is NodeData => d !== null) : pick(value);
    },
    {
      equal: (a, b) => {
        if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((d, i) => same(d, b[i]));
        return !Array.isArray(a) && !Array.isArray(b) && same(a, b);
      },
    },
  );
}

/** The connection the user is dragging right now, like `useConnection()`. Pass a selector to read part of it. */
export function injectConnection(): Signal<ConnectionState<InternalNode>>;
export function injectConnection<T>(selector: (connection: ConnectionState<InternalNode>) => T): Signal<T>;
export function injectConnection<T>(selector?: (connection: ConnectionState<InternalNode>) => T): Signal<unknown> {
  const store = inject(FlowStore);
  return selector ? computed(() => selector(store.connection())) : store.connection.asReadonly();
}

/** The viewport `{ x, y, zoom }`, like `useViewport()`. */
export function injectViewport(): Signal<Viewport> {
  return inject(FlowStore).viewport;
}

/** True once every node was measured, like `useNodesInitialized()`. */
export function injectNodesInitialized(): Signal<boolean> {
  return inject(FlowStore).nodesInitialized;
}

export interface InjectKeyPressOptions {
  /** Where to listen. Default: the document. */
  target?: EventTarget;
  /** React to the key while an input has focus, when a modifier (Ctrl, Meta, Shift, Alt) is held. Default `true`. */
  actInsideInputWithModifier?: boolean;
}

/**
 * Whether a key (or key combination) is pressed, like `useKeyPress()`. Keys are compared with `event.key` and
 * `event.code`. `'Shift'`, `['a', 'b']` (any of them) and `'Meta+s'` (a combination) all work. Typing in inputs is
 * ignored unless a modifier is held. May be called in any injection context, no flow needed.
 */
export function injectKeyPress(
  keyCode: MaybeSignal<string | string[] | null>,
  options: InjectKeyPressOptions = {},
): Signal<boolean> {
  const pressed = signal(false);
  const document = inject(DOCUMENT);
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return pressed.asReadonly();

  const keys = resolve(keyCode);
  const combos = computed(() => {
    const value = keys();
    if (!value) return [];
    return (Array.isArray(value) ? value : [value]).map((k) => (k.length > 1 && k.includes('+') ? k.split('+') : [k]));
  });
  const held = new Set<string>();
  const actInsideInputWithModifier = options.actInsideInputWithModifier ?? true;

  const update = () => pressed.set(combos().some((combo) => combo.every((k) => held.has(k))));
  const onKeyDown = (event: Event) => {
    const e = event as KeyboardEvent;
    const modifier = e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;
    if (isInputDOMNode(e) && !(actInsideInputWithModifier && modifier)) return;
    held.add(e.key);
    held.add(e.code);
    update();
  };
  const onKeyUp = (event: Event) => {
    const e = event as KeyboardEvent;
    held.delete(e.key);
    held.delete(e.code);
    // the browser does not send keyup for other keys while Meta is held down
    if (e.key === 'Meta') held.clear();
    update();
  };
  const reset = () => {
    held.clear();
    update();
  };

  const target = options.target ?? document;
  const view = document.defaultView;
  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  view?.addEventListener('blur', reset);
  effect(() => {
    combos();
    untracked(update);
  });
  inject(DestroyRef).onDestroy(() => {
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
    view?.removeEventListener('blur', reset);
  });
  return pressed.asReadonly();
}

/**
 * Calls `handler` when the selection changes, like `useOnSelectionChange()`. Call it in an injection context
 * inside `<ng-flow>` or an `ngFlowProvider`. Not called for the initial empty selection.
 */
export function onSelectionChange(handler: (selection: { nodes: Node[]; edges: Edge[] }) => void): void {
  const store = inject(FlowStore);
  let first = true;
  effect(() => {
    const selection = store.selection();
    untracked(() => {
      const wasFirst = first;
      first = false;
      if (wasFirst && !selection.nodes.length && !selection.edges.length) return;
      handler(selection);
    });
  });
}

export interface ViewportChangeHandlers {
  onStart?: (viewport: Viewport) => void;
  onChange?: (viewport: Viewport) => void;
  onEnd?: (viewport: Viewport) => void;
}

/** Calls the handlers while the viewport moves, like `useOnViewportChange()`. Removed when the caller is destroyed. */
export function onViewportChange(handlers: ViewportChangeHandlers): void {
  const store = inject(FlowStore);
  store.viewportHandlers.add(handlers);
  inject(DestroyRef).onDestroy(() => store.viewportHandlers.delete(handlers));
}
