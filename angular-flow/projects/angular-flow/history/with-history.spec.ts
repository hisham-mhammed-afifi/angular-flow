import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node } from '@heshorg/angular-flow';

import { withHistory, type HistorySource, type WithHistoryOptions } from './with-history';

const node = (id: string, extra: Partial<Node> = {}): Node => ({ id, position: { x: 0, y: 0 }, data: {}, ...extra });

function setup(options: WithHistoryOptions = {}, ready?: ReturnType<typeof signal<boolean>>) {
  const nodes = signal<Node[]>([node('a'), node('b')]);
  const edges = signal<Edge[]>([]);
  const source: HistorySource = {
    nodes,
    edges,
    ready,
    setNodes: (n) => nodes.set(n),
    setEdges: (e) => edges.set(e),
  };
  const history = TestBed.runInInjectionContext(() => withHistory(source, options));
  const tick = () => TestBed.tick();
  tick();
  return { nodes, edges, history, tick };
}

describe('withHistory', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('starts with nothing to undo or redo', () => {
    const { history } = setup();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
  });

  it('does not record the setup that happens before the source is ready', () => {
    const ready = signal(false);
    const { nodes, history, tick } = setup({}, ready);
    nodes.set([node('x'), node('y'), node('z')]);
    tick();
    ready.set(true);
    tick();
    expect(history.canUndo()).toBe(false);
    nodes.update((n) => [...n, node('w')]);
    tick();
    history.undo();
    expect(nodes().map((n) => n.id)).toEqual(['x', 'y', 'z']);
  });

  it('records adding, updating and removing nodes, and edges', () => {
    const { nodes, edges, history, tick } = setup();
    nodes.update((n) => [...n, node('c')]);
    tick();
    nodes.update((n) => n.map((x) => (x.id === 'c' ? { ...x, data: { label: 'x' } } : x)));
    tick();
    edges.set([{ id: 'e', source: 'a', target: 'b' }]);
    tick();
    nodes.update((n) => n.filter((x) => x.id !== 'a'));
    tick();

    history.undo();
    expect(nodes().map((n) => n.id)).toEqual(['a', 'b', 'c']);
    history.undo();
    expect(edges()).toEqual([]);
    history.undo();
    expect(nodes().find((n) => n.id === 'c')!.data).toEqual({});
    history.undo();
    expect(nodes().map((n) => n.id)).toEqual(['a', 'b']);
    expect(history.canUndo()).toBe(false);
  });

  it('does not record selection or measuring', () => {
    const { nodes, history, tick } = setup();
    nodes.update((n) => n.map((x) => ({ ...x, selected: true })));
    tick();
    nodes.update((n) => n.map((x) => ({ ...x, measured: { width: 10, height: 10 } })));
    tick();
    expect(history.canUndo()).toBe(false);
  });

  it('records a whole drag as one step, at drag stop', () => {
    const { nodes, history, tick } = setup();
    for (const x of [5, 10, 20]) {
      nodes.update((n) => n.map((m) => (m.id === 'a' ? { ...m, dragging: true, position: { x, y: 0 } } : m)));
      tick();
    }
    expect(history.canUndo()).toBe(false);
    nodes.update((n) => n.map((m) => (m.id === 'a' ? { ...m, dragging: false } : m)));
    tick();
    expect(history.canUndo()).toBe(true);
    history.undo();
    expect(nodes()[0].position).toEqual({ x: 0, y: 0 });
    expect(history.canUndo()).toBe(false);
  });

  it('redoes, and a new change clears the redo stack', () => {
    const { nodes, history, tick } = setup();
    nodes.update((n) => [...n, node('c')]);
    tick();
    history.undo();
    expect(history.canRedo()).toBe(true);
    history.redo();
    expect(nodes().map((n) => n.id)).toContain('c');
    history.undo();
    nodes.update((n) => [...n, node('d')]);
    tick();
    expect(history.canRedo()).toBe(false);
  });

  it('undo and redo do not record themselves', () => {
    const { nodes, history, tick } = setup();
    nodes.update((n) => [...n, node('c')]);
    tick();
    history.undo();
    tick();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);
    history.redo();
    tick();
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
  });

  it('keeps at most maxSize steps', () => {
    const { nodes, history, tick } = setup({ maxSize: 2 });
    for (const id of ['c', 'd', 'e']) {
      nodes.update((n) => [...n, node(id)]);
      tick();
    }
    history.undo();
    history.undo();
    expect(history.canUndo()).toBe(false);
    expect(nodes().map((n) => n.id)).toEqual(['a', 'b', 'c']);
  });

  it('transaction makes one step', () => {
    const { nodes, edges, history, tick } = setup();
    history.transaction(() => {
      nodes.update((n) => [...n, node('c')]);
      tick();
      edges.set([{ id: 'e', source: 'a', target: 'c' }]);
      tick();
    });
    tick();
    history.undo();
    expect(nodes().map((n) => n.id)).toEqual(['a', 'b']);
    expect(edges()).toEqual([]);
    expect(history.canUndo()).toBe(false);
  });

  it('pause and resume merge the changes into one step', () => {
    const { nodes, history, tick } = setup();
    history.pause();
    nodes.update((n) => [...n, node('c')]);
    tick();
    expect(history.canUndo()).toBe(false);
    history.resume();
    expect(history.canUndo()).toBe(true);
  });

  it('debounce merges a burst, and undo flushes a pending step', () => {
    vi.useFakeTimers();
    const { nodes, history, tick } = setup({ debounce: 300 });
    for (const label of ['h', 'he', 'hel']) {
      nodes.update((n) => n.map((m) => (m.id === 'a' ? { ...m, data: { label } } : m)));
      tick();
      vi.advanceTimersByTime(100);
    }
    expect(history.canUndo()).toBe(true);
    history.undo();
    expect(nodes()[0].data).toEqual({});
    expect(history.canUndo()).toBe(false);
    nodes.update((n) => n.map((m) => (m.id === 'b' ? { ...m, data: { label: '1' } } : m)));
    tick();
    vi.advanceTimersByTime(400);
    nodes.update((n) => n.map((m) => (m.id === 'b' ? { ...m, data: { label: '2' } } : m)));
    tick();
    vi.advanceTimersByTime(400);
    history.undo();
    expect(nodes()[1].data).toEqual({ label: '1' });
  });

  it('clear forgets everything', () => {
    const { nodes, history, tick } = setup();
    nodes.update((n) => [...n, node('c')]);
    tick();
    history.clear();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
  });

  describe('keyboard', () => {
    const press = (init: KeyboardEventInit, target: EventTarget = document.body) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      return event;
    };

    it('Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z redo', () => {
      const { nodes, tick } = setup({ keyboard: true });
      nodes.update((n) => [...n, node('c')]);
      tick();
      expect(press({ key: 'z', ctrlKey: true }).defaultPrevented).toBe(true);
      expect(nodes()).toHaveLength(2);
      press({ key: 'y', ctrlKey: true });
      expect(nodes()).toHaveLength(3);
      press({ key: 'z', metaKey: true });
      expect(nodes()).toHaveLength(2);
      press({ key: 'Z', metaKey: true, shiftKey: true });
      expect(nodes()).toHaveLength(3);
    });

    it('leaves text fields alone', () => {
      const { nodes, tick } = setup({ keyboard: true });
      nodes.update((n) => [...n, node('c')]);
      tick();
      const input = document.body.appendChild(document.createElement('input'));
      const event = press({ key: 'z', ctrlKey: true }, input);
      input.remove();
      expect(event.defaultPrevented).toBe(false);
      expect(nodes()).toHaveLength(3);
    });

    it('stops listening when destroyed', () => {
      const { nodes, tick } = setup({ keyboard: true });
      nodes.update((n) => [...n, node('c')]);
      tick();
      TestBed.resetTestingModule();
      press({ key: 'z', ctrlKey: true });
      expect(nodes()).toHaveLength(3);
    });
  });

  it('needs an injection context', () => {
    expect(() => withHistory({ nodes: signal([]), edges: signal([]), setNodes() {}, setEdges() {} })).toThrow();
    const injector = TestBed.inject(Injector);
    expect(() =>
      withHistory({ nodes: signal([]), edges: signal([]), setNodes() {}, setEdges() {} }, { injector }),
    ).not.toThrow();
  });
});
