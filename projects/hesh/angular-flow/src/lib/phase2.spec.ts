import { TestBed } from '@angular/core/testing';
import { Position, getEdgeToolbarTransform } from '@xyflow/system';

import { getBackgroundPattern } from './components/plugins';
import { getNodeToolbarState } from './components/node-toolbar';
import { getResizeChanges } from './components/node-resizer';
import { edgeLabelBgCss, edgeLabelBoxStyle, edgeLabelTextCss } from './edges/base-edge.component';
import { getSimpleBezierPath } from './edges/simple-bezier';
import { createTestFlow, testNode } from './testing/test-props';
import { applyNodeChanges } from './utils';

describe('Phase 2', () => {
  afterEach(() => TestBed.resetTestingModule());

  describe('getResizeChanges', () => {
    const lookups = (f: ReturnType<typeof createTestFlow>) => {
      f.store.getNodeLookup();
      return { nodeLookup: f.store.nodeLookup as never, parentLookup: f.store.parentLookup as never, nodeOrigin: [0, 0] as [number, number] };
    };

    it('emits a position and a resizing dimension change that apply to the node', () => {
      const f = createTestFlow([testNode('a', 10, 10)]);
      const changes = getResizeChanges('a', { x: 0, y: 5, width: 150, height: 80 }, [], lookups(f));
      expect(changes).toEqual([
        { id: 'a', type: 'position', position: { x: 0, y: 5 } },
        { id: 'a', type: 'dimensions', resizing: true, setAttributes: true, dimensions: { width: 150, height: 80 } },
      ]);
      const [node] = applyNodeChanges(changes, f.nodes());
      expect(node).toMatchObject({ position: { x: 0, y: 5 }, width: 150, height: 80 });
    });

    it('only sets the width for a horizontal resize', () => {
      const f = createTestFlow([testNode('a', 0, 0)]);
      const changes = getResizeChanges('a', { width: 150, height: 40 }, [], lookups(f), 'horizontal');
      expect(changes).toEqual([
        { id: 'a', type: 'dimensions', resizing: true, setAttributes: 'width', dimensions: { width: 150, height: 40 } },
      ]);
      const [node] = applyNodeChanges(changes, f.nodes());
      expect(node.width).toBe(150);
    });

    it('moves the children of a resized node', () => {
      const f = createTestFlow([testNode('p', 0, 0), testNode('c', 10, 10, { parentId: 'p' })]);
      const changes = getResizeChanges(
        'p',
        { x: -20, y: 0, width: 120, height: 40 },
        [{ id: 'c', position: { x: 30, y: 10 } }],
        lookups(f),
      );
      expect(changes).toContainEqual({ id: 'c', type: 'position', position: { x: 30, y: 10 } });
    });
  });

  describe('getNodeToolbarState', () => {
    const options = { position: Position.Top, offset: 10, align: 'center' as const };
    const viewport = { x: 0, y: 0, zoom: 1 };
    const internal = (selected: boolean) => {
      TestBed.resetTestingModule();
      const f = createTestFlow([testNode('a', 100, 100, { selected }), testNode('b', 300, 100)]);
      f.store.getNodeLookup();
      return f.store.nodeLookup;
    };

    it('is visible only while its node is the only selected node', () => {
      const lookup = internal(true);
      const a = lookup.get('a')!;
      expect(getNodeToolbarState([a], 1, viewport, options).visible).toBe(true);
      expect(getNodeToolbarState([a], 2, viewport, options).visible).toBe(false);
      expect(getNodeToolbarState([lookup.get('b')!], 1, viewport, options).visible).toBe(false);
    });

    it('isVisible overrides the selection', () => {
      const lookup = internal(false);
      const a = lookup.get('a')!;
      expect(getNodeToolbarState([a], 0, viewport, { ...options, isVisible: true }).visible).toBe(true);
      expect(getNodeToolbarState([a], 1, viewport, { ...options, isVisible: false }).visible).toBe(false);
    });

    it('covers several nodes and sits above them', () => {
      const lookup = internal(false);
      const state = getNodeToolbarState([lookup.get('a')!, lookup.get('b')!], 0, viewport, { ...options, isVisible: true });
      expect(state.rect).toMatchObject({ x: 100, width: 300 });
      expect(state.zIndex).toBeGreaterThan(lookup.get('a')!.internals.z);
    });

    it('positions in screen space, so it does not scale with the zoom', () => {
      const a = internal(true).get('a')!;
      const zoomed = getNodeToolbarState([a], 1, { x: 10, y: 20, zoom: 2 }, options);
      // top center of the node: x = (100 + 50) * 2 + 10, y = 100 * 2 + 20 - offset
      expect(zoomed.transform).toBe('translate(310px, 210px) translate(-50%, -100%)');
    });
  });

  describe('edges', () => {
    it('getSimpleBezierPath puts the control points halfway', () => {
      const [path, labelX, labelY] = getSimpleBezierPath({
        sourceX: 0,
        sourceY: 0,
        sourcePosition: Position.Right,
        targetX: 100,
        targetY: 50,
        targetPosition: Position.Left,
      });
      expect(path).toBe('M0,0 C50,0 50,50 100,50');
      expect([labelX, labelY]).toEqual([50, 25]);
    });

    it('getEdgeToolbarTransform scales by 1 / zoom', () => {
      expect(getEdgeToolbarTransform(10, 20, 2)).toBe('translate(10px, 20px) scale(0.5) translate(-50%, -50%)');
    });

    it('maps SVG-style label styles to CSS', () => {
      expect(edgeLabelBgCss({ fill: '#fff', stroke: 'red' })).toEqual({
        'background-color': '#fff',
        'border-color': 'red',
        'border-style': 'solid',
      });
      expect(edgeLabelTextCss({ fill: 'blue', fontWeight: 700 })).toEqual({ color: 'blue', fontWeight: 700 });
    });

    it('only sets box styles that were given', () => {
      expect(edgeLabelBoxStyle({})).toEqual({});
      expect(edgeLabelBoxStyle({ showBg: false })).toEqual({ background: 'transparent' });
      expect(edgeLabelBoxStyle({ padding: [8, 4], borderRadius: 6 })).toEqual({ padding: '4px 8px', 'border-radius': '6px' });
    });
  });

  describe('getBackgroundPattern', () => {
    it('scales gap and size with the zoom and wraps the pattern origin', () => {
      const p = getBackgroundPattern([45, 30, 2], { variant: 'dots', gap: 20, offset: 0 });
      expect(p).toMatchObject({ x: 5, y: 30 % 40, width: 40, height: 40, radius: 1 });
    });

    it('accepts a gap and offset per axis', () => {
      const p = getBackgroundPattern([0, 0, 1], { variant: 'lines', gap: [10, 30], offset: [5, 0] });
      expect(p).toMatchObject({ width: 10, height: 30, translateX: 5 + 5, translateY: 15 });
      expect(p.path).toBe('M5 0 V30 M0 15 H10');
    });

    it('uses the size for a cross', () => {
      const p = getBackgroundPattern([0, 0, 1], { variant: 'cross', gap: 50, size: 10, offset: 0 });
      expect(p.path).toBe('M5 0 V10 M0 5 H10');
      expect(p.translateX).toBe(5);
    });
  });

  describe('portals and node counts', () => {
    it('adds and removes entries', () => {
      const f = createTestFlow();
      const entry = { template: {} as never };
      const remove = f.store.addPortal('viewport', entry);
      expect(f.store.portals.viewport()).toEqual([entry]);
      remove();
      expect(f.store.portals.viewport()).toEqual([]);
    });

    it('counts selected nodes and finds the highest z-index', () => {
      const f = createTestFlow([testNode('a', 0, 0, { selected: true }), testNode('b', 0, 0, { selected: true }), testNode('c', 0, 0)]);
      expect(f.store.selectedNodeCount()).toBe(2);
      expect(f.store.maxNodeZ()).toBeGreaterThanOrEqual(1000);
    });
  });
});
