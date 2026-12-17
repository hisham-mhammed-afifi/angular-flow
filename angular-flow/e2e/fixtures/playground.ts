import type { Page } from '@playwright/test';
import type { Edge, Node } from '@heshorg/angular-flow';

// Types only: the page itself lives in the demo and is not importable from here without Angular.
export interface PlaygroundConfig {
  inputs?: Record<string, unknown>;
  nodes?: Node[];
  edges?: Edge[];
}

/** URL of the hidden test route (`projects/demo/src/app/e2e/playground-page.ts`) for a config. */
export function playgroundUrl(config: PlaygroundConfig): string {
  const c = Buffer.from(JSON.stringify(config), 'utf8').toString('base64url');
  return `/e2e/playground?c=${c}`;
}

const node = (id: string, x: number, y: number, extra: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: `Node ${id}` },
  ...extra,
});

/** `n` nodes in a row, each linked to the next. */
export function chain(n: number, gap = 200): { nodes: Node[]; edges: Edge[] } {
  const nodes = Array.from({ length: n }, (_, i) => node(String(i + 1), i * gap, 0));
  const edges = nodes.slice(1).map((target, i): Edge => ({ id: `e${i + 1}-${i + 2}`, source: nodes[i].id, target: target.id }));
  return { nodes, edges };
}

/** A `cols` × `rows` grid without edges. */
export function grid(cols: number, rows: number, gap = 200): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) nodes.push(node(`${r}-${c}`, c * gap, r * gap * 0.6));
  return { nodes, edges: [] };
}

export const twoNodes = (): { nodes: Node[]; edges: Edge[] } => ({
  nodes: [node('a', 0, 0), node('b', 300, 120)],
  edges: [],
});

interface E2eWindow {
  __e2e: { flow: { getNodes(): { id: string; position: { x: number; y: number }; [k: string]: unknown }[]; getEdges(): { id: string; source: string; target: string }[] }; events: { name: string; detail: unknown }[] };
}

/** The events the playground recorded, in order. */
export const playgroundEvents = (page: Page) => page.evaluate(() => (window as unknown as E2eWindow).__e2e.events);

/** The nodes of the playground flow, read from its `FlowService`. */
export const playgroundNodes = (page: Page) => page.evaluate(() => (window as unknown as E2eWindow).__e2e.flow.getNodes());

/** The edges of the playground flow, read from its `FlowService`. */
export const playgroundEdges = (page: Page) => page.evaluate(() => (window as unknown as E2eWindow).__e2e.flow.getEdges());
