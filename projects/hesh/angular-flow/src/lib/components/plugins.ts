import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import {
  XYMinimap,
  getBoundsOfRects,
  getInternalNodesBounds,
  type PanelPosition,
  type XYMinimapInstance,
} from '@xyflow/system';

import { FlowStore } from '../flow-store';
import type { InternalNode } from '../types';

// -------------------------------------------------------------------------------------------------
// Panel
// -------------------------------------------------------------------------------------------------

/** Positions content above the canvas, e.g. a toolbar. */
@Component({
  selector: 'ng-flow-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    '[class]': '"xy-flow__panel " + position().split("-").join(" ")',
  },
})
export class PanelComponent {
  readonly position = input<PanelPosition>('top-left');
}

// -------------------------------------------------------------------------------------------------
// Background
// -------------------------------------------------------------------------------------------------

export type BackgroundVariant = 'dots' | 'lines' | 'cross';

let backgroundIdCounter = 0;

/** A dotted, lined or crossed background that moves with the viewport. */
@Component({
  selector: 'ng-flow-background',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="xy-flow__background xy-flow__container" [style.background-color]="bgColor() ?? null">
      <pattern
        [attr.id]="patternId"
        [attr.x]="pattern().x"
        [attr.y]="pattern().y"
        [attr.width]="pattern().gap"
        [attr.height]="pattern().gap"
        patternUnits="userSpaceOnUse"
        [attr.patternTransform]="'translate(-' + pattern().offset + ',-' + pattern().offset + ')'"
      >
        @if (variant() === 'dots') {
          <circle
            class="xy-flow__background-pattern dots"
            [attr.cx]="pattern().offset"
            [attr.cy]="pattern().offset"
            [attr.r]="pattern().offset"
            [style.fill]="color() ?? null"
          />
        } @else {
          <path
            class="xy-flow__background-pattern"
            [class]="variant()"
            [attr.d]="pattern().path"
            [attr.stroke-width]="lineWidth()"
            [style.stroke]="color() ?? null"
            fill="none"
          />
        }
      </pattern>
      <rect x="0" y="0" width="100%" height="100%" [attr.fill]="'url(#' + patternId + ')'" />
    </svg>
  `,
  host: { style: 'display: contents' },
})
export class BackgroundComponent {
  readonly variant = input<BackgroundVariant>('dots');
  /** Distance between pattern repetitions, in flow pixels. */
  readonly gap = input(20, { transform: numberAttribute });
  /** Dot radius or cross size. */
  readonly size = input<number | undefined>(undefined);
  readonly lineWidth = input(1, { transform: numberAttribute });
  readonly color = input<string>();
  readonly bgColor = input<string>();

  private readonly store = inject(FlowStore);
  readonly patternId = `${this.store.flowId}-bg-${++backgroundIdCounter}`;

  readonly pattern = computed(() => {
    const [tx, ty, zoom] = this.store.transform();
    const gap = this.gap() * zoom;
    const variant = this.variant();
    const size = (this.size() ?? (variant === 'dots' ? 1 : variant === 'cross' ? 6 : 0)) * zoom;
    const offset = variant === 'dots' ? size / 2 || 0.5 : variant === 'cross' ? size / 2 : 0;
    let path = '';
    if (variant === 'lines') {
      path = `M${gap / 2} 0 V${gap} M0 ${gap / 2} H${gap}`;
    } else if (variant === 'cross') {
      path = `M${size / 2} 0 V${size} M0 ${size / 2} H${size}`;
    }
    return { x: tx % gap, y: ty % gap, gap, offset, path };
  });
}

// -------------------------------------------------------------------------------------------------
// Controls
// -------------------------------------------------------------------------------------------------

/** Zoom in / zoom out / fit view / lock buttons. */
@Component({
  selector: 'ng-flow-controls',
  imports: [PanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-panel
      [position]="position()"
      class="xy-flow__controls"
      [class.horizontal]="orientation() === 'horizontal'"
      [class.vertical]="orientation() !== 'horizontal'"
      role="toolbar"
      aria-label="Flow controls"
    >
      @if (showZoom()) {
        <button type="button" class="xy-flow__controls-button xy-flow__controls-zoomin" title="Zoom in" aria-label="Zoom in" [disabled]="maxZoomReached()" (click)="zoomIn()">
          <svg viewBox="0 0 32 32"><path d="M32 18.133H18.133V32h-4.266V18.133H0v-4.266h13.867V0h4.266v13.867H32z" /></svg>
        </button>
        <button type="button" class="xy-flow__controls-button xy-flow__controls-zoomout" title="Zoom out" aria-label="Zoom out" [disabled]="minZoomReached()" (click)="zoomOut()">
          <svg viewBox="0 0 32 5"><path d="M0 0h32v4.2H0z" /></svg>
        </button>
      }
      @if (showFitView()) {
        <button type="button" class="xy-flow__controls-button xy-flow__controls-fitview" title="Fit view" aria-label="Fit view" (click)="fitView()">
          <svg viewBox="0 0 32 30"><path d="M3.692 4.63c0-.53.4-.938.939-.938h5.215V0H4.708C2.13 0 0 2.054 0 4.63v5.216h3.692V4.631zM27.354 0h-5.2v3.692h5.17c.53 0 .984.4.984.939v5.215H32V4.631A4.624 4.624 0 0027.354 0zm.954 24.83c0 .532-.4.94-.939.94h-5.215v3.768h5.215c2.577 0 4.631-2.13 4.631-4.707v-5.139h-3.692v5.139zm-23.677.94c-.531 0-.939-.4-.939-.94v-5.138H0v5.139c0 2.577 2.13 4.707 4.708 4.707h5.138V25.77H4.631z" /></svg>
        </button>
      }
      @if (showInteractive()) {
        <button type="button" class="xy-flow__controls-button xy-flow__controls-interactive" [title]="store.interactive() ? 'Lock' : 'Unlock'" [attr.aria-label]="store.interactive() ? 'Lock' : 'Unlock'" (click)="toggleInteractive()">
          @if (store.interactive()) {
            <svg viewBox="0 0 32 32"><path d="M8 14V10a8 8 0 0 1 15.5-2.8l-3.7 1.5A4 4 0 0 0 12 10v4h14v16H6V14z" /></svg>
          } @else {
            <svg viewBox="0 0 32 32"><path d="M8 14V10a8 8 0 0 1 16 0v4h2v16H6V14zm4 0h8v-4a4 4 0 0 0-8 0z" /></svg>
          }
        </button>
      }
      <ng-content />
    </ng-flow-panel>
  `,
  host: { style: 'display: contents' },
})
export class ControlsComponent {
  readonly position = input<PanelPosition>('bottom-left');
  readonly orientation = input<'horizontal' | 'vertical'>('vertical');
  readonly showZoom = input(true, { transform: booleanAttribute });
  readonly showFitView = input(true, { transform: booleanAttribute });
  readonly showInteractive = input(true, { transform: booleanAttribute });

