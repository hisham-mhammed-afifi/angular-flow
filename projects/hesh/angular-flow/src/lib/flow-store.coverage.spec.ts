import { TestBed } from '@angular/core/testing';
import { ConnectionMode } from '@xyflow/system';

import { createTestFlow, testNode } from './testing/test-props';

describe('FlowStore: helpers passed to @xyflow/system', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = () => createTestFlow([testNode('a', 0, 0), testNode('b', 200, 0)], [{ id: 'e', source: 'a', target: 'b' }]);

  it('hands XYDrag the state and callbacks that act on the store', () => {
    const f = setup();
    const items = f.store.dragStoreItems();
    expect(items.nodes.map((n) => n.id)).toEqual(['a', 'b']);
    expect(items.edges).toHaveLength(1);
    expect(items.transform).toEqual([0, 0, 1]);
    expect(items.nodeDragThreshold).toBe(1);

    const panBy = vi.spyOn(f.store, 'panBy').mockResolvedValue(true);
    void items.panBy({ x: 1, y: 2 });
    expect(panBy).toHaveBeenCalledWith({ x: 1, y: 2 });

    const unselect = vi.spyOn(f.store, 'unselectNodesAndEdges');
    items.unselectNodesAndEdges({ nodes: [] });
    expect(unselect).toHaveBeenCalledWith({ nodes: [] });

    const queue = vi.spyOn(f.store, 'queueNodePositions');
    items.updateNodePositions(new Map(), false);
    expect(queue).toHaveBeenCalledWith(expect.any(Map), false);

    items.onError('a', 'bad');
    expect(f.emitted.error).toHaveBeenCalledWith({ id: 'a', message: 'bad' });
  });

  it('forwards the drag events to the flow outputs', () => {
    const f = setup();
    const props = f.store.props as unknown as Record<string, { emit: ReturnType<typeof vi.fn> }>;
    for (const name of ['nodeDragStart', 'nodeDrag', 'nodeDragStop', 'selectionDragStart', 'selectionDrag', 'selectionDragStop']) {
      props[name] = { emit: vi.fn() };
    }
    const items = f.store.dragStoreItems();
    const event = new MouseEvent('mousemove');
    const node = f.nodes()[0];
    items.onNodeDragStart(event, node, [node]);
    items.onNodeDrag(event, node, [node]);
    items.onNodeDragStop(event, node, [node]);
    items.onSelectionDragStart(event, [node]);
    items.onSelectionDrag(event, [node]);
    items.onSelectionDragStop(event, [node]);
    expect(props['nodeDragStart'].emit).toHaveBeenCalledWith({ event, node, nodes: [node] });
    expect(props['nodeDrag'].emit).toHaveBeenCalledTimes(1);
    expect(props['nodeDragStop'].emit).toHaveBeenCalledTimes(1);
    expect(props['selectionDragStart'].emit).toHaveBeenCalledWith({ event, nodes: [node] });
    expect(props['selectionDrag'].emit).toHaveBeenCalledTimes(1);
    expect(props['selectionDragStop'].emit).toHaveBeenCalledTimes(1);
  });

  it('hands XYHandle the state and a connection setter that can be cancelled', () => {
    const f = setup();
    const params = f.store.handlePointerDownParams();
    expect(params.connectionMode).toBe(ConnectionMode.Strict);
    expect(params.flowId).toBe(f.store.flowId);
    expect(params.getTransform()).toEqual([0, 0, 1]);
    expect(params.getFromHandle()).toBeNull();

    const pan = vi.spyOn(f.store, 'panBy').mockResolvedValue(true);
    void params.panBy({ x: 3, y: 4 });
    expect(pan).toHaveBeenCalledWith({ x: 3, y: 4 });

    const fromHandle = { nodeId: 'a', id: null, type: 'source' };
    params.updateConnection({ inProgress: true, fromHandle } as never);
    expect(f.store.connection().inProgress).toBe(true);
    expect(params.getFromHandle()).toBe(fromHandle);
    params.cancelConnection();
    expect(f.store.connection().inProgress).toBe(false);
  });

  it('combines the validation of the flow and of a handle', () => {
    const f = setup();
    expect(f.store.combineValidation()).toBeUndefined();
    const handle = vi.fn(() => false);
    const combined = f.store.combineValidation(handle)!;
    expect(combined({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null })).toBe(false);
    expect(handle).toHaveBeenCalled();
    expect(f.store.connectionMode()).toBe(ConnectionMode.Strict);
  });
});

describe('FlowStore: viewport without a pan and zoom instance', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('resolves false for viewport moves before the flow is rendered', async () => {
    const f = createTestFlow([testNode('a', 0, 0)]);
    expect(await f.store.fitView()).toBe(false);
    expect(await f.store.zoomIn()).toBe(false);
    expect(await f.store.zoomOut()).toBe(false);
    expect(await f.store.zoomTo(2)).toBe(false);
    expect(await f.store.setViewport({ x: 0, y: 0, zoom: 1 })).toBe(false);
    expect(await f.service.fitView({ nodes: [{ id: 'a' }] })).toBe(false);
    expect(await f.service.fitBounds({ x: 0, y: 0, width: 100, height: 100 })).toBe(false);
    expect(await f.store.panBy({ x: 10, y: 10 })).toBe(false);
  });

  it('converts between screen and flow positions through the transform', () => {
    const f = createTestFlow();
    f.store.transform.set([100, 50, 2]);
    expect(f.service.screenToFlowPosition({ x: 120, y: 70 })).toEqual({ x: 10, y: 10 });
    expect(f.service.flowToScreenPosition({ x: 10, y: 10 })).toEqual({ x: 120, y: 70 });
    f.inputs.snapToGrid.set(true);
    f.inputs.snapGrid.set([20, 20]);
    expect(f.service.screenToFlowPosition({ x: 125, y: 72 })).toEqual({ x: 20, y: 20 });
    expect(f.service.screenToFlowPosition({ x: 125, y: 72 }, { snapToGrid: false })).toEqual({ x: 12.5, y: 11 });
  });
});

describe('FlowService: readers and the remaining helpers', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('reads the node list, the viewport and the zoom', () => {
    const f = createTestFlow([testNode('a', 0, 0), testNode('b', 10, 10)], [{ id: 'e', source: 'a', target: 'b' }]);
    expect(f.service.nodes().map((n) => n.id)).toEqual(['a', 'b']);
    expect(f.service.edges()).toHaveLength(1);
    expect(f.service.getInternalNode('a')?.id).toBe('a');
    expect(f.service.getInternalNode('nope')).toBeUndefined();
    f.store.transform.set([5, 6, 1.5]);
    expect(f.service.getZoom()).toBe(1.5);
    expect(f.service.getViewport()).toEqual({ x: 5, y: 6, zoom: 1.5 });
    expect(f.service.ready()).toBe(false);
  });

  it('asks the store to measure a node again', () => {
    const f = createTestFlow([testNode('a', 0, 0), testNode('b', 10, 10)]);
    const request = vi.spyOn(f.store, 'requestNodeUpdate');
    f.service.updateNodeInternals('a');
    f.service.updateNodeInternals(['a', 'b']);
    expect(request.mock.calls.map(([id]) => id)).toEqual(['a', 'a', 'b']);
  });
});
