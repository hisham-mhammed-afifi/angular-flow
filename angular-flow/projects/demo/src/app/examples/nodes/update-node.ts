import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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

import { ThemeService } from '../../theme.service';

/** FlowService.updateNode and updateNodeData: change a node's label, color and visibility from the outside. */
@Component({
  selector: 'app-update-node-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar update-node">
          <label>Label <input [value]="label()" (input)="setLabel($any($event.target).value)" /></label>
          <label>Color <input type="color" [value]="color()" (input)="setColor($any($event.target).value)" /></label>
          <label><input type="checkbox" [checked]="hidden()" (change)="setHidden($any($event.target).checked)" /> Hide it</label>
        </div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class UpdateNodeExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);

  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Node 1' }, style: { backgroundColor: '#ffffff' } },
    { id: '2', position: { x: -120, y: 110 }, data: { label: 'Node 2' } },
    { id: '3', position: { x: 120, y: 110 }, data: { label: 'Node 3' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3' },
  ]);

  private readonly first = computed(() => this.nodes().find((n) => n.id === '1'));
  readonly label = computed(() => String(this.first()?.data['label'] ?? ''));
  readonly color = computed(() => String(this.first()?.style?.['backgroundColor'] ?? '#ffffff'));
  readonly hidden = computed(() => !!this.first()?.hidden);

  setLabel(label: string): void {
    this.flow.updateNodeData('1', { label });
  }

  setColor(backgroundColor: string): void {
    this.flow.updateNode('1', (node) => ({ style: { ...node.style, backgroundColor } }));
  }

  setHidden(hidden: boolean): void {
    this.flow.updateNode('1', { hidden });
  }
}
