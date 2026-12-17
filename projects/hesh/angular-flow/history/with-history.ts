import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injector, assertInInjectionContext, computed, effect, inject, signal, untracked, type Signal } from '@angular/core';
import type { Edge, Node } from '@heshorg/angular-flow';

/** What `withHistory` needs: `FlowService` fits, and so does any object with these four members. */
export interface HistorySource {
  readonly nodes: Signal<Node[]>;
  readonly edges: Signal<Edge[]>;
  setNodes(nodes: Node[]): void;
  setEdges(edges: Edge[]): void;
  /**
   * While `false`, nothing is recorded: the current state is simply taken as the starting point. `FlowService` is not
   * ready until `<ng-flow>` has taken over the nodes and edges, so setting them up is not an undo step.
   */
  readonly ready?: Signal<boolean>;
}

export interface WithHistoryOptions {
  /** Most steps to remember. Default 100. */
  maxSize?: number;
  /** Merge changes that follow each other within this many milliseconds into one step (e.g. typing). Default 0. */
  debounce?: number;
  /** Listen for Ctrl/Cmd+Z (undo) and Ctrl+Y or Ctrl/Cmd+Shift+Z (redo) on the document. Default `false`. */
  keyboard?: boolean;
  /** Needed only when called outside an injection context. */
  injector?: Injector;
}

export interface FlowHistory {
  readonly canUndo: Signal<boolean>;
  readonly canRedo: Signal<boolean>;
  undo(): void;
  redo(): void;
  /** Forgets all steps; the current state becomes the starting point. */
  clear(): void;
  /** Stops recording until `resume()`. Everything changed meanwhile becomes one step. */
  pause(): void;
  resume(): void;
  /** Runs `fn`; everything it changes becomes one step. */
  transaction<T>(fn: () => T): T;
}

interface Snapshot {
  nodes: Node[];
  edges: Edge[];
}

/** Keys that change without the user having edited anything. */
const TRANSIENT = new Set(['selected', 'dragging', 'resizing', 'measured']);

function sameElement(a: object, b: object): boolean {
  if (a === b) return true;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)].filter((k) => !TRANSIENT.has(k)));
  for (const key of keys) {
    if (x[key] === y[key]) continue;
    if (key === 'position') {
      const p = x[key] as { x: number; y: number } | undefined;
      const q = y[key] as { x: number; y: number } | undefined;
      if (p && q && p.x === q.x && p.y === q.y) continue;
    }
    return false;
  }
  return true;
}

function sameElements(a: readonly object[], b: readonly object[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, i) => sameElement(item, b[i]));
}

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/**
 * Undo and redo for a flow. Every settled change to the nodes or edges becomes one step: adding, deleting, editing,
 * connecting, a whole drag or resize. Selecting and measuring do not.
 *
 * ```ts
 * readonly history = withHistory(inject(FlowService), { keyboard: true });
 * ```
 *
 * Call it in an injection context (a field initializer), or pass `injector`.
 */
export function withHistory(source: HistorySource, options: WithHistoryOptions = {}): FlowHistory {
  if (!options.injector) assertInInjectionContext(withHistory);
  const injector = options.injector ?? inject(Injector);
  const destroyRef = injector.get(DestroyRef);
  const maxSize = options.maxSize ?? 100;
  const debounce = options.debounce ?? 0;

  let baseline: Snapshot = untracked(() => ({ nodes: source.nodes(), edges: source.edges() }));
  let past: Snapshot[] = [];
  let future: Snapshot[] = [];
  /** The state before the first change of a debounced burst. */
  let pending: Snapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let paused = 0;

  const pastSize = signal(0);
  const futureSize = signal(0);
  const sync = () => {
    pastSize.set(past.length + (pending ? 1 : 0));
    futureSize.set(future.length);
  };

  const commit = () => {
    clearTimeout(timer);
    timer = undefined;
    if (pending) {
      past.push(pending);
      if (past.length > maxSize) past = past.slice(past.length - maxSize);
      pending = null;
    }
    sync();
  };

  /** Compares the current state with the baseline and records a step if the user changed something. */
  const check = () => {
    if (paused) return;
    const nodes = source.nodes();
    const edges = source.edges();
    if (source.ready && !source.ready()) {
      baseline = { nodes, edges };
      return;
    }
    if (nodes === baseline.nodes && edges === baseline.edges) return;
    // wait until the drag or resize is over
    if (nodes.some((n) => n.dragging || (n as { resizing?: boolean }).resizing)) return;
    const changed = !sameElements(nodes, baseline.nodes) || !sameElements(edges, baseline.edges);
    if (changed) {
      future = [];
      if (!pending) pending = baseline;
    }
    baseline = { nodes, edges };
    if (!changed) return sync();
    if (debounce > 0) {
      clearTimeout(timer);
      timer = setTimeout(commit, debounce);
      sync();
    } else {
      commit();
    }
  };

  effect(
    () => {
      source.nodes();
      source.edges();
      source.ready?.();
      untracked(check);
    },
    { injector },
  );

  const restore = (snapshot: Snapshot) => {
    baseline = snapshot;
    source.setNodes(snapshot.nodes);
    source.setEdges(snapshot.edges);
  };

  const undo = () => {
    check();
    commit();
    const previous = past.pop();
    if (!previous) return;
    future.push(baseline);
    restore(previous);
    sync();
  };

  const redo = () => {
    check();
    commit();
    const next = future.pop();
    if (!next) return;
    past.push(baseline);
    restore(next);
    sync();
  };

  const history: FlowHistory = {
    canUndo: computed(() => pastSize() > 0),
    canRedo: computed(() => futureSize() > 0),
    undo: () => untracked(undo),
    redo: () => untracked(redo),
    clear: () =>
      untracked(() => {
        clearTimeout(timer);
        pending = null;
        past = [];
        future = [];
        baseline = { nodes: source.nodes(), edges: source.edges() };
        sync();
      }),
    pause: () => {
      paused++;
    },
    resume: () => {
      paused = Math.max(0, paused - 1);
      if (!paused) untracked(check);
    },
    transaction: (fn) => {
      history.pause();
      try {
        return fn();
      } finally {
        history.resume();
      }
    },
  };

  if (options.keyboard) {
    const document = injector.get(DOCUMENT);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditable(event.target)) return;
      const mod = event.ctrlKey || event.metaKey;
      if (!mod || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) history.undo();
      else if (key === 'y' || (key === 'z' && event.shiftKey)) history.redo();
      else return;
      event.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);
    destroyRef.onDestroy(() => document.removeEventListener('keydown', onKeyDown));
  }
  destroyRef.onDestroy(() => clearTimeout(timer));

  return history;
}
