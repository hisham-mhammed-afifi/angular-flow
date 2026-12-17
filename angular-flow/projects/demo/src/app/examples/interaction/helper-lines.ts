import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowProviderDirective,
  FlowService,
  ViewportPortalComponent,
  type Node,
  type NodeChange,
} from '@heshorg/angular-flow';

import { snapDraggedNode, type HelperLines, type SnapState } from '../../shared/helper-lines';
import { ThemeService } from '../../theme.service';

/** Drag a node close to another one: it snaps to the edges and centers, and a line shows where. */
@Component({
  selector: 'app-helper-lines-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, ViewportPortalComponent],
  hostDirectives: [FlowProviderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [nodeChangesMiddleware]="middleware" fitView>
      <ng-flow-background />
      <ng-flow-controls />
      <ng-flow-viewport-portal>
        @if (lines().vertical !== undefined) {
          <div class="helper-line helper-line--v" [style.left.px]="lines().vertical"></div>
        }
        @if (lines().horizontal !== undefined) {
          <div class="helper-line helper-line--h" [style.top.px]="lines().horizontal"></div>
        }
      </ng-flow-viewport-portal>
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class HelperLinesExample {
  protected readonly theme = inject(ThemeService);
  private readonly flow = inject(FlowService);
  readonly lines = signal<HelperLines>({});
  private readonly snap: SnapState = {};

  readonly nodes = signal<Node[]>(
    [
      [0, 0],
      [260, 90],
      [60, 200],
      [330, 250],
      [150, 360],
    ].map(([x, y], i) => ({ id: String(i), position: { x, y }, data: { label: `Node ${i + 1}` } })),
  );

  readonly middleware = (changes: NodeChange<Node>[]): NodeChange<Node>[] => {
    const result = snapDraggedNode(changes, this.flow.getNodes(), (n) => {
      const internal = this.flow.getInternalNode(n.id);
      return { width: internal?.measured.width ?? n.width ?? 150, height: internal?.measured.height ?? n.height ?? 40 };
    }, this.snap);
    const { vertical, horizontal } = result.lines;
    const current = this.lines();
    if (current.vertical !== vertical || current.horizontal !== horizontal) this.lines.set(result.lines);
    return result.changes as NodeChange<Node>[];
  };
}
