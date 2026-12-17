import type { Edge, Node, NodeChange } from '@heshorg/angular-flow';

import { snapDraggedNode, type SnapState } from './helper-lines';
import { bridgeDeletedNodes } from './reconnect-around';

const e = (id: string, source: string, target: string, extra: Partial<Edge> = {}): Edge => ({ id, source, target, ...extra });

describe('bridgeDeletedNodes', () => {
  it('joins the neighbours of a deleted middle node', () => {
    const bridges = bridgeDeletedNodes([{ id: 'b' }], [e('a-b', 'a', 'b'), e('b-c', 'b', 'c')]);
    expect(bridges).toEqual([{ id: 'e-a-c', source: 'a', target: 'c', sourceHandle: undefined, targetHandle: undefined }]);
  });

  it('keeps the handles', () => {
    const [bridge] = bridgeDeletedNodes([{ id: 'b' }], [
      e('a-b', 'a', 'b', { sourceHandle: 'yes' }),
      e('b-c', 'b', 'c', { targetHandle: 'in2' }),
    ]);
    expect(bridge).toMatchObject({ source: 'a', sourceHandle: 'yes', target: 'c', targetHandle: 'in2' });
  });

  it('follows a chain of several deleted nodes', () => {
    const bridges = bridgeDeletedNodes([{ id: 'b' }, { id: 'c' }], [e('a-b', 'a', 'b'), e('b-c', 'b', 'c'), e('c-d', 'c', 'd')]);
    expect(bridges.map((b) => [b.source, b.target])).toEqual([['a', 'd']]);
  });

  it('does not guess when the deleted node has several ways out', () => {
    expect(bridgeDeletedNodes([{ id: 'b' }], [e('a-b', 'a', 'b'), e('b-c', 'b', 'c'), e('b-d', 'b', 'd')])).toEqual([]);
  });

  it('does nothing for a leaf, a root, or when the way ends in a deleted node', () => {
    expect(bridgeDeletedNodes([{ id: 'c' }], [e('b-c', 'b', 'c')])).toEqual([]);
    expect(bridgeDeletedNodes([{ id: 'a' }], [e('a-b', 'a', 'b')])).toEqual([]);
    expect(bridgeDeletedNodes([{ id: 'b' }, { id: 'c' }], [e('a-b', 'a', 'b'), e('b-c', 'b', 'c')])).toEqual([]);
  });

  it('skips a join that already exists, and bridges each incoming edge', () => {
    const existing = [e('x', 'a', 'c')];
    expect(bridgeDeletedNodes([{ id: 'b' }], [e('a-b', 'a', 'b'), e('b-c', 'b', 'c')], existing)).toEqual([]);
    const bridges = bridgeDeletedNodes([{ id: 'b' }], [e('a-b', 'a', 'b'), e('z-b', 'z', 'b'), e('b-c', 'b', 'c')]);
    expect(bridges.map((b) => b.source)).toEqual(['a', 'z']);
  });
});

describe('snapDraggedNode', () => {
  const node = (id: string, x: number, y: number): Node => ({ id, position: { x, y }, data: {} });
  const nodes = [node('a', 0, 0), node('b', 300, 200)];
  const size = () => ({ width: 100, height: 40 });
  const drag = (position: { x: number; y: number }, dragging = true): NodeChange[] => [
    { type: 'position', id: 'b', position, dragging },
  ];
  const posOf = (changes: NodeChange[]) => (changes[0] as { position: { x: number; y: number } }).position;

  it('snaps the left edges and reports the vertical line', () => {
    const { changes, lines } = snapDraggedNode(drag({ x: 3, y: 200 }), nodes, size);
    expect(posOf(changes)).toEqual({ x: 0, y: 200 });
    expect(lines).toEqual({ vertical: 0, horizontal: undefined });
  });

  it('snaps to the other node on both axes', () => {
    const { changes, lines } = snapDraggedNode(drag({ x: 2, y: -18 }), nodes, size);
    expect(posOf(changes).x).toBe(0);
    expect(lines.vertical).toBe(0);
  });

  it('leaves the position alone beyond the threshold, and ignores multi-moves', () => {
    expect(posOf(snapDraggedNode(drag({ x: 40, y: 90 }), nodes, size).changes)).toEqual({ x: 40, y: 90 });
    const two: NodeChange[] = [...drag({ x: 3, y: 0 }), { type: 'position', id: 'a', position: { x: 1, y: 1 }, dragging: true }];
    expect(snapDraggedNode(two, nodes, size).changes).toBe(two);
  });

  it('keeps the snapped position when the drag ends', () => {
    const state: SnapState = {};
    snapDraggedNode(drag({ x: 3, y: 200 }), nodes, size, state);
    const stop = snapDraggedNode(drag({ x: 4, y: 201 }, false), nodes, size, state);
    expect(posOf(stop.changes)).toEqual({ x: 0, y: 200 });
    expect(stop.lines).toEqual({});
    // and forgets it afterwards
    expect(posOf(snapDraggedNode(drag({ x: 4, y: 201 }, false), nodes, size, state).changes)).toEqual({ x: 4, y: 201 });
  });
});
