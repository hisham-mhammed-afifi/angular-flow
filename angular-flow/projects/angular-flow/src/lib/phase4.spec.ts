import { TestBed } from '@angular/core/testing';
import { calculateNodePosition, infiniteExtent } from '@xyflow/system';

import { createTestFlow, testNode, type TestFlow } from './testing/test-props';
import type { Node } from './types';

/** Measures nodes like the ResizeObserver would: a fake DOM with a viewport and sized node elements. */
function measure(f: TestFlow, sizes: Record<string, { width: number; height: number }>): void {
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      m22 = 1;
    },
  );
  const dom = document.createElement('div');
  const viewport = document.createElement('div');
  viewport.className = 'xyflow__viewport';
  dom.appendChild(viewport);
  f.store.domNode = dom;
  const updates = new Map<string, { id: string; nodeElement: HTMLDivElement; force: boolean }>();
  for (const [id, size] of Object.entries(sizes)) {
    const el = document.createElement('div');
    Object.defineProperty(el, 'offsetWidth', { value: size.width });
    Object.defineProperty(el, 'offsetHeight', { value: size.height });
    viewport.appendChild(el);
    updates.set(id, { id, nodeElement: el, force: true });
  }
  f.store.updateNodeInternals(updates);
}

const group = (id: string, x: number, y: number, extra: Partial<Node> = {}) =>
  testNode(id, x, y, { type: 'group', width: 400, height: 300, measured: { width: 400, height: 300 }, ...extra });

