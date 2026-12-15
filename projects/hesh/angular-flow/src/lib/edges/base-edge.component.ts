import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { FlowStore } from '../flow-store';
import { injectPortal } from '../portal';

type StyleMap = Record<string, string | number>;

/** Maps React Flow's SVG-style keys of `labelBgStyle` (`fill`, `stroke`, `strokeWidth`) to CSS for the HTML label. */
export function edgeLabelBgCss(style: StyleMap | undefined): StyleMap {
  const css: StyleMap = {};
  for (const [key, value] of Object.entries(style ?? {})) {
    if (key === 'fill') css['background-color'] = value;
    else if (key === 'stroke') css['border-color'] = value;
    else if (key === 'strokeWidth' || key === 'stroke-width') css['border-width'] = value;
    else if (key === 'fillOpacity' || key === 'fill-opacity') css['opacity'] = value;
    else css[key] = value;
  }
  if (css['border-color'] !== undefined || css['border-width'] !== undefined) css['border-style'] ??= 'solid';
  return css;
}

/** Maps SVG-style keys of `labelStyle` (`fill`) to CSS for the HTML label text. */
export function edgeLabelTextCss(style: StyleMap | undefined): StyleMap {
  const css: StyleMap = {};
  for (const [key, value] of Object.entries(style ?? {})) css[key === 'fill' ? 'color' : key] = value;
  return css;
}

/** The inline style of the label box: background, padding and radius, only for what was set. */
export function edgeLabelBoxStyle(options: {
  showBg?: boolean;
  bgStyle?: StyleMap;
  padding?: [number, number];
  borderRadius?: number;
}): StyleMap {
  const css: StyleMap = {};
  if (options.showBg === false) css['background'] = 'transparent';
  if (options.padding) css['padding'] = `${options.padding[1]}px ${options.padding[0]}px`;
  if (options.borderRadius !== undefined) css['border-radius'] = `${options.borderRadius}px`;
  return { ...css, ...(options.showBg === false ? {} : edgeLabelBgCss(options.bgStyle)) };
}

/**
 * Renders an edge path plus an invisible, wider path that makes the edge easy to click.
 * Use it inside custom edge components:
 *
 * ```html
 * <ng-flow-base-edge [path]="path()" [markerEnd]="markerEnd()" />
 * ```
 */
@Component({
  selector: 'ng-flow-base-edge',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg>
      <path
        class="xy-flow__edge-path"
        [attr.id]="id() ?? null"
        [attr.d]="path()"
        [attr.marker-end]="markerEnd() || null"
        [attr.marker-start]="markerStart() || null"
        [style]="style() ?? null"
        fill="none"
      />
      @if (interactionWidth()) {
        <path
          class="xy-flow__edge-interaction"
          [attr.d]="path()"
          fill="none"
          stroke-opacity="0"
          [attr.stroke-width]="interactionWidth()"
        />
      }
    </svg>
    <ng-template #labelTemplate>
      <div
        class="xy-flow__edge-label nodrag nopan"
        [style.transform]="labelTransform()"
        [style]="boxStyle()"
      >
        <span [style]="textStyle()">{{ label() }}</span>
      </div>
    </ng-template>
    @if (hasLabel() && !lifted()) {
      <ng-container [ngTemplateOutlet]="labelTemplate" />
    }
  `,
  host: { style: 'display: contents' },
})
export class BaseEdgeComponent {
  readonly id = input<string>();
  readonly path = input.required<string>();
  readonly markerStart = input<string>();
  readonly markerEnd = input<string>();
  readonly style = input<StyleMap>();
  readonly interactionWidth = input(20);
  readonly label = input<string>();
  readonly labelX = input(0);
  readonly labelY = input(0);
  readonly labelStyle = input<StyleMap>();
  /** Show a background behind the label. Default `true`. */
  readonly labelShowBg = input<boolean>();
  readonly labelBgStyle = input<StyleMap>();
  /** `[horizontal, vertical]` padding of the label background in pixels. */
  readonly labelBgPadding = input<[number, number]>();
  readonly labelBgBorderRadius = input<number>();

  private readonly store = inject(FlowStore, { optional: true });
  private readonly labelTemplate = viewChild.required('labelTemplate', { read: TemplateRef });

  readonly hasLabel = computed(() => !!this.label());
  /** True when the label is drawn in the shared layer above the nodes. */
  protected readonly lifted = computed(() => !!this.store?.props.edgeLabelsAboveNodes());
  readonly labelTransform = computed(
    () => `translate(-50%, -50%) translate(${this.labelX()}px, ${this.labelY()}px)`,
  );
  protected readonly boxStyle = computed(() =>
    edgeLabelBoxStyle({
      showBg: this.labelShowBg(),
      bgStyle: this.labelBgStyle(),
      padding: this.labelBgPadding(),
      borderRadius: this.labelBgBorderRadius(),
    }),
  );
  protected readonly textStyle = computed(() => edgeLabelTextCss(this.labelStyle()));

  constructor() {
    if (this.store) {
      injectPortal(
        'edgeLabels',
        computed(() => this.labelTemplate()),
        computed(() => this.hasLabel() && this.lifted()),
      );
    }
  }
}

/**
 * An HTML label positioned at a point on the canvas (flow coordinates). Use it in custom edges
 * to render buttons or rich content on an edge. With `[edgeLabelsAboveNodes]` it is drawn above all nodes:
 *
 * ```html
 * <ng-flow-edge-label [x]="labelX()" [y]="labelY()"><button>×</button></ng-flow-edge-label>
 * ```
 */
@Component({
  selector: 'ng-flow-edge-label',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #labelTemplate>
      <div class="xy-flow__edge-label nodrag nopan" [style.transform]="transform()"><ng-content /></div>
    </ng-template>
    @if (!lifted()) {
      <ng-container [ngTemplateOutlet]="labelTemplate" />
    }
  `,
  host: { style: 'display: contents' },
})
export class EdgeLabelComponent {
  readonly x = input(0);
  readonly y = input(0);
  readonly transform = computed(() => `translate(-50%, -50%) translate(${this.x()}px, ${this.y()}px)`);

  private readonly store = inject(FlowStore, { optional: true });
  private readonly labelTemplate = viewChild.required('labelTemplate', { read: TemplateRef });
  protected readonly lifted = computed(() => !!this.store?.props.edgeLabelsAboveNodes());

  constructor() {
    if (this.store) {
      injectPortal(
        'edgeLabels',
        computed(() => this.labelTemplate()),
        this.lifted,
      );
    }
  }
}