  readonly zoomInClick = output<void>();
  readonly zoomOutClick = output<void>();
  readonly fitViewClick = output<void>();
  readonly interactiveChange = output<boolean>();

  protected readonly store = inject(FlowStore);

  readonly minZoomReached = computed(() => this.store.transform()[2] <= this.store.props.minZoom());
  readonly maxZoomReached = computed(() => this.store.transform()[2] >= this.store.props.maxZoom());

  zoomIn(): void {
    void this.store.zoomIn();
    this.zoomInClick.emit();
  }

  zoomOut(): void {
    void this.store.zoomOut();
    this.zoomOutClick.emit();
  }

  fitView(): void {
    void this.store.fitView({ duration: 200 });
    this.fitViewClick.emit();
  }

  toggleInteractive(): void {
    this.store.interactive.update((v) => !v);
    this.interactiveChange.emit(this.store.interactive());
  }
}

// -------------------------------------------------------------------------------------------------
// MiniMap
// -------------------------------------------------------------------------------------------------

/** A small overview of the whole flow. Drag or scroll it to move the viewport. */
@Component({
  selector: 'ng-flow-minimap',
  imports: [PanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-panel [position]="position()" class="xy-flow__minimap" [style.background-color]="bgColor() ?? null">
      <svg
        #svg
        class="xy-flow__minimap-svg"
        role="img"
        aria-label="Mini map"
        [attr.width]="width()"
        [attr.height]="height()"
        [attr.viewBox]="view().viewBox"
      >
        @for (node of nodes(); track node.id) {
          <rect
            class="xy-flow__minimap-node"
            [class.selected]="!!node.selected"
            [attr.x]="node.internals.positionAbsolute.x"
            [attr.y]="node.internals.positionAbsolute.y"
            [attr.width]="node.measured.width ?? 0"
            [attr.height]="node.measured.height ?? 0"
            [attr.rx]="nodeBorderRadius()"
            [attr.ry]="nodeBorderRadius()"
            [style.fill]="nodeFill(node)"
            [style.stroke]="nodeStrokeColor() ?? null"
          />
        }
        <path
          class="xy-flow__minimap-mask"
          [attr.d]="view().maskPath"
          fill-rule="evenodd"
          pointer-events="none"
          [style.fill]="maskColor() ?? null"
        />
      </svg>
    </ng-flow-panel>
  `,
  host: { style: 'display: contents' },
})
export class MiniMapComponent {
  readonly position = input<PanelPosition>('bottom-right');
  readonly width = input(200, { transform: numberAttribute });
  readonly height = input(150, { transform: numberAttribute });
  /** A color, or a function returning a color for each node. */
  readonly nodeColor = input<string | ((node: InternalNode) => string)>();
  readonly nodeStrokeColor = input<string>();
  readonly nodeBorderRadius = input(5, { transform: numberAttribute });
  readonly maskColor = input<string>();
  readonly bgColor = input<string>();
  readonly pannable = input(true, { transform: booleanAttribute });
  readonly zoomable = input(true, { transform: booleanAttribute });

  private readonly store = inject(FlowStore);
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private minimap: XYMinimapInstance | null = null;

  readonly nodes = computed(() => this.store.internalNodes().filter((n) => n.measured.width && n.measured.height));

  readonly view = computed(() => {
    const [tx, ty, zoom] = this.store.transform();
    const flowWidth = this.store.width();
    const flowHeight = this.store.height();
    const viewBB = { x: -tx / zoom, y: -ty / zoom, width: flowWidth / zoom, height: flowHeight / zoom };
    const nodes = this.nodes();
    const lookup = new Map(nodes.map((n) => [n.id, n]));
    const boundingRect = nodes.length ? getBoundsOfRects(getInternalNodesBounds(lookup), viewBB) : viewBB;

    const elementWidth = this.width();
    const elementHeight = this.height();
    const viewScale = Math.max(boundingRect.width / elementWidth, boundingRect.height / elementHeight) || 1;
    const viewWidth = viewScale * elementWidth;
    const viewHeight = viewScale * elementHeight;
    const offset = 5 * viewScale;
    const x = boundingRect.x - (viewWidth - boundingRect.width) / 2 - offset;
    const y = boundingRect.y - (viewHeight - boundingRect.height) / 2 - offset;
    const width = viewWidth + offset * 2;
    const height = viewHeight + offset * 2;

    return {
      viewScale,
      viewBox: `${x} ${y} ${width} ${height}`,
      maskPath:
        `M${x - offset},${y - offset}h${width + offset * 2}v${height + offset * 2}h${-width - offset * 2}z ` +
        `M${viewBB.x},${viewBB.y}h${viewBB.width}v${viewBB.height}h${-viewBB.width}z`,
    };
  });

  constructor() {
    effect(() => {
      if (!this.store.panZoomReady()) return;
      const params = {
        translateExtent: this.store.props.translateExtent(),
        width: this.store.width(),
        height: this.store.height(),
        pannable: this.pannable(),
        zoomable: this.zoomable(),
      };
      untracked(() => {
        this.minimap ??= XYMinimap({
          domNode: this.svg().nativeElement,
          panZoom: this.store.panZoom!,
          getTransform: () => this.store.transform(),
          getViewScale: () => this.view().viewScale,
        });
        this.minimap.update(params);
      });
    });

    inject(DestroyRef).onDestroy(() => this.minimap?.destroy());
  }

  nodeFill(node: InternalNode): string | null {
    const color = this.nodeColor();
    if (!color) return null;
    return typeof color === 'function' ? color(node) : color;
  }
}
