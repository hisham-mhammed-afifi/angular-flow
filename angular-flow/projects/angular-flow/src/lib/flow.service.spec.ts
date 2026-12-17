import { TestBed } from '@angular/core/testing';

import { createTestFlow, testNode } from './testing/test-props';

describe('FlowService', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = () =>
    createTestFlow(
      [testNode('a', 0, 0, { data: { label: 'A', count: 1 } }), testNode('b', 200, 0)],
      [{ id: 'ab', source: 'a', target: 'b' }],
    );

  it('reads nodes and edges', () => {
    const { service } = setup();
    expect(service.getNodes()).toHaveLength(2);
    expect(service.getNode('a')?.id).toBe('a');
    expect(service.getNode('zzz')).toBeUndefined();
    expect(service.getEdge('ab')?.source).toBe('a');
    expect(service.edges()).toHaveLength(1);
  });

  describe('updateNodeData', () => {
    it('merges the patch into data', () => {
      const { service } = setup();
      service.updateNodeData('a', { count: 2 });
      expect(service.getNode('a')?.data).toEqual({ label: 'A', count: 2 });
    });

    it('replaces data with replace: true', () => {
      const { service } = setup();
      service.updateNodeData('a', { other: true }, { replace: true });
      expect(service.getNode('a')?.data).toEqual({ other: true });
    });

    it('accepts a function of the node', () => {
      const { service } = setup();
      service.updateNodeData('a', (node) => ({ count: (node.data['count'] as number) + 5 }));
      expect(service.getNode('a')?.data).toEqual({ label: 'A', count: 6 });
    });

    it('leaves other nodes untouched', () => {
      const { service, nodes } = setup();
      const b = nodes()[1];
      service.updateNodeData('a', { count: 2 });
      expect(service.getNode('b')).toBe(b);
    });
  });

  it('updateNode merges a patch', () => {
    const { service } = setup();
    service.updateNode('a', { position: { x: 5, y: 6 } });
    expect(service.getNode('a')).toMatchObject({ position: { x: 5, y: 6 }, data: { label: 'A', count: 1 } });
  });

  it('updateEdge merges a patch', () => {
    const { service } = setup();
    service.updateEdge('ab', { animated: true });
    expect(service.getEdge('ab')).toMatchObject({ source: 'a', animated: true });
  });

  it('addNodes and addEdges append elements', () => {
    const { service } = setup();
    service.addNodes(testNode('c', 0, 100));
    service.addEdges([{ id: 'bc', source: 'b', target: 'c' }]);
    expect(service.getNodes().map((n) => n.id)).toEqual(['a', 'b', 'c']);
    expect(service.getEdges().map((e) => e.id)).toEqual(['ab', 'bc']);
  });

  it('setNodes and setEdges accept a value or an updater', () => {
    const { service } = setup();
    service.setNodes((nodes) => nodes.filter((n) => n.id === 'a'));
    expect(service.getNodes().map((n) => n.id)).toEqual(['a']);
    service.setEdges([]);
    expect(service.getEdges()).toEqual([]);
  });

  it('deleteElements removes a node and its edges', async () => {
    const { service } = setup();
    const deleted = await service.deleteElements({ nodes: [{ id: 'a' }] });
    expect(deleted.nodes.map((n) => n.id)).toEqual(['a']);
    expect(deleted.edges.map((e) => e.id)).toEqual(['ab']);
    expect(service.getNodes().map((n) => n.id)).toEqual(['b']);
    expect(service.getEdges()).toEqual([]);
  });

  it('deleteElements does not remove nodes with deletable: false', async () => {
    const { service } = createTestFlow([testNode('x', 0, 0, { deletable: false })]);
    const deleted = await service.deleteElements({ nodes: [{ id: 'x' }] });
    expect(deleted.nodes).toEqual([]);
    expect(service.getNodes()).toHaveLength(1);
  });
});
