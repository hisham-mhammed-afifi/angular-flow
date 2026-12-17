import type { Page } from '@playwright/test';

import type { Point } from './flow-page';

export interface TouchDragOptions {
  /** Moves after the first nudge that crosses the drag threshold. */
  steps?: number;
}

export interface PinchOptions {
  /** Distance between the fingers at the start and the end, in CSS pixels. */
  from?: number;
  to?: number;
  steps?: number;
}

/**
 * Touch gestures that Playwright has no API for (it only has `tap`).
 * - Chromium: real touch input through the DevTools protocol, `Input.dispatchTouchEvent`. Needs a context with `hasTouch`.
 * - WebKit: no protocol for it, so touch events (plain events that carry the touch lists) are dispatched on the element under the finger. The flow listens to touch
 *   events (d3-drag and d3-zoom), so that drives the same code paths. Pinch is Chromium only.
 */
export class TouchPointer {
  constructor(
    private readonly page: Page,
    private readonly browserName: string,
  ) {}

  get supportsPinch(): boolean {
    return this.browserName === 'chromium';
  }

  /** One finger: down, a 4 px nudge (crosses the drag threshold), `steps` small moves, up. */
  async drag(from: Point, to: Point, { steps = 12 }: TouchDragOptions = {}): Promise<void> {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const path: Point[] = [{ x: from.x + (dx / len) * 4, y: from.y + (dy / len) * 4 }];
    for (let i = 1; i <= steps; i++) path.push({ x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps });
    if (this.browserName === 'chromium') {
      await this.cdp('touchStart', [from]);
      for (const p of path) await this.cdp('touchMove', [p]);
      await this.cdp('touchEnd', []);
    } else {
      await this.synthetic('touchstart', from, [from]);
      for (const p of path) await this.synthetic('touchmove', from, [p]);
      await this.synthetic('touchend', from, [], to);
    }
  }

  /** Two fingers spread (or pinch) symmetrically around a centre. Chromium only. */
  async pinch(centre: Point, { from = 40, to = 160, steps = 10 }: PinchOptions = {}): Promise<void> {
    if (!this.supportsPinch) throw new Error('pinch needs CDP touch input (Chromium)');
    const fingers = (distance: number): Point[] => [
      { x: centre.x - distance / 2, y: centre.y },
      { x: centre.x + distance / 2, y: centre.y },
    ];
    await this.cdp('touchStart', fingers(from));
    for (let i = 1; i <= steps; i++) await this.cdp('touchMove', fingers(from + ((to - from) * i) / steps));
    await this.cdp('touchEnd', []);
  }

  private session?: Promise<{ send: (method: string, params: object) => Promise<unknown> }>;

  private async cdp(type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]): Promise<void> {
    this.session ??= this.page.context().newCDPSession(this.page);
    const session = await this.session;
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
  }

  /** A touch event on the element that was under the finger when it went down (`origin`), like a real touch sequence. */
  private async synthetic(type: 'touchstart' | 'touchmove' | 'touchend', origin: Point, points: Point[], lifted?: Point): Promise<void> {
    await this.page.evaluate(
      ({ type, origin, points, lifted }) => {
        const w = window as unknown as { __touchTarget?: Element | null };
        if (type === 'touchstart') w.__touchTarget = document.elementFromPoint(origin.x, origin.y);
        const target = w.__touchTarget;
        if (!target) throw new Error('no element under the finger');
        // iOS-style WebKit has no `Touch` / `TouchEvent` constructors, so this is a plain event that carries the touch lists
        const touch = (p: { x: number; y: number }, i: number) => ({
          identifier: i, target, clientX: p.x, clientY: p.y, pageX: p.x, pageY: p.y, screenX: p.x, screenY: p.y,
        });
        const list = points.map(touch);
        // on `touchend` the lifted finger is in `changedTouches` only
        const changed = type === 'touchend' ? [touch(lifted ?? origin, 0)] : list;
        const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
        Object.defineProperties(event, {
          touches: { value: list },
          targetTouches: { value: list },
          changedTouches: { value: changed },
        });
        target.dispatchEvent(event);
      },
      { type, origin, points, lifted },
    );
  }
}
