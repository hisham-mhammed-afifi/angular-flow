import type { Edge, Node } from '@heshorg/angular-flow';

export type LayoutEngine = 'dagre' | 'elk';
export type LayoutDirection = 'TB' | 'BT' | 'LR' | 'RL';

/** Loads an engine module: `() => import('@dagrejs/dagre')` or `() => import('elkjs/lib/elk.bundled.js')`. */
export type LayoutEngineLoader = () => Promise<unknown>;

export interface AutoLayoutOptions {
  engine: LayoutEngine;
  /** Where the flow runs to. Default `'TB'`. */
  direction?: LayoutDirection;
  /** Space between nodes of the same rank. Default 50. */
  nodeSpacing?: number;
  /** Space between ranks. Default 80. */
  layerSpacing?: number;
  /** Size for nodes that were not measured yet and have no `width` / `height`. Default 150 × 50. */
  defaultSize?: { width: number; height: number };
  /** Also set `sourcePosition` / `targetPosition` to match the direction. Default `true`. */
  setHandlePositions?: boolean;
  /** Extra ELK layout options, merged over the defaults (`engine: 'elk'` only). */
  elkOptions?: Record<string, string>;
  /**
   * One ELK port per handle id used by edges, so that edges leave a node at the right place and the handles keep their
   * order (`engine: 'elk'` only). Default `false`.
   */
  ports?: boolean;
  /** Loads the engine for this call instead of the one from `registerLayoutEngine`. */
  load?: LayoutEngineLoader;
}

const loaders = new Map<LayoutEngine, LayoutEngineLoader>();

/**
 * Tells `autoLayout` how to load an engine (`null` forgets it). You write the `import()`, so your bundler only needs the engine you
 * actually installed, and it ends up in a lazy chunk:
 *
 * ```ts
 * registerLayoutEngine('dagre', () => import('@dagrejs/dagre'));
 * registerLayoutEngine('elk', () => import('elkjs/lib/elk.bundled.js'));
 * ```
 */
export function registerLayoutEngine(engine: LayoutEngine, load: LayoutEngineLoader | null): void {
  if (load) loaders.set(engine, load);
  else loaders.delete(engine);
}

const cache = new Map<LayoutEngineLoader, Promise<unknown>>();

function loadEngine(engine: LayoutEngine, load?: LayoutEngineLoader): Promise<any> {
  const loader = load ?? loaders.get(engine);
  if (!loader) {
    const pkg = engine === 'dagre' ? '@dagrejs/dagre' : 'elkjs/lib/elk.bundled.js';
    return Promise.reject(
      new Error(
        `autoLayout: the "${engine}" engine is not registered. Install it and call ` +
          `registerLayoutEngine('${engine}', () => import('${pkg}')) once at startup.`,
      ),
    );
  }
  let promise = cache.get(loader);
  if (!promise) {
    promise = loader().then((m: any) => m?.default ?? m);
    cache.set(loader, promise);
  }
  return promise;
}

interface Box {
  id: string;
  width: number;
  height: number;
}

const POSITIONS = {
  TB: ['bottom', 'top'],
  BT: ['top', 'bottom'],
  LR: ['right', 'left'],
  RL: ['left', 'right'],
} as const;

const ELK_DIRECTION = { TB: 'DOWN', BT: 'UP', LR: 'RIGHT', RL: 'LEFT' } as const;

function sizeOf(node: Node, fallback: { width: number; height: number }) {
  return {
    width: node.measured?.width ?? node.width ?? fallback.width,
    height: node.measured?.height ?? node.height ?? fallback.height,
  };
}

/**
 * Arranges nodes with dagre or ELK and returns new nodes with the new positions. Edges are not changed.
 *
 * Only top-level nodes are laid out: children keep their position inside their parent, and an edge to a child counts
 * as an edge to its top-level ancestor. Hidden nodes are left alone.
 */
