import { Directive } from '@angular/core';

import { FlowStore } from './flow-store';
import { FlowService, flowServiceFactory } from './flow.service';

/**
 * Lets components outside `<ng-flow>` inject `FlowService` and use the `inject*` helpers, like React Flow's
 * `<ReactFlowProvider>`. Put it on any element (or use it as a host directive) that contains the flow:
 *
 * ```html
 * <div ngFlowProvider>
 *   <app-sidebar />   <!-- inject(FlowService) works here -->
 *   <ng-flow [(nodes)]="nodes" />
 * </div>
 * ```
 *
 * The `<ng-flow>` inside reuses the provider's state. Nodes added through the service before the flow renders
 * are handed to the flow. One provider serves one flow.
 */
@Directive({
  selector: '[ngFlowProvider]',
  providers: [
    {
      provide: FlowStore,
      useFactory: () => {
        const store = new FlowStore();
        store.shared = true;
        return store;
      },
    },
    { provide: FlowService, useFactory: flowServiceFactory },
  ],
})
export class FlowProviderDirective {}
