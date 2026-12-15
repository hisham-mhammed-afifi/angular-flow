import type { Signal } from '@angular/core';

import type { Edge } from './types';

/** Available to every component rendered inside an edge (custom edges, edge toolbars, labels). */
export class EdgeContext {
  constructor(
    /** The edge id. */
    readonly id: Signal<string>,
    /** The edge. */
    readonly edge: Signal<Edge>,
  ) {}
}
