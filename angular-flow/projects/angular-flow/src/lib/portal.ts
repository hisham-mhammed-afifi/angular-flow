import { effect, inject, untracked, type Signal, type TemplateRef } from '@angular/core';

import { FlowStore, type PortalLayer } from './flow-store';

/**
 * Renders a template in one of the flow's layers (viewport, edge labels, node toolbars) for as long as
 * `enabled` is true. The template keeps the injector of where it was declared.
 */
export function injectPortal(
  layer: PortalLayer,
  template: Signal<TemplateRef<unknown> | undefined>,
  enabled: Signal<boolean>,
): void {
  const store = inject(FlowStore);
  effect((onCleanup) => {
    const tpl = template();
    if (!tpl || !enabled()) return;
    const remove = untracked(() => store.addPortal(layer, { template: tpl }));
    onCleanup(remove);
  });
}
