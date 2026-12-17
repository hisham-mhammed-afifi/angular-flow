import { expect, type Locator, type Page } from '@playwright/test';

export interface Point {
  x: number;
  y: number;
}
export interface ViewportState extends Point {
  zoom: number;
}
export type Modifier = 'Shift' | 'Control' | 'Alt' | 'Meta';

export interface DragOptions {
  /** Pointer moves after the first nudge. Small steps matter: one big jump is partly swallowed by the drag threshold. */
  steps?: number;
  modifiers?: Modifier[];
  button?: 'left' | 'right' | 'middle';
}

/** Page object of one `<ng-flow>`. Use `new FlowPage(page, page.getByTestId('flow-a'))` for the second flow of `two-flows`. */
export class FlowPage {
  readonly root: Locator;
  readonly nodes: Locator;
  readonly edges: Locator;
  readonly minimapNodes: Locator;
  readonly selectionRect: Locator;
  readonly liveRegion: Locator;
  readonly pane: Locator;
  readonly controls: { zoomIn: Locator; zoomOut: Locator; fit: Locator; lock: Locator };

  constructor(
    readonly page: Page,
    root?: Locator,
  ) {
    this.root = root ?? page.locator('ng-flow').first();
    this.nodes = this.root.locator('.xy-flow__node');
    this.edges = this.root.locator('.xy-flow__edge');
    this.minimapNodes = this.root.locator('.xy-flow__minimap-node');
    this.selectionRect = this.root.locator('.xy-flow__nodesselection-rect');
    this.liveRegion = this.root.locator('[aria-live]');
    this.pane = this.root.locator('.xy-flow__pane');
    this.controls = {
      zoomIn: this.root.locator('.xy-flow__controls-zoomin'),
      zoomOut: this.root.locator('.xy-flow__controls-zoomout'),
      fit: this.root.locator('.xy-flow__controls-fitview'),
      lock: this.root.locator('.xy-flow__controls-interactive'),
    };
  }

  // ---- navigation ----

  /** Opens a route (with or without the leading slash) and waits until the flow is ready. */
  async goto(route: string): Promise<void> {
    await this.page.goto(route.startsWith('/') ? route : `/${route}`);
    await this.ready();
  }

  /** At least one node is visible, every shown node has a size, and the viewport stopped moving. */
  async ready(): Promise<void> {
    await expect(this.nodes.first()).toBeVisible();
    await expect
      .poll(() => this.nodes.evaluateAll((els) => els.every((el) => (el as HTMLElement).offsetWidth > 0 || el.classList.contains('hidden'))))
      .toBe(true);
    await this.waitViewportIdle();
  }

