import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChild,
  effect,
  inject,
  input,
  numberAttribute,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  XYMinimap,
  getBoundsOfRects,
  getInternalNodesBounds,
  type PanelPosition,
  type Transform,
  type XYPosition,
  type XYMinimapInstance,
} from '@xyflow/system';

import { FlowStore } from '../flow-store';
import type { FitViewOptions, InternalNode, Node } from '../types';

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

const defaultBackgroundSize: Record<BackgroundVariant, number> = { dots: 1, lines: 1, cross: 6 };

export interface BackgroundPattern {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Shift of the pattern, so its first dot or line sits at the offset. */
  translateX: number;
  translateY: number;
  /** Dot radius. */
  radius: number;
  /** Path of a line or cross pattern. */
  path: string;
}

/** The numbers an SVG `<pattern>` needs for a background at a viewport transform. Same math as React Flow. */
export function getBackgroundPattern(
  transform: Transform,
  options: {
    variant: BackgroundVariant;
    gap: number | [number, number];
    size?: number;
    offset: number | [number, number];
  },
): BackgroundPattern {
  const zoom = transform[2];
  const gap: [number, number] = Array.isArray(options.gap) ? options.gap : [options.gap, options.gap];
  const scaledGap: [number, number] = [gap[0] * zoom || 1, gap[1] * zoom || 1];
  const scaledSize = (options.size || defaultBackgroundSize[options.variant]) * zoom;
  const offset: [number, number] = Array.isArray(options.offset) ? options.offset : [options.offset, options.offset];
  const dimensions: [number, number] = options.variant === 'cross' ? [scaledSize, scaledSize] : scaledGap;
  return {
    x: transform[0] % scaledGap[0],
    y: transform[1] % scaledGap[1],
    width: scaledGap[0],
    height: scaledGap[1],
    translateX: offset[0] * zoom + dimensions[0] / 2,
    translateY: offset[1] * zoom + dimensions[1] / 2,
    radius: scaledSize / 2,
    path: `M${dimensions[0] / 2} 0 V${dimensions[1]} M0 ${dimensions[1] / 2} H${dimensions[0]}`,
  };
}

let backgroundIdCounter = 0;

/**
 * A dotted, lined or crossed background that moves with the viewport. Use several, each with an `id`, to layer patterns:
 *
 * ```html
 * <ng-flow-background id="1" [gap]="10" variant="lines" />
 * <ng-flow-background id="2" [gap]="100" variant="lines" color="#ccc" />
 * ```
 */
@Component({
  selector: 'ng-flow-background',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      class="xy-flow__background xy-flow__container"
      [class]="className() ?? ''"
      [style.--xy-background-color-props]="bgColor() ?? null"
      [style.--xy-background-pattern-color-props]="color() ?? null"
    >
      <pattern
        [attr.id]="patternId"
        [attr.x]="pattern().x"
        [attr.y]="pattern().y"
        [attr.width]="pattern().width"
        [attr.height]="pattern().height"
        patternUnits="userSpaceOnUse"
        [attr.patternTransform]="'translate(' + -pattern().translateX + ',' + -pattern().translateY + ')'"
      >
        @if (variant() === 'dots') {
          <circle
            class="xy-flow__background-pattern dots"
            [class]="patternClassName() ?? ''"
            [attr.cx]="pattern().radius"
            [attr.cy]="pattern().radius"
            [attr.r]="pattern().radius"
          />
        } @else {
          <path
            class="xy-flow__background-pattern"
            [class]="variant() + ' ' + (patternClassName() ?? '')"
            [attr.d]="pattern().path"
            [attr.stroke-width]="lineWidth()"
          />
        }
      </pattern>
      <rect x="0" y="0" width="100%" height="100%" [attr.fill]="'url(#' + patternId + ')'" />
    </svg>
  `,
  host: { style: 'display: contents' },
})
export class BackgroundComponent {
  /** Needed to layer several backgrounds: it is part of the SVG pattern id. */
  readonly id = input<string>();
  readonly variant = input<BackgroundVariant>('dots');
  /** Distance between pattern repetitions, in flow pixels. One number or `[x, y]`. */
  readonly gap = input<number | [number, number]>(20);
  /** Dot diameter or cross size. */
  readonly size = input<number | undefined>(undefined);
  readonly lineWidth = input(1, { transform: numberAttribute });
  /** Shifts the pattern, in flow pixels. One number or `[x, y]`. */
  readonly offset = input<number | [number, number]>(0);
  readonly color = input<string>();
  readonly bgColor = input<string>();
  readonly className = input<string>();
  readonly patternClassName = input<string>();

  private readonly store = inject(FlowStore);
  private readonly uid = ++backgroundIdCounter;
  get patternId(): string {
    return `${this.store.flowId}-bg-${this.id() ?? this.uid}`;
  }

  readonly pattern = computed(() =>
    getBackgroundPattern(this.store.transform(), {
      variant: this.variant(),
      gap: this.gap(),
      size: this.size(),
      offset: this.offset(),
    }),
  );
}

// -------------------------------------------------------------------------------------------------
// Controls
// -------------------------------------------------------------------------------------------------

/** A button for `<ng-flow-controls>`: `<ng-flow-control-button title="Reset" (click)="reset()">↺</ng-flow-control-button>`. */
@Component({
  selector: 'ng-flow-control-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="xy-flow__controls-button"
      [class]="buttonClass() ?? ''"
      [disabled]="disabled()"
      [attr.title]="title() ?? null"
      [attr.aria-label]="ariaLabel() ?? title() ?? null"
      [attr.aria-pressed]="pressed() === undefined ? null : pressed()"
    >
      <ng-content />
    </button>
  `,
  host: { style: 'display: contents' },
})
export class ControlButtonComponent {
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly title = input<string>();
  readonly ariaLabel = input<string>();
  readonly buttonClass = input<string>();
  /** Makes the button a toggle: sets `aria-pressed`. */
  readonly pressed = input<boolean>();
}

