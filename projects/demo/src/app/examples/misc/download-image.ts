import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  PanelComponent,
  getNodesBounds,
  getViewportForBounds,
  type Edge,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** Exports the whole flow (not only what is on screen) as a PNG with `html-to-image`, loaded when you click. */
@Component({
  selector: 'app-download-image-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-right">
        <div class="toolbar">
          <button type="button" (click)="download()" [disabled]="busy()">{{ busy() ? 'Rendering…' : 'Download PNG' }}</button>
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class DownloadImageExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly busy = signal(false);

  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Start' } },
    { id: '2', position: { x: -100, y: 120 }, data: { label: 'Left' } },
    { id: '3', position: { x: 100, y: 120 }, data: { label: 'Right' } },
    { id: '4', type: 'output', position: { x: 0, y: 250 }, data: { label: 'End' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3', animated: true },
    { id: 'e2-4', source: '2', target: '4' },
    { id: 'e3-4', source: '3', target: '4' },
  ]);

  async download(): Promise<void> {
    const viewport = this.host.nativeElement.querySelector<HTMLElement>('.xy-flow__viewport');
    if (!viewport) return;
    this.busy.set(true);
    try {
      const { toPng } = await import('html-to-image');
      const width = 1024;
      const height = 768;
      const bounds = getNodesBounds(this.flow.getNodes().map((n) => this.flow.getInternalNode(n.id) ?? n));
      const t = getViewportForBounds(bounds, width, height, 0.5, 2, 0.1);
      const url = await toPng(viewport, {
        backgroundColor: this.theme.dark() ? '#0f1115' : '#ffffff',
        width,
        height,
        style: { width: `${width}px`, height: `${height}px`, transform: `translate(${t.x}px, ${t.y}px) scale(${t.zoom})` },
      });
      const a = document.createElement('a');
      a.download = 'flow.png';
      a.href = url;
      a.click();
    } finally {
      this.busy.set(false);
    }
  }
}
