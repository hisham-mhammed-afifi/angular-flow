import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  HandleComponent,
  MiniMapComponent,
  injectViewport,
  type Edge,
  type Node,
  type NodeTypes,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** Shows more the closer you look: only a dot, then the title, then the details. */
@Component({
  selector: 'app-zoom-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    @switch (level()) {
      @case ('far') {
        <div class="zoom-node__dot"></div>
      }
      @case ('mid') {
        <strong>{{ data()['title'] }}</strong>
      }
      @default {
        <strong>{{ data()['title'] }}</strong>
        <p>{{ data()['details'] }}</p>
      }
    }
    <ng-flow-handle type="source" position="right" />
  `,
  styles: `
    :host { display: block; min-width: 40px; padding: 10px 14px; background: #fff; color: #1e293b; border: 1px solid #94a3b8; border-radius: 8px; font-size: 12px; }
    p { margin: 6px 0 0; max-width: 200px; color: #475569; }
    .zoom-node__dot { width: 16px; height: 16px; border-radius: 50%; background: #6366f1; }
  `,
})
export class ZoomNode {
  readonly data = input<Record<string, unknown>>({});
  private readonly viewport = injectViewport();
  readonly level = computed(() => {
    const zoom = this.viewport().zoom;
    return zoom < 0.7 ? 'far' : zoom < 1.4 ? 'mid' : 'near';
  });
}

@Component({
  selector: 'app-contextual-zoom-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" [maxZoom]="3" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-minimap />
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class ContextualZoomExample {
  protected readonly theme = inject(ThemeService);
  readonly nodeTypes: NodeTypes = { zoom: ZoomNode };
  readonly nodes = signal<Node[]>(
    ['Welcome', 'Ask a question', 'Check the answer', 'Call the API', 'Say goodbye'].map((title, i) => ({
      id: String(i),
      type: 'zoom',
      position: { x: i * 220, y: (i % 2) * 90 },
      data: { title, details: `${title}: zoom in to read the details of this block.` },
    })),
  );
  readonly edges = signal<Edge[]>([0, 1, 2, 3].map((i) => ({ id: `e${i}`, source: String(i), target: String(i + 1) })));
}