/** Zoom in / zoom out / fit view / lock buttons. Add your own with `<ng-flow-control-button>`. */
@Component({
  selector: 'ng-flow-controls',
  imports: [PanelComponent, ControlButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-panel
      [position]="position()"
      class="xy-flow__controls"
      [class.horizontal]="orientation() === 'horizontal'"
      [class.vertical]="orientation() !== 'horizontal'"
      role="toolbar"
      [attr.aria-label]="ariaLabel() ?? labels()['controls.ariaLabel']"
    >
      @if (showZoom()) {
        <ng-flow-control-button buttonClass="xy-flow__controls-zoomin" [title]="labels()['controls.zoomIn.ariaLabel']" [disabled]="maxZoomReached()" (click)="onZoomIn()">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M32 18.133H18.133V32h-4.266V18.133H0v-4.266h13.867V0h4.266v13.867H32z" /></svg>
        </ng-flow-control-button>
        <ng-flow-control-button buttonClass="xy-flow__controls-zoomout" [title]="labels()['controls.zoomOut.ariaLabel']" [disabled]="minZoomReached()" (click)="onZoomOut()">
          <svg viewBox="0 0 32 5" aria-hidden="true"><path d="M0 0h32v4.2H0z" /></svg>
        </ng-flow-control-button>
      }
      @if (showFitView()) {
        <ng-flow-control-button buttonClass="xy-flow__controls-fitview" [title]="labels()['controls.fitView.ariaLabel']" (click)="onFitView()">
          <svg viewBox="0 0 32 30" aria-hidden="true"><path d="M3.692 4.63c0-.53.4-.938.939-.938h5.215V0H4.708C2.13 0 0 2.054 0 4.63v5.216h3.692V4.631zM27.354 0h-5.2v3.692h5.17c.53 0 .984.4.984.939v5.215H32V4.631A4.624 4.624 0 0027.354 0zm.954 24.83c0 .532-.4.94-.939.94h-5.215v3.768h5.215c2.577 0 4.631-2.13 4.631-4.707v-5.139h-3.692v5.139zm-23.677.94c-.531 0-.939-.4-.939-.94v-5.138H0v5.139c0 2.577 2.13 4.707 4.708 4.707h5.138V25.77H4.631z" /></svg>
        </ng-flow-control-button>
      }
      @if (showInteractive()) {
        <ng-flow-control-button buttonClass="xy-flow__controls-interactive" [title]="labels()['controls.interactive.ariaLabel']" [pressed]="!store.interactive()" (click)="toggleInteractive()">
          @if (store.interactive()) {
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 14V10a8 8 0 0 1 15.5-2.8l-3.7 1.5A4 4 0 0 0 12 10v4h14v16H6V14z" /></svg>
          } @else {
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 14V10a8 8 0 0 1 16 0v4h2v16H6V14zm4 0h8v-4a4 4 0 0 0-8 0z" /></svg>
          }
        </ng-flow-control-button>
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
  /** Options of the fit view button. */
  readonly fitViewOptions = input<FitViewOptions>();
  /** Overrides `ariaLabelConfig['controls.ariaLabel']`. */
  readonly ariaLabel = input<string>();

  readonly zoomIn = output<void>();
  readonly zoomOut = output<void>();
  readonly fitView = output<void>();
  readonly interactiveChange = output<boolean>();

  protected readonly store = inject(FlowStore);
  protected readonly labels = this.store.ariaLabelConfig;

  readonly minZoomReached = computed(() => this.store.transform()[2] <= this.store.props.minZoom());
  readonly maxZoomReached = computed(() => this.store.transform()[2] >= this.store.props.maxZoom());

  onZoomIn(): void {
    void this.store.zoomIn();
    this.zoomIn.emit();
  }

  onZoomOut(): void {
    void this.store.zoomOut();
    this.zoomOut.emit();
  }

  onFitView(): void {
    void this.store.fitView({ duration: 200, ...this.fitViewOptions() });
    this.fitView.emit();
  }

  toggleInteractive(): void {
    this.store.interactive.update((v) => !v);
    this.interactiveChange.emit(this.store.interactive());
  }
}

// -------------------------------------------------------------------------------------------------
// MiniMap
// -------------------------------------------------------------------------------------------------

/** What a `<ng-template ngFlowMiniMapNode>` receives as its implicit context. */
export interface MiniMapNodeTemplateContext {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  selected: boolean;
  color: string | undefined;
  strokeColor: string | undefined;
  strokeWidth: number | undefined;
  className: string;
  borderRadius: number;
  node: Node;
}

/** Marks a template that draws a node in the minimap. Use the `svg:` prefix for SVG elements. */
@Directive({ selector: 'ng-template[ngFlowMiniMapNode]' })
export class MiniMapNodeTemplateDirective {
  static ngTemplateContextGuard(_: MiniMapNodeTemplateDirective, ctx: unknown): ctx is { $implicit: MiniMapNodeTemplateContext } {
    return true;
  }
}

export interface MiniMapClickEvent {
  event: MouseEvent;
  /** The clicked point, in flow coordinates. */
  position: XYPosition;
}
export interface MiniMapNodeClickEvent {
  event: MouseEvent;
  node: Node;
}

type NodeAttribute<T> = T | ((node: Node) => T);

function resolve<T>(value: NodeAttribute<T> | undefined, node: Node): T | undefined {
  return typeof value === 'function' ? (value as (node: Node) => T)(node) : value;
}

/** A small overview of the whole flow. Drag or scroll it to move the viewport. */
@Component({
  selector: 'ng-flow-minimap',
  imports: [PanelComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-panel
      [position]="position()"
      class="xy-flow__minimap"
      [style.--xy-minimap-background-color-props]="bgColor() ?? null"
      [style.--xy-minimap-mask-background-color-props]="maskColor() ?? null"
      [style.--xy-minimap-mask-stroke-color-props]="maskStrokeColor() ?? null"
      [style.--xy-minimap-mask-stroke-width-props]="maskStrokeWidth() === undefined ? null : maskStrokeWidth()! * view().viewScale"
    >
      <svg
        #svg
        class="xy-flow__minimap-svg"
        role="img"
        [attr.aria-labelledby]="label() ? labelId : null"
        [attr.width]="width()"
        [attr.height]="height()"
        [attr.viewBox]="view().viewBox"
        (click)="onSvgClick($event)"
      >
        @if (label()) {
          <title [attr.id]="labelId">{{ label() }}</title>
        }
        @for (item of items(); track item.id) {
          @if (nodeTemplate(); as template) {
            <!-- a template cannot bind the click of the shape it draws, so the wrapper reports it like the default rect does -->
            <g (click)="onNodeClick($event, item.node)">
              <ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="{ $implicit: item }" />
            </g>
          } @else {
            <rect
              class="xy-flow__minimap-node"
              [class]="item.className"
              [class.selected]="item.selected"
              [attr.x]="item.x"
              [attr.y]="item.y"
              [attr.width]="item.width"
              [attr.height]="item.height"
              [attr.rx]="item.borderRadius"
              [attr.ry]="item.borderRadius"
              [style.fill]="item.color ?? null"
              [style.stroke]="item.strokeColor ?? null"
              [style.stroke-width]="item.strokeWidth ?? null"
              (click)="onNodeClick($event, item.node)"
            />
          }
        }
        <path
          class="xy-flow__minimap-mask"
          [attr.d]="view().maskPath"
          fill-rule="evenodd"
          pointer-events="none"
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
  readonly nodeColor = input<NodeAttribute<string>>();
  readonly nodeStrokeColor = input<NodeAttribute<string>>();
  /** A CSS class, or a function returning one for each node. */
  readonly nodeClassName = input<NodeAttribute<string>>('');
  readonly nodeBorderRadius = input(5, { transform: numberAttribute });
  readonly nodeStrokeWidth = input<number | undefined, number | string | undefined>(undefined, {
    transform: (v) => (v === undefined ? undefined : Number(v)),
  });
  readonly maskColor = input<string>();
  readonly maskStrokeColor = input<string>();
  readonly maskStrokeWidth = input<number | undefined, number | string | undefined>(undefined, {
    transform: (v) => (v === undefined ? undefined : Number(v)),
  });
  readonly bgColor = input<string>();
  readonly pannable = input(true, { transform: booleanAttribute });
  readonly zoomable = input(true, { transform: booleanAttribute });
  /** Invert the pan direction when dragging the minimap. */
  readonly inversePan = input(false, { transform: booleanAttribute });
  /** How much a wheel tick zooms the minimap. */
  readonly zoomStep = input(1, { transform: numberAttribute });
  /** Space around the nodes, relative to the minimap scale. */
  readonly offsetScale = input(5, { transform: numberAttribute });
  /** Overrides `ariaLabelConfig['minimap.ariaLabel']`. */
  readonly ariaLabel = input<string>();
  protected readonly label = computed(() => this.ariaLabel() ?? this.store.ariaLabelConfig()['minimap.ariaLabel']);

  /** The minimap was clicked. Emits the point in flow coordinates, e.g. to center the viewport there. */
  readonly minimapClick = output<MiniMapClickEvent>();
  /** A node in the minimap was clicked. */
  readonly nodeClick = output<MiniMapNodeClickEvent>();

  /** A custom node shape: `<ng-template ngFlowMiniMapNode let-n><svg:circle … /></ng-template>`. */
  readonly nodeTemplate = contentChild(MiniMapNodeTemplateDirective, { read: TemplateRef });

  private readonly store = inject(FlowStore);
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private minimap: XYMinimapInstance | null = null;
  protected readonly labelId = `${this.store.flowId}-minimap-desc`;

  readonly nodes = computed(() => this.store.internalNodes().filter((n) => n.measured.width && n.measured.height));

  /** Items by node id. An item is only rebuilt when its node or one of the appearance inputs changed. */
  private readonly itemCache = new Map<
    string,
    { internal: InternalNode; inputs: unknown[]; item: MiniMapNodeTemplateContext }
  >();

  readonly items = computed<MiniMapNodeTemplateContext[]>(() => {
    const inputs = [
      this.nodeColor(),
      this.nodeStrokeColor(),
      this.nodeStrokeWidth(),
      this.nodeClassName(),
      this.nodeBorderRadius(),
    ];
    const hasFunction = inputs.some((v) => typeof v === 'function');
    const items: MiniMapNodeTemplateContext[] = [];
    const seen = new Set<string>();
    for (const internal of this.nodes()) {
      seen.add(internal.id);
      const cached = this.itemCache.get(internal.id);
      // functions may read other signals, so their results are not reused
      if (!hasFunction && cached && cached.internal === internal && cached.inputs.every((v, i) => v === inputs[i])) {
        items.push(cached.item);
        continue;
      }
      const node = internal.internals.userNode as Node;
      const item: MiniMapNodeTemplateContext = {
        id: node.id,
        x: internal.internals.positionAbsolute.x,
        y: internal.internals.positionAbsolute.y,
        width: internal.measured.width ?? 0,
        height: internal.measured.height ?? 0,
        selected: !!node.selected,
        color: resolve(inputs[0] as NodeAttribute<string>, node),
        strokeColor: resolve(inputs[1] as NodeAttribute<string>, node),
        strokeWidth: inputs[2] as number | undefined,
        className: resolve(inputs[3] as NodeAttribute<string>, node) ?? '',
        borderRadius: inputs[4] as number,
        node,
      };
      this.itemCache.set(internal.id, { internal, inputs, item });
      items.push(item);
    }
    if (this.itemCache.size > seen.size) {
      for (const id of this.itemCache.keys()) if (!seen.has(id)) this.itemCache.delete(id);
    }
    return items;
  });

  readonly view = computed(() => {
    const [tx, ty, zoom] = this.store.transform();
    const viewBB = { x: -tx / zoom, y: -ty / zoom, width: this.store.width() / zoom, height: this.store.height() / zoom };
    const nodes = this.nodes();
    const lookup = new Map(nodes.map((n) => [n.id, n]));
    const boundingRect = nodes.length ? getBoundsOfRects(getInternalNodesBounds(lookup), viewBB) : viewBB;

    const elementWidth = this.width();
    const elementHeight = this.height();
    const viewScale = Math.max(boundingRect.width / elementWidth, boundingRect.height / elementHeight) || 1;
    const viewWidth = viewScale * elementWidth;
    const viewHeight = viewScale * elementHeight;
    const offset = this.offsetScale() * viewScale;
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
        inversePan: this.inversePan(),
        zoomStep: this.zoomStep(),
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

  protected onSvgClick(event: MouseEvent): void {
    const pointer = this.minimap?.pointer(event);
    if (pointer) this.minimapClick.emit({ event, position: { x: pointer[0], y: pointer[1] } });
  }

  protected onNodeClick(event: MouseEvent, node: Node): void {
    this.nodeClick.emit({ event, node });
  }
}
