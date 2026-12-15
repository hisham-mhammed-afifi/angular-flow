import { TestBed } from '@angular/core/testing';

import { createTestFlow, testNode } from './testing/test-props';

const selectedIds = (items: { id: string; selected?: boolean }[]) => items.filter((i) => i.selected).map((i) => i.id);

describe('FlowStore', () => {
  afterEach(() => TestBed.resetTestingModule());

  describe('changes', () => {
    it('applies node changes and emits them', () => {
      const f = createTestFlow([testNode('a', 0, 0)]);
      const changes = [{ id: 'a', type: 'position' as const, position: { x: 10, y: 20 } }];
      f.store.triggerNodeChanges(changes);
      expect(f.nodes()[0].position).toEqual({ x: 10, y: 20 });
      expect(f.emitted.nodeChanges).toHaveBeenCalledWith(changes);
    });

    it('applies edge changes and emits them', () => {
      const f = createTestFlow([], [{ id: 'e', source: 'a', target: 'b' }]);
      f.store.triggerEdgeChanges([{ id: 'e', type: 'select', selected: true }]);
      expect(f.edges()[0].selected).toBe(true);
      expect(f.emitted.edgeChanges).toHaveBeenCalledOnce();
    });

    it('ignores empty change lists', () => {
      const f = createTestFlow([testNode('a', 0, 0)]);
      const before = f.nodes();
      f.store.triggerNodeChanges([]);
      f.store.triggerEdgeChanges([]);
      expect(f.nodes()).toBe(before);
      expect(f.emitted.nodeChanges).not.toHaveBeenCalled();
      expect(f.emitted.edgeChanges).not.toHaveBeenCalled();
    });
  });

  describe('selection', () => {
    const setup = () =>
      createTestFlow(
        [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 400, 0, { selectable: false })],
        [{ id: 'ab', source: 'a', target: 'b' }],
      );

    it('selects one node and deselects the others', () => {
      const f = setup();
      f.store.selectNodes(['a']);
      f.store.selectNodes(['b']);
      expect(selectedIds(f.nodes())).toEqual(['b']);
    });

    it('selecting nodes clears selected edges, selecting edges clears nodes', () => {
      const f = setup();
      f.store.selectEdges(['ab']);
      expect(selectedIds(f.edges())).toEqual(['ab']);
      f.store.selectNodes(['a']);
      expect(selectedIds(f.edges())).toEqual([]);
      f.store.selectEdges(['ab']);
      expect(selectedIds(f.nodes())).toEqual([]);
    });

    it('unselectNodesAndEdges clears everything', () => {
      const f = setup();
      f.store.selectNodes(['a']);
      f.store.unselectNodesAndEdges();
      expect(selectedIds(f.nodes())).toEqual([]);
    });

    it('handleNodeSelection selects a node', () => {
      const f = setup();
      f.store.handleNodeSelection('a');
      expect(selectedIds(f.nodes())).toEqual(['a']);
    });

    it('handleNodeSelection ignores nodes with selectable: false', () => {
      const f = setup();
      f.store.handleNodeSelection('c');
      expect(selectedIds(f.nodes())).toEqual([]);
    });

    it('handleNodeSelection does nothing when elementsSelectable is off', () => {
      const f = setup();
      f.inputs.elementsSelectable.set(false);
      f.store.handleNodeSelection('a');
      expect(selectedIds(f.nodes())).toEqual([]);
    });

    it('does not deselect a selected node on toggle without multi-select', () => {
      const f = setup();
      f.store.handleNodeSelection('a');
      f.store.handleNodeSelection('a', { toggle: true });
      expect(selectedIds(f.nodes())).toEqual(['a']);
    });
  });

  describe('multi-select', () => {
    it('adds to the selection when multi-select is active', () => {
      const f = createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)]);
      f.store.handleNodeSelection('a');
      f.store.multiSelectionActive.set(true);
      f.store.handleNodeSelection('b');
      expect(selectedIds(f.nodes())).toEqual(['a', 'b']);
    });

    it('toggles a selected node off with multi-select and toggle', () => {
      const f = createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)]);
      f.store.selectNodes(['a', 'b']);
      f.store.handleNodeSelection('a', { toggle: true, multi: true });
      expect(selectedIds(f.nodes())).toEqual(['b']);
    });

    it('selectNodes with additive keeps the earlier selection', () => {
      const f = createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)]);
      f.store.selectNodes(['a']);
      f.store.selectNodes(['b'], { additive: true });
      expect(selectedIds(f.nodes())).toEqual(['a', 'b']);
    });

    it('edges toggle with multi-select', () => {
      const f = createTestFlow([], [{ id: 'e', source: 'a', target: 'b' }]);
      f.store.renderedEdges(); // syncs the edge lookup
      f.store.handleEdgeSelection('e');
      expect(selectedIds(f.edges())).toEqual(['e']);
      f.store.renderedEdges();
      f.store.multiSelectionActive.set(true);
      f.store.handleEdgeSelection('e');
      expect(selectedIds(f.edges())).toEqual([]);
    });
  });

  describe('box select', () => {
    const setup = () =>
      createTestFlow(
        [testNode('a', 0, 0), testNode('b', 150, 0), testNode('far', 1000, 1000)],
        [
          { id: 'ab', source: 'a', target: 'b' },
          { id: 'a-far', source: 'a', target: 'far' },
        ],
      );

    it('selects nodes inside the rectangle and the edges between them', () => {
      const f = setup();
      f.store.selectInRect({ x: -10, y: -10, width: 400, height: 100 }, false);
      expect(selectedIds(f.nodes())).toEqual(['a', 'b']);
      expect(selectedIds(f.edges())).toEqual(['ab']);
    });

    it('replaces the selection when not additive', () => {
      const f = setup();
      f.store.selectNodes(['far']);
      f.store.selectInRect({ x: -10, y: -10, width: 400, height: 100 }, false);
      expect(selectedIds(f.nodes())).toEqual(['a', 'b']);
    });

    it('keeps the earlier selection when additive', () => {
      const f = setup();
      f.store.selectNodes(['far']);
      f.store.selectInRect({ x: -10, y: -10, width: 400, height: 100 }, true);
      expect(selectedIds(f.nodes())).toEqual(['a', 'b', 'far']);
    });
  });

  describe('delete', () => {
    const setup = () =>
      createTestFlow(
        [testNode('a', 0, 0), testNode('b', 200, 0), testNode('locked', 400, 0, { deletable: false })],
        [
          { id: 'ab', source: 'a', target: 'b' },
          { id: 'b-locked', source: 'b', target: 'locked' },
          { id: 'ee', source: 'a', target: 'b', deletable: false },
        ],
      );

    it('deletes selected nodes together with their connected edges', async () => {
      const f = setup();
      f.store.selectNodes(['a']);
      const deleted = await f.store.deleteSelected();
      expect(deleted.nodes.map((n) => n.id)).toEqual(['a']);
      expect(f.nodes().map((n) => n.id)).toEqual(['b', 'locked']);
      // the edge with deletable: false stays, even though its node was deleted
      expect(f.edges().map((e) => e.id)).toEqual(['b-locked', 'ee']);
    });

    it('keeps nodes with deletable: false', async () => {
      const f = setup();
      f.store.selectNodes(['locked']);
      const deleted = await f.store.deleteSelected();
      expect(deleted.nodes).toEqual([]);
      expect(f.nodes().map((n) => n.id)).toContain('locked');
    });

    it('keeps edges with deletable: false', async () => {
      const f = setup();
      f.store.selectEdges(['ee']);
      const deleted = await f.store.deleteSelected();
      expect(deleted.edges).toEqual([]);
      expect(f.edges().map((e) => e.id)).toContain('ee');
    });

    it('deletes selected edges only', async () => {
      const f = setup();
      f.store.selectEdges(['ab']);
      await f.store.deleteSelected();
      expect(f.edges().map((e) => e.id)).toEqual(['b-locked', 'ee']);
      expect(f.nodes()).toHaveLength(3);
    });
  });

  describe('auto-connect', () => {
    it('adds an edge with the default edge options', () => {
      const f = createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)]);
      f.inputs.defaultEdgeOptions.set({ animated: true, type: 'step' });
      const connection = { source: 'a', target: 'b', sourceHandle: null, targetHandle: null };
      f.store.onConnect(connection);
      expect(f.emitted.connect).toHaveBeenCalledWith(connection);
      expect(f.edges()).toHaveLength(1);
      expect(f.edges()[0]).toMatchObject({ source: 'a', target: 'b', animated: true, type: 'step' });
    });

    it('does not add the same connection twice', () => {
      const f = createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)]);
      const connection = { source: 'a', target: 'b', sourceHandle: null, targetHandle: null };
      f.store.onConnect(connection);
      f.store.onConnect(connection);
      expect(f.edges()).toHaveLength(1);
    });

    it('only emits when autoConnect is off', () => {
      const f = createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)]);
      f.inputs.autoConnect.set(false);
      f.store.onConnect({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null });
      expect(f.emitted.connect).toHaveBeenCalledOnce();
      expect(f.edges()).toEqual([]);
    });
  });

  describe('elevateEdgesOnSelect', () => {
    const setup = () => {
      const f = createTestFlow(
        [testNode('a', 0, 0), testNode('b', 200, 100)],
        [{ id: 'ab', source: 'a', target: 'b', selected: true }],
      );
      f.store.getNodeLookup();
      return f;
    };

    it('does not raise a selected edge by default', () => {
      const f = setup();
      expect(f.store.renderedEdges()[0].zIndex).toBe(0);
    });

    it('raises a selected edge when enabled', () => {
      const f = setup();
      f.inputs.elevateEdgesOnSelect.set(true);
      expect(f.store.renderedEdges()[0].zIndex).toBeGreaterThanOrEqual(1000);
    });
  });
});