  /** Waits until the viewport transform is the same on three consecutive animation frames. */
  async waitViewportIdle(): Promise<void> {
    await this.root.locator('.xy-flow__viewport').first().evaluate(
      (el) =>
        new Promise<void>((resolve) => {
          let last = '';
          let same = 0;
          const tick = () => {
            const now = getComputedStyle(el).transform;
            same = now === last ? same + 1 : 0;
            last = now;
            if (same >= 3) resolve();
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
    );
  }

  /** Two animation frames: lets a just-changed input reach the pan/zoom and drag instances before the next pointer action. */
  async settle(): Promise<void> {
    await this.page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }

  // ---- locators ----

  node(id: string): Locator {
    return this.root.locator(`.xy-flow__node[data-id="${id}"]`);
  }

  edge(id: string): Locator {
    return this.root.locator(`.xy-flow__edge[data-id="${id}"]`);
  }

  edgePath(id: string): Locator {
    return this.edge(id).locator('path.xy-flow__edge-path');
  }

  handle(nodeId: string, type: 'source' | 'target', handleId?: string): Locator {
    const byId = handleId ? `[data-handleid="${handleId}"]` : '';
    return this.node(nodeId).locator(`.xy-flow__handle.${type}${byId}`).first();
  }

  edgeUpdater(edgeId: string, end: 'source' | 'target'): Locator {
    return this.edge(edgeId).locator(`.xy-flow__edgeupdater-${end}`);
  }

  // ---- reading ----

  /** The viewport, read from its CSS transform. The same in every build. */
  async viewport(): Promise<ViewportState> {
    return this.root.locator('.xy-flow__viewport').first().evaluate((el) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return { x: m.e, y: m.f, zoom: m.a };
    });
  }

  /** The position of a node in flow coordinates, read from its CSS transform. */
  async nodePosition(id: string): Promise<Point> {
    return this.node(id).evaluate((el) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return { x: m.e, y: m.f };
    });
  }

  async nodeBox(id: string): Promise<{ x: number; y: number; width: number; height: number }> {
    return box(this.node(id));
  }

  async center(target: Locator): Promise<Point> {
    const b = await box(target);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }

  /** A point along an edge's path, in screen coordinates (`t` is the fraction of its length; 0.5 is the middle). */
  async edgePoint(id: string, t = 0.5): Promise<Point> {
    return this.edgePath(id).evaluate((path: SVGPathElement, fraction: number) => {
      const at = path.getPointAtLength(path.getTotalLength() * fraction);
      const p = new DOMPoint(at.x, at.y).matrixTransform(path.getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, t);
  }

  /** A real click on an edge, at a point of its path (`t` as in `edgePoint`; move it away from a label if needed). */
  async clickEdge(id: string, t = 0.5): Promise<void> {
    const p = await this.edgePoint(id, t);
    await this.page.mouse.click(p.x, p.y);
  }

  async flowToScreen(p: Point): Promise<Point> {
    const [v, b] = await Promise.all([this.viewport(), box(this.pane)]);
    return { x: b.x + p.x * v.zoom + v.x, y: b.y + p.y * v.zoom + v.y };
  }

  async screenToFlow(p: Point): Promise<Point> {
    const [v, b] = await Promise.all([this.viewport(), box(this.pane)]);
    return { x: (p.x - b.x - v.x) / v.zoom, y: (p.y - b.y - v.y) / v.zoom };
  }

  // ---- pointer ----

  /**
   * A real pointer drag: press, a first 3 px nudge to cross the drag threshold, then `steps` small moves, release.
   * This is the one place that knows about the "big jump is swallowed" issue.
   */
  async drag(from: Point, to: Point, { steps = 16, modifiers = [], button = 'left' }: DragOptions = {}): Promise<void> {
    const { mouse, keyboard } = this.page;
    for (const m of modifiers) await keyboard.down(m);
    await mouse.move(from.x, from.y);
    await mouse.down({ button });
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    await mouse.move(from.x + (dx / len) * 3, from.y + (dy / len) * 3, { steps: 2 });
    await mouse.move(to.x, to.y, { steps });
    await mouse.up({ button });
    for (const m of [...modifiers].reverse()) await keyboard.up(m);
  }

  /** Drags the centre of an element by a delta. */
  async dragBy(target: Locator, dx: number, dy: number, options?: DragOptions): Promise<void> {
    const c = await this.center(target);
    await this.drag(c, { x: c.x + dx, y: c.y + dy }, options);
  }

  async dragNode(id: string, dx: number, dy: number, options?: DragOptions): Promise<void> {
    await this.dragBy(this.node(id), dx, dy, options);
  }

  /** Drags from a source handle to a target handle (20 steps, like the reconnect tests). */
  async connect(
    source: string,
    target: string,
    { sourceHandle, targetHandle, steps = 20 }: { sourceHandle?: string; targetHandle?: string; steps?: number } = {},
  ): Promise<void> {
    const from = await this.center(this.handle(source, 'source', sourceHandle));
    const to = await this.center(this.handle(target, 'target', targetHandle));
    await this.drag(from, to, { steps });
  }

  /** Click-to-connect: click one handle, then the other. */
  async clickConnect(
    source: string,
    target: string,
    { sourceHandle, targetHandle }: { sourceHandle?: string; targetHandle?: string } = {},
  ): Promise<void> {
    await this.handle(source, 'source', sourceHandle).click();
    await this.handle(target, 'target', targetHandle).click();
  }

  /** Selects with a box drag on the pane (Shift is the default selection key). */
  async boxSelect(from: Point, to: Point, { modifier = 'Shift' }: { modifier?: Modifier | null } = {}): Promise<void> {
    await this.drag(from, to, { modifiers: modifier ? [modifier] : [] });
  }

  /** The box that encloses the given nodes, grown by `pad`: a ready-made `boxSelect` rectangle. */
  async boxAround(ids: string[], pad = 15): Promise<{ from: Point; to: Point }> {
    const boxes = await Promise.all(ids.map((id) => this.nodeBox(id)));
    return {
      from: { x: Math.min(...boxes.map((b) => b.x)) - pad, y: Math.min(...boxes.map((b) => b.y)) - pad },
      to: { x: Math.max(...boxes.map((b) => b.x + b.width)) + pad, y: Math.max(...boxes.map((b) => b.y + b.height)) + pad },
    };
  }

  /** A point of the pane that nothing covers (no node, panel or control), found by hit-testing a grid; the one nearest the pane's centre. */
  async emptyPoint(): Promise<Point> {
    const b = await box(this.pane);
    const p = await this.pane.evaluate((pane, { x0, y0, w, h }) => {
      const hits: { x: number; y: number; d: number }[] = [];
      for (let y = y0 + 50; y < y0 + h - 50; y += 40) {
        for (let x = x0 + 50; x < x0 + w - 50; x += 40) {
          if (document.elementFromPoint(x, y) === pane) hits.push({ x, y, d: Math.hypot(x - (x0 + w / 2), y - (y0 + h / 2)) });
        }
      }
      hits.sort((a, c) => a.d - c.d);
      return hits[0] ?? null;
    }, { x0: b.x, y0: b.y, w: b.width, h: b.height });
    if (!p) throw new Error('no empty point on the pane');
    return { x: p.x, y: p.y };
  }

  /** Pans by dragging an empty part of the pane. `from` defaults to `emptyPoint()`. */
  async panBy(dx: number, dy: number, from?: Point): Promise<void> {
    const start = from ?? (await this.emptyPoint());
    await this.drag(start, { x: start.x + dx, y: start.y + dy });
  }

  /** The wheel at a point (the pane centre by default). A negative `deltaY` zooms in. */
  async wheelZoom(deltaY: number, at?: Point): Promise<void> {
    const p = at ?? (await this.center(this.pane));
    await this.page.mouse.move(p.x, p.y);
    await this.page.mouse.wheel(0, deltaY);
  }

  async contextMenu(target: Locator): Promise<void> {
    await target.click({ button: 'right' });
  }

  // ---- events (the `/events` page log) ----

  /** The entries of the log on the `events` page. */
  log(): Locator {
    return this.page.locator('.log');
  }
}

async function box(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await locator.boundingBox();
  if (!b) throw new Error('element has no bounding box');
  return b;
}
