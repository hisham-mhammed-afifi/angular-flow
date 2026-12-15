import { Injectable, signal } from '@angular/core';

/**
 * Tracks which `<ng-flow>` on the page is "active": the last one the pointer entered or that got focus.
 * Only the active flow reacts to keyboard shortcuts (delete, selection key, multi-selection key).
 */
@Injectable({ providedIn: 'root' })
export class ActiveFlowRegistry {
  private readonly registered = new Set<string>();
  private readonly activeId = signal<string | null>(null);

  /** The id of the flow that was activated last, or the only registered flow. */
  readonly active = () => this.activeId() ?? (this.registered.size === 1 ? [...this.registered][0] : null);

  register(id: string): void {
    this.registered.add(id);
  }

  unregister(id: string): void {
    this.registered.delete(id);
    if (this.activeId() === id) this.activeId.set(null);
  }

  activate(id: string): void {
    if (this.activeId() !== id) this.activeId.set(id);
  }

  isActive(id: string): boolean {
    return this.active() === id;
  }
}
