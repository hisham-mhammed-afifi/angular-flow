import type { ComponentFixture } from '@angular/core/testing';

import { FlowService } from '../flow.service';
import { FlowStore } from '../flow-store';
import { giveHandles } from './test-props';

/** The pieces of a rendered `<ng-flow>` that component tests reach for. */
export interface RenderedFlow<T> {
  fixture: ComponentFixture<T>;
  el: HTMLElement;
  store: FlowStore;
  service: FlowService;
  /** Detect changes and wait until the zoneless scheduler is idle. */
  stabilize: () => Promise<void>;
  node: (id: string) => HTMLElement | null;
  edge: (id: string) => HTMLElement | null;
}

/**
 * Renders a host component that contains an `<ng-flow>`. jsdom has no layout, so the nodes get their handle bounds
 * by hand and the edges are re-rendered once, as measuring would do in a browser.
 * `flowSelector` finds the `<ng-flow>` element inside the host (the first child of its first child by default).
 */
export async function renderFlow<T>(fixture: ComponentFixture<T>, flowSelector = 'ng-flow'): Promise<RenderedFlow<T>> {
  const stabilize = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await stabilize();
  const el = fixture.nativeElement as HTMLElement;
  const flow = fixture.debugElement.query((d) => d.nativeElement instanceof HTMLElement && d.nativeElement.matches(flowSelector));
  const store = flow.injector.get(FlowStore);
  const service = flow.injector.get(FlowService);
  giveHandles(store);
  service.setEdges((edges) => [...edges]);
  await stabilize();
  return {
    fixture,
    el,
    store,
    service,
    stabilize,
    node: (id) => el.querySelector<HTMLElement>(`.xy-flow__node[data-id="${id}"]`),
    edge: (id) => el.querySelector<HTMLElement>(`.xy-flow__edge[data-id="${id}"]`),
  };
}
