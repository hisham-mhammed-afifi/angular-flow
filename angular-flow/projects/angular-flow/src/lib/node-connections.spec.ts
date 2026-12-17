import { Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { injectNodeConnections } from './node-connections';
import { createTestFlow, testNode } from './testing/test-props';

describe('injectNodeConnections', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = () =>
    createTestFlow(
      [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 400, 0)],
      [
        { id: 'ab', source: 'a', target: 'b' },
        { id: 'bc', source: 'b', sourceHandle: 'out', target: 'c' },
      ],
    );
  const inject = (options: Parameters<typeof injectNodeConnections>[0]) =>
    runInInjectionContext(TestBed.inject(Injector), () => injectNodeConnections(options));

  it('reads the connections of a node', () => {
    const f = setup();
    const connections = inject({ id: 'b' });
    expect(connections().map((c) => c.edgeId).sort()).toEqual(['ab', 'bc']);
    expect(f.edges()).toHaveLength(2);
  });

  it('filters by handle type and id', () => {
    setup();
    expect(inject({ id: 'b', handleType: 'target' })().map((c) => c.edgeId)).toEqual(['ab']);
    expect(inject({ id: 'b', handleType: 'source', handleId: 'out' })().map((c) => c.edgeId)).toEqual(['bc']);
    expect(inject({ id: 'b', handleType: 'source', handleId: 'nope' })()).toEqual([]);
  });

  it('updates when edges change, and accepts a signal id', () => {
    const f = setup();
    const id = signal('c');
    const connections = inject({ id, handleType: 'target' });
    expect(connections()).toHaveLength(1);
    f.edges.set([]);
    expect(connections()).toEqual([]);
    f.edges.set([{ id: 'x', source: 'a', target: 'c' }]);
    expect(connections()).toHaveLength(1);
    id.set('a');
    expect(connections()).toEqual([]);
  });

  it('keeps the same array when unrelated edges change', () => {
    const f = setup();
    const connections = inject({ id: 'a' });
    const before = connections();
    f.edges.update((edges) => [...edges, { id: 'bc2', source: 'b', target: 'c' }]);
    expect(connections()).toBe(before);
  });

  it('throws without a node id', () => {
    setup();
    expect(() => inject({})).toThrow();
  });

  it('calls onConnect and onDisconnect', () => {
    const f = setup();
    const onConnect = vi.fn();
    const onDisconnect = vi.fn();
    const connections = inject({ id: 'c', onConnect, onDisconnect });
    TestBed.tick();
    f.edges.update((edges) => [...edges, { id: 'ac', source: 'a', target: 'c' }]);
    connections();
    TestBed.tick();
    expect(onConnect).toHaveBeenCalledWith([expect.objectContaining({ edgeId: 'ac' })]);
    f.edges.set([]);
    connections();
    TestBed.tick();
    expect(onDisconnect).toHaveBeenCalled();
  });
});
