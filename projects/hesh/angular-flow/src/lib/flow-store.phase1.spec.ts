import { TestBed } from '@angular/core/testing';

import { createTestFlow, testNode } from './testing/test-props';
import { matchesKey } from './utils';

const selectedIds = (items: { id: string; selected?: boolean }[]) => items.filter((i) => i.selected).map((i) => i.id);
const conn = (source: string, target: string) => ({ source, target, sourceHandle: null, targetHandle: null });

describe('FlowStore, Phase 1', () => {
  beforeEach(() => {
    // jsdom has no layout
    (document as unknown as { elementFromPoint: () => null }).elementFromPoint = () => null;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  describe('reconnect', () => {
    const setup = () =>
      createTestFlow(
        [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 400, 0)],
        [{ id: 'ab', source: 'a', target: 'b', label: 'keep me', animated: true }],
      );

    it('moves one end of the edge and keeps its other fields (autoConnect)', () => {
      const f = setup();
      f.store.onReconnect(f.edges()[0], conn('a', 'c'));
      expect(f.emitted.reconnect).toHaveBeenCalledOnce();
      expect(f.edges()).toHaveLength(1);
      expect(f.edges()[0]).toMatchObject({ source: 'a', target: 'c', label: 'keep me', animated: true });
    });

    it('only emits when autoConnect is off', () => {
      const f = setup();
      f.inputs.autoConnect.set(false);
      f.store.onReconnect(f.edges()[0], conn('a', 'c'));
      expect(f.emitted.reconnect).toHaveBeenCalledWith({ oldEdge: expect.objectContaining({ id: 'ab' }), newConnection: conn('a', 'c') });
      expect(f.edges()[0]).toMatchObject({ source: 'a', target: 'b' });
    });
  });

  describe('selection mode', () => {
    const setup = () => createTestFlow([testNode('a', 0, 0), testNode('b', 150, 0)]);
    // covers x -10..190: all of `a`, half of `b`
    const rect = { x: -10, y: -10, width: 200, height: 100 };

    it('full mode selects only nodes completely inside the box', () => {
      const f = setup();
      f.store.selectInRect(rect, false, false);
      expect(selectedIds(f.nodes())).toEqual(['a']);
    });

    it('partial mode also selects nodes the box touches', () => {
      const f = setup();
      f.store.selectInRect(rect, false, true);
      expect(selectedIds(f.nodes())).toEqual(['a', 'b']);
    });
  });

  describe('deleting', () => {
    const setup = () =>
      createTestFlow(
        [testNode('a', 0, 0), testNode('b', 200, 0)],
        [{ id: 'ab', source: 'a', target: 'b' }],
      );

    it('emits nodesDelete, edgesDelete and delete', async () => {
      const f = setup();
      const deleted = await f.store.deleteElements({ nodes: [{ id: 'a' }] });
      expect(deleted.nodes.map((n) => n.id)).toEqual(['a']);
      expect(f.emitted.nodesDelete).toHaveBeenCalledWith([expect.objectContaining({ id: 'a' })]);
      expect(f.emitted.edgesDelete).toHaveBeenCalledWith([expect.objectContaining({ id: 'ab' })]);
      expect(f.emitted.delete).toHaveBeenCalledOnce();
    });

    it('does not emit when nothing was deleted', async () => {
      const f = setup();
      await f.store.deleteElements({ nodes: [{ id: 'missing' }] });
      expect(f.emitted.delete).not.toHaveBeenCalled();
    });

    it('beforeDelete returning false cancels the deletion', async () => {
      const f = setup();
      f.inputs.beforeDelete.set(async () => false);
      const deleted = await f.store.deleteElements({ nodes: [{ id: 'a' }] });
      expect(deleted).toEqual({ nodes: [], edges: [] });
      expect(f.nodes()).toHaveLength(2);
      expect(f.edges()).toHaveLength(1);
      expect(f.emitted.delete).not.toHaveBeenCalled();
    });

    it('beforeDelete can narrow the deletion down', async () => {
      const f = setup();
      f.inputs.beforeDelete.set(async ({ edges }) => ({ nodes: [], edges }));
      await f.store.deleteElements({ nodes: [{ id: 'a' }] });
      expect(f.nodes()).toHaveLength(2);
      expect(f.edges()).toHaveLength(0);
      expect(f.emitted.nodesDelete).not.toHaveBeenCalled();
      expect(f.emitted.edgesDelete).toHaveBeenCalledOnce();
    });
  });

  describe('errors', () => {
    it('reports an edge that points at a missing handle', () => {
      const f = createTestFlow(
        [testNode('a', 0, 0), testNode('b', 200, 0)],
        [{ id: 'ab', source: 'a', sourceHandle: 'nope', target: 'b' }],
      );
      f.store.getNodeLookup();
      f.store.renderedEdges();
      expect(f.emitted.error).toHaveBeenCalledWith({ id: '008', message: expect.stringContaining('nope') });
    });
  });

  describe('click to connect', () => {
    const handleEl = (flowId: string, nodeId: string, type: 'source' | 'target') => {
      const el = document.createElement('div');
      el.className = `xy-flow__handle ${type} connectable connectableend`;
      el.setAttribute('data-id', `${flowId}-${nodeId}-null-${type}`);
      el.setAttribute('data-nodeid', nodeId);
      document.body.appendChild(el);
      return el;
    };
    const click = (target: HTMLElement) => ({ target, clientX: 0, clientY: 0 }) as unknown as MouseEvent;
    const setup = () => createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)]);

    it('the first click starts, the second click on a valid handle connects', () => {
      const f = setup();
      const from = handleEl(f.store.flowId, 'a', 'source');
      const to = handleEl(f.store.flowId, 'b', 'target');

      f.store.clickConnect(click(from), { nodeId: 'a', id: null, type: 'source' }, { isConnectableStart: true });
      expect(f.store.connectionClickStartHandle()).toEqual({ nodeId: 'a', id: null, type: 'source' });
      expect(f.emitted.clickConnectStart).toHaveBeenCalledWith(
        expect.objectContaining({ params: { nodeId: 'a', handleId: null, handleType: 'source' } }),
      );

      f.store.clickConnect(click(to), { nodeId: 'b', id: null, type: 'target' }, { isConnectableStart: false });
      expect(f.emitted.connect).toHaveBeenCalledWith(conn('a', 'b'));
      expect(f.edges()).toHaveLength(1);
      expect(f.emitted.clickConnectEnd).toHaveBeenCalledOnce();
      expect(f.store.connectionClickStartHandle()).toBeNull();
    });

    it('a handle that cannot start a connection ignores the first click', () => {
      const f = setup();
      f.store.clickConnect(click(document.body), { nodeId: 'a', id: null, type: 'source' }, { isConnectableStart: false });
      expect(f.store.connectionClickStartHandle()).toBeNull();
      expect(f.emitted.clickConnectStart).not.toHaveBeenCalled();
    });

    it('an invalid second click ends without connecting', () => {
      const f = setup();
      const from = handleEl(f.store.flowId, 'a', 'source');
      const other = handleEl(f.store.flowId, 'b', 'source');
      f.store.clickConnect(click(from), { nodeId: 'a', id: null, type: 'source' }, { isConnectableStart: true });
      f.store.clickConnect(click(other), { nodeId: 'b', id: null, type: 'source' }, { isConnectableStart: true });
      expect(f.emitted.connect).not.toHaveBeenCalled();
      expect(f.store.connectionClickStartHandle()).toBeNull();
    });

    it('endClickConnect cancels a pending connection, e.g. on a pane click', () => {
      const f = setup();
      f.store.clickConnect(click(document.body), { nodeId: 'a', id: null, type: 'source' }, { isConnectableStart: true });
      f.store.endClickConnect(click(document.body));
      expect(f.emitted.clickConnectEnd).toHaveBeenCalledOnce();
      expect(f.store.connectionClickStartHandle()).toBeNull();
    });
  });

  describe('node connections', () => {
    const setup = () =>
      createTestFlow(
        [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 400, 0)],
        [
          { id: 'ab', source: 'a', target: 'b' },
          { id: 'ac', source: 'a', sourceHandle: 'x', target: 'c' },
        ],
      );

    it('returns all connections of a node', () => {
      const f = setup();
      expect(f.service.getNodeConnections({ nodeId: 'a' }).map((c) => c.edgeId).sort()).toEqual(['ab', 'ac']);
    });

    it('filters by handle type and handle id', () => {
      const f = setup();
      expect(f.service.getNodeConnections({ nodeId: 'a', type: 'source' })).toHaveLength(2);
      expect(f.service.getNodeConnections({ nodeId: 'a', type: 'target' })).toHaveLength(0);
      expect(f.service.getNodeConnections({ nodeId: 'a', type: 'source', handleId: 'x' }).map((c) => c.edgeId)).toEqual(['ac']);
      expect(f.service.getNodeConnections({ nodeId: 'b', type: 'target' }).map((c) => c.edgeId)).toEqual(['ab']);
    });

    it('follows edge changes', () => {
      const f = setup();
      f.edges.update((edges) => edges.filter((e) => e.id !== 'ab'));
      expect(f.service.getNodeConnections({ nodeId: 'b' })).toEqual([]);
    });
  });

  describe('matchesKey', () => {
    it('matches event.key and event.code', () => {
      expect(matchesKey({ key: ' ', code: 'Space' }, 'Space')).toBe(true);
      expect(matchesKey({ key: 'Shift', code: 'ShiftLeft' }, 'Shift')).toBe(true);
      expect(matchesKey({ key: 'Delete' }, ['Backspace', 'Delete'])).toBe(true);
      expect(matchesKey({ key: 'a', code: 'KeyA' }, 'Space')).toBe(false);
      expect(matchesKey({ key: 'a' }, null)).toBe(false);
    });
  });
});