describe('Phase 4: sub-flows', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  const nested = (): Node[] => [
    group('p', 100, 100),
    group('c', 50, 50, { parentId: 'p', width: 200, height: 150, measured: { width: 200, height: 150 } }),
    testNode('g', 10, 20, { parentId: 'c' }),
  ];

  describe('child nodes', () => {
    it('computes absolute positions through three levels', () => {
      const f = createTestFlow(nested());
      const lookup = f.store.getNodeLookup();
      expect(lookup.get('c')!.internals.positionAbsolute).toEqual({ x: 150, y: 150 });
      expect(lookup.get('g')!.internals.positionAbsolute).toEqual({ x: 160, y: 170 });
      expect(lookup.get('p')!.internals.isParent).toBe(true);
    });

    it('keeps parents below their children, also when the parent is selected', () => {
      const nodes = nested();
      nodes[0] = { ...nodes[0], selected: true };
      const lookup = createTestFlow(nodes).store.getNodeLookup();
      const z = (id: string) => lookup.get(id)!.internals.z;
      expect(z('c')).toBeGreaterThan(z('p'));
      expect(z('g')).toBeGreaterThan(z('c'));
    });

    it('stays correct after measuring when the nodes are in reverse order', () => {
      const f = createTestFlow([...nested()].reverse());
      measure(f, { p: { width: 400, height: 300 }, c: { width: 200, height: 150 }, g: { width: 100, height: 40 } });
      const lookup = f.store.getNodeLookup();
      expect(lookup.get('g')!.internals.positionAbsolute).toEqual({ x: 160, y: 170 });
    });
  });

  describe('order independence', () => {
    it('gives the same result when the parent comes after its children', () => {
      const a = createTestFlow(nested()).store.getNodeLookup();
      TestBed.resetTestingModule();
      const b = createTestFlow([...nested()].reverse()).store.getNodeLookup();
      for (const id of ['p', 'c', 'g']) {
        expect(b.get(id)!.internals.positionAbsolute).toEqual(a.get(id)!.internals.positionAbsolute);
        expect(b.get(id)!.internals.z).toBe(a.get(id)!.internals.z);
      }
      expect(b.get('p')!.internals.isParent).toBe(true);
    });
  });

  describe('extent: parent', () => {
    it('clamps a child that is placed outside its parent', () => {
      const f = createTestFlow([group('p', 0, 0), testNode('c', 900, 900, { parentId: 'p', extent: 'parent' })]);
      const c = f.store.getNodeLookup().get('c')!;
      expect(c.internals.positionAbsolute).toEqual({ x: 300, y: 260 });
    });

    it('clamps drag positions (calculateNodePosition, as used by XYDrag)', () => {
      const f = createTestFlow([group('p', 0, 0), testNode('c', 10, 10, { parentId: 'p', extent: 'parent' })]);
      const { position } = calculateNodePosition({
        nodeId: 'c',
        nextPosition: { x: 5000, y: -5000 },
        nodeLookup: f.store.getNodeLookup(),
        nodeExtent: infiniteExtent,
        nodeOrigin: [0, 0],
      });
      expect(position).toEqual({ x: 300, y: 0 });
    });
  });

  describe('expandParent', () => {
    const setup = () =>
      createTestFlow([
        group('p', 100, 100, { width: 300, height: 200, measured: { width: 300, height: 200 } }),
        testNode('c', 50, 50, { parentId: 'p', expandParent: true }),
        testNode('s', 10, 10, { parentId: 'p' }),
      ]);

    it('grows the parent when a child is dragged past its right and bottom edge', () => {
      const f = setup();
      const c = f.store.getNodeLookup().get('c')!;
      f.store.updateNodePositions(
        new Map([['c', { ...c, position: { x: 280, y: 190 }, internals: { ...c.internals, positionAbsolute: { x: 380, y: 290 } } }]]),
        true,
      );
      const p = f.service.getNode('p')!;
      expect(p.width).toBe(380);
      expect(p.height).toBe(230);
    });

    it('moves the parent and shifts the siblings when dragged to negative positions', () => {
      const f = setup();
      const c = f.store.getNodeLookup().get('c')!;
      f.store.updateNodePositions(
        new Map([['c', { ...c, position: { x: -30, y: 20 }, internals: { ...c.internals, positionAbsolute: { x: 70, y: 120 } } }]]),
        true,
      );
      // the child is clamped to 0, the parent expands to the child's absolute rect
      expect(f.service.getNode('c')!.position).toEqual({ x: 0, y: 20 });
      expect(f.service.getNode('p')!.position.x).toBe(70);
      expect(f.service.getNode('s')!.position.x).toBe(40);
    });

    it('emits parent dimension changes when a measured child outgrows its parent', () => {
      const f = setup();
      measure(f, { p: { width: 300, height: 200 }, c: { width: 400, height: 40 } });
      const changes = f.emitted.nodeChanges.mock.calls.flatMap((call) => call[0]);
      const parentChange = changes.find((ch: { id: string; type: string }) => ch.id === 'p' && ch.type === 'dimensions');
      expect(parentChange).toMatchObject({ setAttributes: true });
      expect(f.service.getNode('p')!.width).toBeGreaterThan(300);
    });
  });

  describe('changeParentNode', () => {
    it('keeps the absolute position when moved into a nested parent', () => {
      const f = createTestFlow([...nested(), testNode('x', 500, 500)]);
      f.service.changeParentNode('x', 'c');
      expect(f.service.getNode('x')).toMatchObject({ parentId: 'c', position: { x: 350, y: 350 } });
      expect(f.store.getNodeLookup().get('x')!.internals.positionAbsolute).toEqual({ x: 500, y: 500 });
    });

    it('works with a parent listed after the child', () => {
      const f = createTestFlow([testNode('x', 500, 500), group('p', 100, 100)]);
      f.service.changeParentNode('x', 'p');
      expect(f.service.getNode('x')!.position).toEqual({ x: 400, y: 400 });
    });
  });

  describe('zIndexMode', () => {
    const roots = (): Node[] => [
      group('a', 0, 0),
      testNode('a1', 10, 10, { parentId: 'a' }),
      group('b', 500, 0),
      testNode('b1', 10, 10, { parentId: 'b' }),
    ];
    const z = (f: TestFlow, id: string) => f.store.getNodeLookup().get(id)!.internals.z;

    it('basic puts children one above their parent', () => {
      const f = createTestFlow(roots());
      expect(z(f, 'a')).toBe(0);
      expect(z(f, 'a1')).toBe(1);
      expect(z(f, 'b')).toBe(0);
    });

    it('auto offsets every root parent so a group and its children stay together', () => {
      const f = createTestFlow(roots());
      f.inputs.zIndexMode.set('auto');
      expect(z(f, 'b')).toBeGreaterThan(z(f, 'a'));
      expect(z(f, 'a1')).toBeGreaterThan(z(f, 'a'));
      expect(z(f, 'b1')).toBeGreaterThan(z(f, 'b'));
    });

    it('manual uses the zIndex of the nodes and does not elevate selected ones', () => {
      const nodes = roots();
      nodes[0] = { ...nodes[0], selected: true, zIndex: 3 };
      const f = createTestFlow(nodes);
      f.inputs.zIndexMode.set('manual');
      expect(z(f, 'a')).toBe(3);
      expect(z(f, 'b')).toBe(0);
    });

    it('applies to edges: child edges are elevated in basic, plain in manual', () => {
      const f = createTestFlow(
        [group('a', 0, 0), testNode('a1', 10, 10, { parentId: 'a' }), testNode('a2', 10, 100, { parentId: 'a' })],
        [{ id: 'e', source: 'a1', target: 'a2', zIndex: 7 }],
      );
      f.store.getNodeLookup();
      expect(f.store.renderedEdges()[0].zIndex).toBe(7 + 1);
      f.inputs.zIndexMode.set('manual');
      expect(f.store.renderedEdges()[0].zIndex).toBe(7);
    });
  });
});
