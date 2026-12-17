import type { FlowPage, Point } from './flow-page';

export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The screen boxes of every node whose id does not match `skip`. */
export async function nodeBoxes(flow: FlowPage, skip?: RegExp): Promise<Box[]> {
  const boxes = await flow.nodes.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.getAttribute('data-id')!, x: r.x, y: r.y, width: r.width, height: r.height };
    }),
  );
  return skip ? boxes.filter((b) => !skip.test(b.id)) : boxes;
}

/** Pairs of boxes that overlap (touching edges do not count). */
export function overlaps(boxes: Box[]): string[] {
  const pairs: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1) pairs.push(`${a.id}/${b.id}`);
    }
  }
  return pairs;
}

/** Every node's flow position, by id. */
export async function allPositions(flow: FlowPage): Promise<Record<string, Point>> {
  return flow.nodes.evaluateAll((els) =>
    Object.fromEntries(
      els.map((el) => {
        const m = new DOMMatrix(getComputedStyle(el).transform);
        return [el.getAttribute('data-id')!, { x: m.e, y: m.f }];
      }),
    ),
  );
}
