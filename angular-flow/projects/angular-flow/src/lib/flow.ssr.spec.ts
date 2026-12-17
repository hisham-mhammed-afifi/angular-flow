import { Component, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';

import { FlowComponent } from './flow.component';
import type { Edge, Node } from './types';

@Component({
  selector: 'ssr-app',
  imports: [FlowComponent],
  template: `<div style="height: 300px"><ng-flow [(nodes)]="nodes" [(edges)]="edges" colorMode="system" fitView /></div>`,
})
class SsrApp {
  nodes = signal<Node[]>([
    { id: '1', position: { x: 0, y: 0 }, data: { label: 'One' } },
    { id: '2', position: { x: 0, y: 100 }, data: { label: 'Two' } },
  ]);
  edges = signal<Edge[]>([{ id: 'e', source: '1', target: '2' }]);
}

describe('<ng-flow> on the server', () => {
  it('renders without document or window globals', async () => {
    // Listeners must wait for `afterNextRender`, which never runs on the server.
    const add = vi.spyOn(document, 'addEventListener');
    const addWindow = vi.spyOn(window, 'addEventListener');
    const html = await renderApplication(
      (context) => bootstrapApplication(SsrApp, { providers: [provideServerRendering()] }, context),
      { document: '<!doctype html><html><head></head><body><ssr-app></ssr-app></body></html>' },
    );
    expect(html).toContain('xy-flow__renderer');
    // `system` has no known preference on the server: no theme class, `color-scheme: light dark` decides.
    expect(html).not.toMatch(/class="[^"]*\b(light|dark)\b[^"]*"[^>]*>\s*<div[^>]*xy-flow__renderer/);
    expect(html).toContain('xy-flow__node');
    expect(add.mock.calls.filter(([type]) => type === 'keydown')).toEqual([]);
    expect(addWindow.mock.calls.filter(([type]) => type === 'blur')).toEqual([]);
  });
});
