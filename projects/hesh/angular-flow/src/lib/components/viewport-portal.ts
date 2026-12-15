import { ChangeDetectionStrategy, Component, TemplateRef, viewChild, signal } from '@angular/core';

import { injectPortal } from '../portal';

/**
 * Renders its content inside the viewport, so it uses flow coordinates and moves with pan and zoom:
 *
 * ```html
 * <ng-flow-viewport-portal>
 *   <div style="position: absolute; transform: translate(100px, 50px)">Annotation</div>
 * </ng-flow-viewport-portal>
 * ```
 */
@Component({
  selector: 'ng-flow-viewport-portal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-template #content><ng-content /></ng-template>',
  host: { style: 'display: contents' },
})
export class ViewportPortalComponent {
  private readonly content = viewChild.required('content', { read: TemplateRef });

  constructor() {
    injectPortal('viewport', this.content, signal(true));
  }
}
