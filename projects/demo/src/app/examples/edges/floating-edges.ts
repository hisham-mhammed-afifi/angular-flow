import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  BackgroundComponent,
  BaseEdgeComponent,
  ControlsComponent,
  FlowComponent,
  MarkerType,
  Position,
  getBezierPath,
  injectInternalNode,
  type Edge,
  type EdgeTypes,
  type InternalNode,
  type Node,
  type Rect,
  type XYPosition,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

function rectOf(node: InternalNode): Rect {
  const { x, y } = node.internals.positionAbsolute;
  return { x, y, width: node.measured.width ?? 150, height: node.measured.height ?? 40 };
}

/** Where the line from the center of `from` to the center of `to` leaves `from`. */
function intersection(from: Rect, to: Rect): XYPosition {
  const w = from.width / 2;
  const h = from.height / 2;
  const cx = from.x + w;
  const cy = from.y + h;
  const dx = to.x + to.width / 2 - cx;
  const dy = to.y + to.height / 2 - cy;
  const xx = dx / (2 * w) - dy / (2 * h);
  const yy = dx / (2 * w) + dy / (2 * h);
  const a = 1 / (Math.abs(xx) + Math.abs(yy) || 1);
  return { x: w * (a * xx + a * yy) + cx, y: h * (-a * xx + a * yy) + cy };
}

function sideOf(rect: Rect, p: XYPosition): Position {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  if (x <= Math.round(rect.x) + 1) return Position.Left;
  if (x >= Math.round(rect.x + rect.width) - 1) return Position.Right;
  if (y <= Math.round(rect.y) + 1) return Position.Top;
  return Position.Bottom;
}

/** An edge that attaches to whichever side of the two nodes faces the other. */
@Component({
  selector: 'app-floating-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (path(); as p) { <ng-flow-base-edge [id]="id()" [path]="p" [markerEnd]="markerEnd()" [style]="style()" /> }`,
})
export class FloatingEdge {
  readonly id = input('');
  readonly source = input('');
  readonly target = input('');
  readonly markerEnd = input<string>();
  readonly style = input<Record<string, string | number>>();
  private readonly sourceNode = injectInternalNode(this.source);
  private readonly targetNode = injectInternalNode(this.target);
  readonly path = computed(() => {
    const s = this.sourceNode();
    const t = this.targetNode();
    if (!s || !t) return null;
    const a = rectOf(s);
    const b = rectOf(t);
    const sp = intersection(a, b);
    const tp = intersection(b, a);
    return getBezierPath({
      sourceX: sp.x,
      sourceY: sp.y,
      sourcePosition: sideOf(a, sp),
      targetX: tp.x,
      targetY: tp.y,
      targetPosition: sideOf(b, tp),
    })[0];
  });
}

@Component({
  selector: 'app-floating-edges-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" fitView>
      <ng-flow-background />
      <ng-flow-controls />
    </ng-flow>
  `,
  styles: `:host ::ng-deep .xy-flow__handle { opacity: 0; }`,
  host: { class: 'ex-page' },
})
export class FloatingEdgesExample {
  protected readonly theme = inject(ThemeService);
  readonly edgeTypes: EdgeTypes = { floating: FloatingEdge };
  readonly nodes = signal<Node[]>([
    { id: '1', position: { x: 0, y: 0 }, data: { label: 'Drag me around' } },
    { id: '2', position: { x: 260, y: 40 }, data: { label: 'The edges' } },
    { id: '3', position: { x: 100, y: 180 }, data: { label: 'always take' } },
    { id: '4', position: { x: -180, y: 90 }, data: { label: 'the short way' } },
  ]);
  readonly edges = signal<Edge[]>(
    [
      ['1', '2'],
      ['1', '3'],
      ['1', '4'],
      ['2', '3'],
    ].map(([source, target]) => ({
      id: `e${source}-${target}`,
      source,
      target,
      type: 'floating',
      markerEnd: { type: MarkerType.ArrowClosed },
    })),
  );
}
