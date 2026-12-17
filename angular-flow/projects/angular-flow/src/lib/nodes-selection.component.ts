import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { XYDrag, getInternalNodesBounds, type XYDragInstance } from '@xyflow/system';

import { FlowStore } from './flow-store';
import { arrowKeyDiffs } from './utils';
import type { Node } from './types';

/**
 * The box around the selected nodes. It can be dragged to move all selected nodes at once.
 * Shown after a selection box was drawn. @internal
 */
@Component({
  selector: 'ng-flow-nodes-selection',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (bounds(); as b) {
      <div class="xy-flow__nodesselection xy-flow__container nopan" [style.transform]="transform()">
        <div
          #rect
          class="xy-flow__nodesselection-rect"
          [style.width.px]="b.width"
          [style.height.px]="b.height"
          [attr.tabindex]="store.props.disableKeyboardA11y() ? null : -1"
          (keydown)="onKeyDown($event)"
          (contextmenu)="onContextMenu($event)"
        ></div>
      </div>
    }
  `,
  host: { style: 'display: contents' },
})
export class NodesSelectionComponent {
  protected readonly store = inject(FlowStore);
  private readonly rect = viewChild<ElementRef<HTMLDivElement>>('rect');
  private drag: XYDragInstance | null = null;

  protected readonly bounds = computed(() => {
    const nodes = this.store.internalNodes();
    if (!nodes.some((n) => n.selected)) return null;
    const rect = getInternalNodesBounds(this.store.nodeLookup, { filter: (node) => !!node.selected });
    return Number.isFinite(rect.width) && Number.isFinite(rect.height) ? rect : null;
  });

  protected readonly transform = computed(() => {
    const [tx, ty, zoom] = this.store.transform();
    const b = this.bounds();
    return `translate(${tx}px, ${ty}px) scale(${zoom}) translate(${b?.x ?? 0}px, ${b?.y ?? 0}px)`;
  });

  constructor() {
    effect(() => {
      const element = this.rect()?.nativeElement;
      untracked(() => {
        if (!element) {
          this.drag?.destroy();
          this.drag = null;
          return;
        }
        this.drag ??= XYDrag<Node>({ getStoreItems: () => this.store.dragStoreItems() });
        this.drag.update({ domNode: element, noDragClassName: 'nodrag' });
        if (!this.store.props.disableKeyboardA11y()) element.focus({ preventScroll: true });
      });
    });
    inject(DestroyRef).onDestroy(() => this.drag?.destroy());
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (this.store.props.disableKeyboardA11y() || !Object.prototype.hasOwnProperty.call(arrowKeyDiffs, event.key)) return;
    event.preventDefault();
    const nodes = this.store.internalNodes().filter((n) => n.selected);
    this.store.moveSelectedNodes(arrowKeyDiffs[event.key], event.shiftKey ? 4 : 1);
    const first = nodes[0] && this.store.getInternalNode(nodes[0].id);
    if (first) this.store.announceMove(event.key.replace('Arrow', '').toLowerCase(), first.internals.positionAbsolute);
  }

  protected onContextMenu(event: MouseEvent): void {
    const nodes = this.store.props.nodes().filter((n) => n.selected);
    this.store.props.selectionContextMenu.emit({ event, nodes });
  }
}
