import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  PanelComponent,
  type Edge,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/**
 * For fingers: big handles, a wide connection radius, and click-to-connect (tap a handle, then tap another one),
 * which is on by default (`connectOnClick`).
 */
@Component({
  selector: 'app-touch-device-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, PanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" class="touch-flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [connectionRadius]="50" connectOnClick fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-panel position="top-left">
        <div class="toolbar"><span class="toolbar__stats">Tap a handle, then another one. Or drag from a handle.</span></div>
      </ng-flow-panel>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class TouchDeviceExample {
  protected readonly theme = inject(ThemeService);
  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Tap my handle' } },
    { id: '2', position: { x: 60, y: 140 }, data: { label: 'Then this one' } },
    { id: '3', type: 'output', position: { x: 300, y: 70 }, data: { label: 'Or this one' } },
  ]);
  readonly edges = signal<Edge[]>([]);
}
