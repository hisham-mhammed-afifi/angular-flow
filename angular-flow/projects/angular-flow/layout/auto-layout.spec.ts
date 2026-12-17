import type { Edge, Node } from '@heshorg/angular-flow';

import { autoLayout, registerLayoutEngine } from './auto-layout';

const n = (id: string, extra: Partial<Node> = {}): Node => ({
  id,
  position: { x: 0, y: 0 },
  data: {},
  width: 100,
  height: 40,
  ...extra,
});
const e = (source: string, target: string, extra: Partial<Edge> = {}): Edge => ({
  id: `${source}-${target}${extra.sourceHandle ?? ''}`,
  source,
  target,
  ...extra,
});

describe('autoLayout', () => {
  beforeEach(() => {
    registerLayoutEngine('dagre', () => import('@dagrejs/dagre'));
    registerLayoutEngine('elk', () => import('elkjs/lib/elk.bundled.js'));
  });

  const chain = [n('a'), n('b'), n('c')];
  const chainEdges = [e('a', 'b'), e('b', 'c')];

  for (const engine of ['dagre', 'elk'] as const) {
    describe(engine, () => {
      it('lays a chain out top to bottom', async () => {
        const out = await autoLayout(chain, chainEdges, { engine, direction: 'TB' });
        const y = out.map((x) => x.position.y);
        expect(y[0]).toBeLessThan(y[1]);
        expect(y[1]).toBeLessThan(y[2]);
        expect(out[0].position.x).toBeCloseTo(out[1].position.x);
        expect(out[0].targetPosition).toBe('top');
        expect(out[0].sourcePosition).toBe('bottom');
      });

      it('lays a chain out left to right with the matching handle positions', async () => {
        const out = await autoLayout(chain, chainEdges, { engine, direction: 'LR' });
        expect(out[0].position.x).toBeLessThan(out[1].position.x);
        expect(out[1].position.x).toBeLessThan(out[2].position.x);
        expect(out[0].sourcePosition).toBe('right');
        expect(out[0].targetPosition).toBe('left');
      });

      it('right to left and bottom to top reverse the order', async () => {
        const rl = await autoLayout(chain, chainEdges, { engine, direction: 'RL' });
        expect(rl[0].position.x).toBeGreaterThan(rl[2].position.x);
        const bt = await autoLayout(chain, chainEdges, { engine, direction: 'BT' });
        expect(bt[0].position.y).toBeGreaterThan(bt[2].position.y);
      });

      it('respects the layer spacing', async () => {
        const out = await autoLayout(chain, chainEdges, { engine, direction: 'TB', layerSpacing: 200 });
        expect(out[1].position.y - out[0].position.y).toBeCloseTo(40 + 200);
      });

      it('respects the node spacing', async () => {
        const out = await autoLayout([n('a'), n('b'), n('c')], [e('a', 'b'), e('a', 'c')], {
          engine,
          direction: 'TB',
          nodeSpacing: 120,
        });
        expect(Math.abs(out[2].position.x - out[1].position.x)).toBeCloseTo(100 + 120);
      });

      it('uses measured sizes, then defaultSize', async () => {
        const nodes = [n('a', { width: undefined, height: undefined, measured: { width: 100, height: 100 } }), n('b', { width: undefined, height: undefined })];
        const out = await autoLayout(nodes, [e('a', 'b')], { engine, direction: 'TB', layerSpacing: 10, defaultSize: { width: 60, height: 20 } });
        expect(out[1].position.y - out[0].position.y).toBeCloseTo(110);
      });

      it('can leave the handle positions alone', async () => {
        const out = await autoLayout(chain, chainEdges, { engine, setHandlePositions: false });
        expect(out[0].sourcePosition).toBeUndefined();
      });

      it('does not touch children or hidden nodes, and does not mutate the input', async () => {
        const nodes = [
          n('g', { width: 300, height: 200 }),
          n('child', { parentId: 'g', position: { x: 20, y: 30 } }),
          n('x'),
          n('h', { hidden: true, position: { x: 7, y: 7 } }),
        ];
        const before = JSON.stringify(nodes);
        // an edge to the child counts as an edge to its group
        const out = await autoLayout(nodes, [e('x', 'child')], { engine, direction: 'LR' });
        expect(JSON.stringify(nodes)).toBe(before);
        expect(out[1]).toBe(nodes[1]);
        expect(out[3]).toBe(nodes[3]);
        expect(out[2].position.x).toBeLessThan(out[0].position.x);
      });

      it('ignores edges to unknown nodes', async () => {
        const out = await autoLayout([n('a')], [e('a', 'nope')], { engine });
        expect(out).toHaveLength(1);
      });
    });
  }

  it('elk ports keep the handle order and edges go to the right row', async () => {
    const nodes = [n('q', { height: 120 }), n('t1'), n('t2'), n('t3')];
    const edges = [
      e('q', 't3', { sourceHandle: 'c' }),
      e('q', 't1', { sourceHandle: 'a' }),
      e('q', 't2', { sourceHandle: 'b' }),
    ];
    const withHandles = nodes.map((x) =>
      x.id === 'q'
        ? ({ ...x, handles: ['a', 'b', 'c'].map((id) => ({ id, type: 'source', position: 'right', x: 0, y: 0 })) } as Node)
        : x,
    );
    const out = await autoLayout(withHandles, edges, { engine: 'elk', direction: 'LR', ports: true });
    const y = (id: string) => out.find((x) => x.id === id)!.position.y;
    expect(y('t1')).toBeLessThan(y('t2'));
    expect(y('t2')).toBeLessThan(y('t3'));
  });

  it('explains how to register a missing engine', async () => {
    registerLayoutEngine('dagre', null);
    await expect(autoLayout([n('a')], [], { engine: 'dagre' })).rejects.toThrow(
      "registerLayoutEngine('dagre', () => import('@dagrejs/dagre'))",
    );
  });

  it('a per-call loader wins over the registry', async () => {
    const dagre = await import('@dagrejs/dagre');
    let called = 0;
    const out = await autoLayout(chain, chainEdges, {
      engine: 'dagre',
      load: async () => {
        called++;
        return dagre;
      },
    });
    expect(called).toBe(1);
    expect(out).toHaveLength(3);
  });
});
