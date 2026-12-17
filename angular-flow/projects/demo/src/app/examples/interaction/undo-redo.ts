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
import { withHistory } from '@heshorg/angular-flow/history';

import { ThemeService } from '../../theme.service';

/** `withHistory`: every settled change is a step. Move, add, delete, connect, then press Ctrl+Z / Ctrl+Y. */
@Component({
  selector: 'app-undo-redo-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar">
          <button type="button" (click)="history.undo()" [disabled]="!history.canUndo()">Undo (Ctrl+Z)</button>
          <button type="button" (click)="history.redo()" [disabled]="!history.canRedo()">Redo (Ctrl+Y)</button>
          <button type="button" (click)="add()">Add node</button>
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class UndoRedoExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  readonly history = withHistory(this.flow, { keyboard: true });

  private count = 3;
  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'One' } },
    { id: '2', position: { x: 160, y: 90 }, data: { label: 'Two' } },
    { id: '3', position: { x: 320, y: 0 }, data: { label: 'Three' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);

  add(): void {
    const id = String(++this.count);
    this.flow.addNodes({ id, position: { x: Math.random() * 300, y: 150 + Math.random() * 80 }, data: { label: `Node ${id}` } });
  }
}
