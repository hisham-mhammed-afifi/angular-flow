import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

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
    @if (hasLabel()) {
      <div class="xy-flow__edge-label nodrag nopan" [style.transform]="labelTransform()" [style]="labelStyle() ?? null">
        {{ label() }}
      </div>
    }
  `,
  host: { style: 'display: contents' },
})
export class BaseEdgeComponent {
  readonly id = input<string>();
  readonly path = input.required<string>();
  readonly markerStart = input<string>();
  readonly markerEnd = input<string>();
  readonly style = input<Record<string, string | number>>();
  readonly interactionWidth = input(20);
  readonly label = input<string>();
  readonly labelX = input(0);
  readonly labelY = input(0);
  readonly labelStyle = input<Record<string, string | number>>();

  readonly hasLabel = computed(() => !!this.label());
  readonly labelTransform = computed(
    () => `translate(-50%, -50%) translate(${this.labelX()}px, ${this.labelY()}px)`,
  );
}

/**
 * An HTML label positioned at a point on the canvas (flow coordinates). Use it in custom edges
 * to render buttons or rich content on an edge:
 *
 * ```html
 * <ng-flow-edge-label [x]="labelX()" [y]="labelY()"><button>×</button></ng-flow-edge-label>
 * ```
 */
@Component({
  selector: 'ng-flow-edge-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    class: 'xy-flow__edge-label nodrag nopan',
    '[style.transform]': 'transform()',
  },
})
export class EdgeLabelComponent {
  readonly x = input(0);
  readonly y = input(0);
  readonly transform = computed(() => `translate(-50%, -50%) translate(${this.x()}px, ${this.y()}px)`);
}