export async function autoLayout<N extends Node = Node>(
  nodes: N[],
  edges: Edge[],
  options: AutoLayoutOptions,
): Promise<N[]> {
  const direction = options.direction ?? 'TB';
  const fallback = options.defaultSize ?? { width: 150, height: 50 };
  const nodeSpacing = options.nodeSpacing ?? 50;
  const layerSpacing = options.layerSpacing ?? 80;
  const engine = await loadEngine(options.engine, options.load);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const rootOf = (id: string): string | undefined => {
    let node = byId.get(id);
    const seen = new Set<string>();
    while (node?.parentId && byId.has(node.parentId) && !seen.has(node.id)) {
      seen.add(node.id);
      node = byId.get(node.parentId);
    }
    return node?.id;
  };
  const layoutNodes = nodes.filter((n) => !n.parentId && !n.hidden);
  const ids = new Set(layoutNodes.map((n) => n.id));
  const boxes: Box[] = layoutNodes.map((n) => ({ id: n.id, ...sizeOf(n, fallback) }));
  const links = edges
    .filter((e) => !e.hidden)
    .map((e) => ({ edge: e, source: rootOf(e.source), target: rootOf(e.target) }))
    .filter((l): l is { edge: Edge; source: string; target: string } =>
      !!l.source && !!l.target && l.source !== l.target && ids.has(l.source) && ids.has(l.target),
    );

  const topLeft = new Map<string, { x: number; y: number }>();
  if (options.engine === 'dagre') {
    const g = new engine.graphlib.Graph();
    g.setGraph({ rankdir: direction, nodesep: nodeSpacing, ranksep: layerSpacing });
    g.setDefaultEdgeLabel(() => ({}));
    for (const b of boxes) g.setNode(b.id, { width: b.width, height: b.height });
    for (const l of links) g.setEdge(l.source, l.target);
    engine.layout(g);
    for (const b of boxes) {
      const p = g.node(b.id);
      topLeft.set(b.id, { x: p.x - b.width / 2, y: p.y - b.height / 2 });
    }
  } else {
    const side = { TB: ['SOUTH', 'NORTH'], BT: ['NORTH', 'SOUTH'], LR: ['EAST', 'WEST'], RL: ['WEST', 'EAST'] }[direction];
    // ELK orders ports clockwise: top to bottom on the east side, bottom to top on the west side, and so on.
    const reversed = (s: string) => s === 'WEST' || s === 'SOUTH';
    const portOrder = new Map<string, { out: string[]; in: string[] }>();
    const order = (id: string) => {
      let o = portOrder.get(id);
      if (!o) portOrder.set(id, (o = { out: [], in: [] }));
      return o;
    };
    if (options.ports) {
      for (const n of layoutNodes) {
        for (const h of n.handles ?? []) {
          const list = h.type === 'source' ? order(n.id).out : order(n.id).in;
          if (!list.includes(h.id ?? '')) list.push(h.id ?? '');
        }
      }
      for (const l of links) {
        const out = order(l.source).out;
        const inn = order(l.target).in;
        const sh = l.edge.sourceHandle ?? '';
        const th = l.edge.targetHandle ?? '';
        if (!out.includes(sh)) out.push(sh);
        if (!inn.includes(th)) inn.push(th);
      }
    }
    const portId = (node: string, kind: 'out' | 'in', handle: string) => `${node}:${kind}:${handle}`;
    const ports = (id: string) => {
      const o = portOrder.get(id);
      if (!o) return undefined;
      const make = (kind: 'out' | 'in', list: string[], s: string) =>
        (reversed(s) ? [...list].reverse() : list).map((h, index) => ({
          id: portId(id, kind, h),
          layoutOptions: { 'port.side': s, 'port.index': String(index) },
        }));
      return [...make('out', o.out, side[0]), ...make('in', o.in, side[1])];
    };
    const graph = {
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': ELK_DIRECTION[direction],
        'elk.spacing.nodeNode': String(nodeSpacing),
        'elk.layered.spacing.nodeNodeBetweenLayers': String(layerSpacing),
        ...options.elkOptions,
      },
      children: boxes.map((b) => ({
        id: b.id,
        width: b.width,
        height: b.height,
        ...(options.ports ? { ports: ports(b.id), layoutOptions: { 'elk.portConstraints': 'FIXED_ORDER' } } : {}),
      })),
      edges: links.map((l) => ({
        id: l.edge.id,
        sources: [options.ports ? portId(l.source, 'out', l.edge.sourceHandle ?? '') : l.source],
        targets: [options.ports ? portId(l.target, 'in', l.edge.targetHandle ?? '') : l.target],
      })),
    };
    const result = await new engine().layout(graph);
    for (const c of result.children ?? []) topLeft.set(c.id, { x: c.x ?? 0, y: c.y ?? 0 });
  }

  const [sourcePosition, targetPosition] = POSITIONS[direction];
  return nodes.map((n) => {
    const p = topLeft.get(n.id);
    if (!p) return n;
    const next = { ...n, position: p };
    return (options.setHandlePositions ?? true)
      ? ({ ...next, sourcePosition, targetPosition } as N)
      : next;
  });
}
