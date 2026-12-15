import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  booleanAttribute,
  computed,
  inject,
  input,
  numberAttribute,
  viewChild,
} from '@angular/core';
import { getEdgeToolbarTransform } from '@xyflow/system';

import { EdgeContext } from '../edge-context';
import { FlowStore } from '../flow-store';
import { injectPortal } from '../portal';

/**
 * A toolbar at a point of an edge (usually its center). It does not scale with the zoom.
 *
 * ```html
 * <ng-flow-edge-toolbar [x]="labelX()" [y]="labelY()"><button>×</button></ng-flow-edge-toolbar>
 * ```
 */
@Component({
  selector: 'ng-flow-edge-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #content>
      <div
        class="xy-flow__edge-toolbar nodrag nopan"
        [class]="className() ?? ''"
        [style.position]="'absolute'"
        [style.transform]="transform()"
        [style.z-index]="zIndex()"
        [style.pointer-events]="'all'"
        [style.transform-origin]="'0 0'"
        [style]="style() ?? null"
        [attr.data-id]="id()"
      >
        <ng-content />
      </div>
    </ng-template>
  `,
  host: { style: 'display: contents' },
})
export class EdgeToolbarComponent {
  /** Defaults to the edge this toolbar is rendered in. */
  readonly edgeId = input<string>();
  readonly x = input.required({ transform: numberAttribute });
  readonly y = input.required({ transform: numberAttribute });
  /** Force the toolbar on or off. By default it shows while the edge is selected. */
  readonly isVisible = input<boolean | undefined, boolean | string | undefined>(undefined, {
    transform: (v) => (v === undefined ? undefined : booleanAttribute(v)),
  });
  readonly alignX = input<'left' | 'center' | 'right'>('center');
  readonly alignY = input<'top' | 'center' | 'bottom'>('center');
  readonly className = input<string>();
  readonly style = input<Record<string, string | number>>();

  private readonly store = inject(FlowStore);
  private readonly context = inject(EdgeContext, { optional: true });
  private readonly content = viewChild.required('content', { read: TemplateRef });

  protected readonly id = computed(() => this.edgeId() ?? this.context?.id() ?? '');
  private readonly rendered = computed(() => this.store.renderedEdgeLookup().get(this.id()));

  protected readonly active = computed(() => {
    const visible = this.isVisible();
    const rendered = this.rendered();
    return !!rendered && (typeof visible === 'boolean' ? visible : !!rendered.edge.selected);
  });

  protected readonly transform = computed(() =>
    getEdgeToolbarTransform(this.x(), this.y(), this.store.transform()[2], this.alignX(), this.alignY()),
  );
  protected readonly zIndex = computed(() => this.rendered()?.zIndex ?? 0);

  constructor() {
    injectPortal(
      'edgeLabels',
      computed(() => this.content()),
      this.active,
    );
  }
}
