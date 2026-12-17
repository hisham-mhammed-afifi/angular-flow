import type { FlowService, Node } from '@heshorg/angular-flow';

export interface BenchResult {
  name: string;
  frames: number;
  avgFps: number;
  p95FrameMs: number;
  worstFrameMs: number;
  extra?: string;
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

function summarize(name: string, deltas: number[], extra?: string): BenchResult {
  const sorted = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((a, b) => a + b, 0);
  return {
    name,
    frames: deltas.length,
    avgFps: Math.round((deltas.length / total) * 1000 * 10) / 10,
    p95FrameMs: Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10,
    worstFrameMs: Math.round(sorted[sorted.length - 1] * 10) / 10,
    extra,
  };
}

/** Runs `step(i)` once per animation frame and records the time between frames. */
async function measureFrames(frames: number, step: (i: number) => void): Promise<number[]> {
  const deltas: number[] = [];
  let last = await nextFrame();
  for (let i = 0; i < frames; i++) {
    step(i);
    const now = await nextFrame();
    deltas.push(now - last);
    last = now;
  }
  return deltas;
}

function fire(target: EventTarget, type: string, x: number, y: number): void {
  target.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: type === 'mouseup' ? 0 : 1,
    }),
  );
}

async function drag(nodeId: string, frames: number): Promise<number[]> {
  const el = document.querySelector<HTMLElement>(`.xy-flow__node[data-id="${nodeId}"]`);
  if (!el) throw new Error(`node ${nodeId} is not rendered`);
  const rect = el.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  fire(el, 'mousedown', x, y);
  const deltas = await measureFrames(frames, (i) => fire(window, 'mousemove', x + (i + 1) * 2, y + (i + 1)));
  fire(window, 'mouseup', x + frames * 2, y + frames);
  await nextFrame();
  return deltas;
}

export interface BenchContext {
  api: FlowService;
  getNodes: () => Node[];
  setNodes: (nodes: Node[]) => void;
  regenerate: () => Node[];
}

export async function runBenchmark(ctx: BenchContext, frames = 120): Promise<BenchResult[]> {
  const results: BenchResult[] = [];
  const count = ctx.getNodes().length;
  await ctx.api.fitView();
  await new Promise((r) => setTimeout(r, 500));
  await nextFrame();

  // the rendered node closest to the middle of the pane (near the edge a drag would auto-pan the viewport)
  const pane = document.querySelector('.xy-flow__pane')!.getBoundingClientRect();
  const cx = pane.left + pane.width / 2;
  const cy = pane.top + pane.height / 2;
  let dragId = ctx.getNodes()[0].id;
  let best = Infinity;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('.xy-flow__node'))) {
    const r = el.getBoundingClientRect();
    const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
    if (d < best) {
      best = d;
      dragId = el.dataset['id']!;
    }
  }

  results.push(summarize(`drag 1 node (${count} nodes)`, await drag(dragId, frames)));

  ctx.setNodes(ctx.getNodes().map((n) => ({ ...n, selected: true })));
  await nextFrame();
  await nextFrame();
  results.push(summarize(`drag all selected (${count} nodes)`, await drag(dragId, frames)));
  ctx.setNodes(ctx.getNodes().map((n) => ({ ...n, selected: false })));
  await nextFrame();

  const vp = ctx.api.getViewport();
  results.push(
    summarize(
      'pan (fit-view zoom)',
      await measureFrames(frames, (i) => void ctx.api.setViewport({ x: vp.x - i * 4, y: vp.y - i * 2, zoom: vp.zoom })),
    ),
  );
  await ctx.api.setViewport({ x: 0, y: 0, zoom: 1 });
  await nextFrame();
  results.push(
    summarize('pan (zoom 1)', await measureFrames(frames, (i) => void ctx.api.setViewport({ x: -i * 4, y: -i * 2, zoom: 1 }))),
  );

  // update all: every node object replaced, same ids
  const t0 = performance.now();
  ctx.setNodes(ctx.getNodes().map((n) => ({ ...n, position: { x: n.position.x + 1, y: n.position.y } })));
  await nextFrame();
  await nextFrame();
  results.push(summarize('update all nodes (1 pass)', [performance.now() - t0], 'ms for the whole pass'));

  // full re-render: all wrappers destroyed and created
  const t1 = performance.now();
  ctx.setNodes(ctx.regenerate());
  await nextFrame();
  await nextFrame();
  results.push(summarize('full re-render (new ids)', [performance.now() - t1], 'ms until 2nd frame'));

  await ctx.api.fitView();
  return results;
}
