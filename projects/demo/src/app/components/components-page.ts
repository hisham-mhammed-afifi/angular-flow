import { ChangeDetectionStrategy, Component, input, signal, inject } from '@angular/core';
import {
  BackgroundComponent,
  BaseEdgeComponent,
  ControlButtonComponent,
  ControlsComponent,
  EdgeToolbarComponent,
  FlowComponent,
  HandleComponent,
  MiniMapComponent,
  MiniMapNodeTemplateDirective,
  NodeResizeControlComponent,
  NodeResizerComponent,
  NodeToolbarComponent,
  PanelComponent,
  Position,
  ViewportPortalComponent,
  getBezierPath,
  type Align,
  type Edge,
  type EdgeTypes,
  type MiniMapClickEvent,
  type Node,
  type NodeTypes,
  type ShouldResize,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

/** A node you can resize from every side and corner. */
@Component({
  selector: 'app-resizable-node',
  imports: [NodeResizerComponent, HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-node-resizer [isVisible]="selected()" [minWidth]="100" [minHeight]="40" />
    <ng-flow-handle type="target" position="left" />
    <div class="center">{{ data()['label'] }}</div>
    <ng-flow-handle type="source" position="right" />
  `,
  styles: `
    :host { display: flex; width: 100%; height: 100%; min-width: 100px; min-height: 40px; align-items: center; justify-content: center; }
  `,
})
export class ResizableNode {
  readonly data = input<Record<string, unknown>>({});
  readonly selected = input(false);
}

/** A node with one custom resize control that keeps the aspect ratio. */
@Component({
  selector: 'app-custom-resize-node',
  imports: [NodeResizeControlComponent, HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-node-resize-control
      class="icon-control"
      position="bottom-right"
      [minWidth]="80"
      [minHeight]="80"
      [keepAspectRatio]="true"
      [shouldResize]="limit"
    >
      ⤡
    </ng-flow-node-resize-control>
    <ng-flow-handle type="target" position="top" />
    <div>{{ data()['label'] }}</div>
  `,
  styles: `
    :host { display: flex; width: 100%; height: 100%; min-width: 80px; min-height: 80px; align-items: center; justify-content: center; }
    .icon-control { background: none !important; width: 16px; height: 16px; line-height: 16px; font-size: 14px; color: #3367d9; right: 2px; bottom: 2px; transform: none !important; }
  `,
})
export class CustomResizeNode {
  readonly data = input<Record<string, unknown>>({});
  /** Never smaller than 80 or larger than 300 wide. */
  readonly limit: ShouldResize = (_event, params) => params.width >= 80 && params.width <= 300;
}

/** A node with a toolbar. Toolbar position and alignment come from the node's data. */
@Component({
  selector: 'app-toolbar-node',
  imports: [NodeToolbarComponent, HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-node-toolbar [position]="$any(data()['position'] ?? 'top')" [align]="$any(data()['align'] ?? 'center')">
      <div class="node-actions">
        <button type="button">Cut</button>
        <button type="button">Copy</button>
        <button type="button">Paste</button>
      </div>
    </ng-flow-node-toolbar>
    <ng-flow-handle type="target" position="left" />
    <div>{{ data()['label'] }}</div>
    <ng-flow-handle type="source" position="right" />
  `,
})
export class ToolbarNode {
  readonly data = input<Record<string, unknown>>({});
}

/** An edge with a toolbar at its center, shown while the edge is selected. */
@Component({
  selector: 'app-toolbar-edge',
  imports: [BaseEdgeComponent, EdgeToolbarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-base-edge [id]="id()" [path]="path()[0]" [markerEnd]="markerEnd()" [style]="style()" />
    <ng-flow-edge-toolbar [x]="path()[1]" [y]="path()[2]">
      <div class="node-actions">
        <button type="button" (click)="clicks.set(clicks() + 1)">Clicked {{ clicks() }}×</button>
      </div>
    </ng-flow-edge-toolbar>
  `,
})
export class ToolbarEdge {
  readonly id = input('');
  readonly sourceX = input(0);
  readonly sourceY = input(0);
  readonly targetX = input(0);
  readonly targetY = input(0);
  readonly sourcePosition = input<Position>(Position.Right);
  readonly targetPosition = input<Position>(Position.Left);
  readonly markerEnd = input<string>();
  readonly style = input<Record<string, string | number>>();
  readonly clicks = signal(0);
  readonly path = () =>
    getBezierPath({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      targetX: this.targetX(),
      targetY: this.targetY(),
      sourcePosition: this.sourcePosition(),
      targetPosition: this.targetPosition(),
    });
}

/** Resizer, toolbars, viewport portal, edge labels and every plugin option, on one canvas. */
@Component({
  selector: 'app-components-page',
  imports: [
    FlowComponent,
    BackgroundComponent,
    ControlsComponent,
    ControlButtonComponent,
    MiniMapComponent,
    MiniMapNodeTemplateDirective,
    PanelComponent,
    NodeToolbarComponent,
    ViewportPortalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      [edgeTypes]="edgeTypes"
      [edgeLabelsAboveNodes]="labelsAbove()"
      [minZoom]="0.2"
      fitView
    >
      <ng-flow-background id="fine" variant="lines" [gap]="10" color="#eef2f7" />
      <ng-flow-background id="coarse" variant="lines" [gap]="100" [offset]="[50, 50]" color="#dbe3ee" patternClassName="coarse-lines" />

      <ng-flow-controls [fitViewOptions]="{ padding: 0.4, duration: 400 }" (fitView)="log('fit view')" (zoomIn)="log('zoom in')">
        <ng-flow-control-button title="Reset zoom" ariaLabel="1:1 reset zoom" (click)="log('custom button')">1:1</ng-flow-control-button>
      </ng-flow-controls>

      <ng-flow-minimap
        [nodeClassName]="miniMapClass"
        [nodeStrokeWidth]="3"
        maskStrokeColor="#3367d9"
        [maskStrokeWidth]="2"
        [offsetScale]="8"
        [zoomStep]="2"
        (minimapClick)="onMiniMapClick($event)"
        (nodeClick)="log('minimap node ' + $event.node.id)"
      >
        <ng-template ngFlowMiniMapNode let-n>
          @if (n.node.type === 'customResize') {
            <svg:circle class="xy-flow__minimap-node" [attr.cx]="n.x + n.width / 2" [attr.cy]="n.y + n.height / 2" [attr.r]="n.width / 2" />
          } @else {
            <svg:rect class="xy-flow__minimap-node" [class]="n.className" [attr.x]="n.x" [attr.y]="n.y" [attr.width]="n.width" [attr.height]="n.height" [attr.rx]="n.borderRadius" />
          }
        </ng-template>
      </ng-flow-minimap>

      <ng-flow-viewport-portal>
        <div class="annotation" style="position: absolute; transform: translate(380px, -80px)">
          Viewport portal: I live at flow position (380, -80)
        </div>
      </ng-flow-viewport-portal>

      <ng-flow-node-toolbar [nodeId]="['multi-a', 'multi-b']" [isVisible]="multiToolbar()" position="bottom" align="start">
        <div class="node-actions"><button type="button">Group these two</button></div>
      </ng-flow-node-toolbar>

      <ng-flow-panel position="top-left">
        <div class="toolbar">
          <label><input type="checkbox" [checked]="labelsAbove()" (change)="labelsAbove.set($any($event.target).checked)" /> edge labels above nodes</label>
          <label><input type="checkbox" [checked]="multiToolbar()" (change)="multiToolbar.set($any($event.target).checked)" /> multi-node toolbar</label>
          <select aria-label="Toolbar position" (change)="setToolbar($any($event.target).value, align())">
            @for (p of positions; track p) { <option [value]="p">{{ p }}</option> }
          </select>
          <select aria-label="Toolbar alignment" (change)="setToolbar(position(), $any($event.target).value)">
            @for (a of aligns; track a) { <option [value]="a" [selected]="a === align()">{{ a }}</option> }
          </select>
        </div>
      </ng-flow-panel>
      <ng-flow-panel position="top-right">
        <div class="toolbar"><span class="toolbar__stats" data-testid="last-event">{{ lastEvent() || 'no events yet' }}</span></div>
      </ng-flow-panel>
    </ng-flow>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .annotation { background: #fef9c3; border: 1px solid #facc15; border-radius: 6px; padding: 6px 10px; font-size: 12px; width: 180px; }
    .toolbar label, .toolbar select { font-size: 12px; }
  `,
  host: { class: 'components-page' },
})
export class ComponentsPage {
  protected readonly theme = inject(ThemeService);
  readonly positions = ['top', 'right', 'bottom', 'left'] as const;
  readonly aligns: Align[] = ['start', 'center', 'end'];
  readonly position = signal<Position>(Position.Top);
  readonly align = signal<Align>('center');
  readonly labelsAbove = signal(false);
  readonly multiToolbar = signal(true);
  readonly lastEvent = signal('');

  readonly nodeTypes: NodeTypes = {
    resizable: ResizableNode,
    customResize: CustomResizeNode,
    toolbar: ToolbarNode,
  };
  readonly edgeTypes: EdgeTypes = { toolbar: ToolbarEdge };

  readonly miniMapClass = (node: Node) => (node.type === 'toolbar' ? 'mini-toolbar' : '');

  readonly nodes = signal<Node[]>([
    {
      id: 'group',
      type: 'resizable',
      position: { x: 0, y: 0 },
      width: 340,
      height: 220,
      style: { background: 'rgba(51, 103, 217, .06)', border: '1px dashed #3367d9' },
      data: { label: 'Resize me (min 100×40)' },
    },
    { id: 'child-1', parentId: 'group', extent: 'parent', position: { x: 20, y: 40 }, data: { label: 'Child 1' } },
    { id: 'child-2', parentId: 'group', extent: 'parent', position: { x: 180, y: 120 }, data: { label: 'Child 2' } },
    {
      id: 'aspect',
      type: 'customResize',
      position: { x: 440, y: 0 },
      width: 120,
      height: 120,
      data: { label: 'Aspect ratio kept' },
    },
    { id: 'toolbar-node', type: 'toolbar', position: { x: 0, y: 340 }, data: { label: 'Select me', position: 'top', align: 'center' } },
    { id: 'multi-a', position: { x: 260, y: 340 }, data: { label: 'A' } },
    { id: 'multi-b', position: { x: 380, y: 420 }, data: { label: 'B' } },
    { id: 'edge-end', position: { x: 620, y: 340 }, data: { label: 'Target' } },
  ]);

  readonly edges = signal<Edge[]>([
    {
      id: 'simple',
      source: 'toolbar-node',
      target: 'multi-a',
      type: 'simplebezier',
      label: 'simplebezier',
      labelStyle: { fill: '#0f172a', fontWeight: 700 },
      labelBgStyle: { fill: '#fde68a', stroke: '#f59e0b' },
      labelBgPadding: [8, 4],
      labelBgBorderRadius: 8,
    },
    {
      id: 'smooth',
      source: 'multi-a',
      target: 'multi-b',
      type: 'smoothstep',
      label: 'borderRadius 20',
      labelShowBg: false,
      pathOptions: { borderRadius: 20, offset: 40 },
    },
    { id: 'curved', source: 'multi-b', target: 'edge-end', label: 'curvature 0.8', pathOptions: { curvature: 0.8 } },
    { id: 'toolbar-edge', source: 'child-2', target: 'aspect', type: 'toolbar' },
  ]);

  log(message: string): void {
    this.lastEvent.set(message);
  }

  onMiniMapClick({ position }: MiniMapClickEvent): void {
    this.lastEvent.set(`minimap click at ${Math.round(position.x)}, ${Math.round(position.y)}`);
  }

  setToolbar(position: Position | string, align: Align | string): void {
    this.position.set(position as Position);
    this.align.set(align as Align);
    this.nodes.update((nodes) =>
      nodes.map((n) => (n.id === 'toolbar-node' ? { ...n, data: { ...n.data, position, align } } : n)),
    );
  }
}
