import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  PanelComponent,
  type Edge,
  type Node,
} from '@heshorg/angular-flow';

import { bindClipboardKeys, createFlowClipboard } from '../../shared/clipboard';
import { ThemeService } from '../../theme.service';

/** Ctrl+C, Ctrl+X, Ctrl+V on the selection: nodes, the edges between them, and groups with their children. */
@Component({
  selector: 'app-copy-paste-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar">
          <button type="button" (click)="clipboard.copy()">Copy</button>
          <button type="button" (click)="clipboard.cut()">Cut</button>
          <button type="button" (click)="clipboard.paste()" [disabled]="!clipboard.hasData()">Paste</button>
          <span class="toolbar__stats">Shift + drag selects several nodes.</span>
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class CopyPasteExample {
  protected readonly theme = inject(ThemeService);
  readonly clipboard = createFlowClipboard(inject(FlowService));

  readonly nodes = signal<Node[]>([
    { id: 'a', type: 'input', position: { x: 0, y: 40 }, data: { label: 'A' } },
    { id: 'b', position: { x: 170, y: 0 }, data: { label: 'B' } },
    { id: 'c', position: { x: 170, y: 90 }, data: { label: 'C' } },
    { id: 'group', type: 'group', position: { x: 380, y: 0 }, width: 260, height: 140, data: { label: 'Group' }, style: { background: 'rgba(99,102,241,.08)', border: '1px dashed #6366f1' } },
    { id: 'g1', parentId: 'group', extent: 'parent', position: { x: 20, y: 20 }, data: { label: 'In group' } },
    { id: 'g2', parentId: 'group', extent: 'parent', position: { x: 20, y: 80 }, data: { label: 'Also in group' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e-a-b', source: 'a', target: 'b' },
    { id: 'e-a-c', source: 'a', target: 'c' },
    { id: 'e-g', source: 'g1', target: 'g2' },
  ]);

  constructor() {
    bindClipboardKeys(this.clipboard);
  }
}
