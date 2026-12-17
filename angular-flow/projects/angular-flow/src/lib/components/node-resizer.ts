import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  booleanAttribute,
  output,
  untracked,
} from '@angular/core';
import {
  ResizeControlVariant,
  XYResizer,
  XY_RESIZER_HANDLE_POSITIONS,
  XY_RESIZER_LINE_POSITIONS,
  evaluateAbsolutePosition,
  handleExpandParent,
  positionChange,
  type ControlPosition,
  type DimensionChange,
  type NodeChange,
  type NodeLookup,
  type NodeOrigin,
  type ParentExpandChild,
  type ParentLookup,
  type ResizeControlDirection,
  type ResizeDragEvent,
  type ResizeParams,
  type ResizeParamsWithDirection,
  type ShouldResize,
  type XYPosition,
  type XYResizerChange,
  type XYResizerChildChange,
  type XYResizerInstance,
} from '@xyflow/system';

import { FlowStore } from '../flow-store';
import { NodeContext } from '../node-context';
import type { Node } from '../types';

export type ResizeVariant = 'handle' | 'line';

export interface ResizeEvent {
  event: ResizeDragEvent;
  params: ResizeParams;
}
export interface ResizeEventWithDirection {
  event: ResizeDragEvent;
  params: ResizeParamsWithDirection;
}

/**
 * Turns what `XYResizer` reports into node changes: the new position and size, the expanded parent
 * (for `expandParent` nodes) and moved child nodes. A port of React Flow's `NodeResizeControl`.
 */
export function getResizeChanges(
  id: string,
  change: XYResizerChange,
  childChanges: XYResizerChildChange[],
  lookups: { nodeLookup: NodeLookup; parentLookup: ParentLookup; nodeOrigin: NodeOrigin },
  resizeDirection?: ResizeControlDirection,
): NodeChange<Node>[] {
  const { nodeLookup, parentLookup, nodeOrigin } = lookups;
  const changes: NodeChange[] = [];
  const nextPosition: { x?: number; y?: number } = { x: change.x, y: change.y };
  const node = nodeLookup.get(id);

  if (node && node.expandParent && node.parentId) {
    const origin = node.origin ?? nodeOrigin;
    const width = change.width ?? node.measured.width ?? 0;
    const height = change.height ?? node.measured.height ?? 0;
    const child: ParentExpandChild = {
      id: node.id,
      parentId: node.parentId,
      rect: {
        width,
        height,
        ...evaluateAbsolutePosition(
          { x: change.x ?? node.position.x, y: change.y ?? node.position.y },
          { width, height },
          node.parentId,
          nodeLookup,
          origin,
        ),
      },
    };
    changes.push(...handleExpandParent([child], nodeLookup, parentLookup, nodeOrigin));
    // an expanded parent clamps the child at its origin
    nextPosition.x = change.x !== undefined ? Math.max(origin[0] * width, change.x) : undefined;
    nextPosition.y = change.y !== undefined ? Math.max(origin[1] * height, change.y) : undefined;
  }

  if (nextPosition.x !== undefined && nextPosition.y !== undefined) {
    changes.push(positionChange(id, nextPosition as XYPosition));
  }

  if (change.width !== undefined && change.height !== undefined) {
    const setAttributes = !resizeDirection ? true : resizeDirection === 'horizontal' ? 'width' : 'height';
    const dimensionChange: DimensionChange = {
      id,
      type: 'dimensions',
      resizing: true,
      setAttributes,
      dimensions: { width: change.width, height: change.height },
    };
    changes.push(dimensionChange);
  }

  for (const childChange of childChanges) {
    changes.push({ ...childChange, type: 'position' });
  }
  return changes as NodeChange<Node>[];
}

const defaultPositions: Record<ResizeVariant, ControlPosition> = { line: 'right', handle: 'bottom-right' };

/**
 * One draggable control that resizes its node. Use it for custom resize UI:
 *
 * ```html
 * <ng-flow-node-resize-control position="bottom-right" [minWidth]="80">⤡</ng-flow-node-resize-control>
 * ```
 */
@Component({
  selector: 'ng-flow-node-resize-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    '[class]': 'classes()',
    '[style.scale]': 'scale()',
    '[style.background-color]': 'variant() === "handle" ? (color() ?? null) : null',
    '[style.border-color]': 'variant() === "line" ? (color() ?? null) : null',
  },
})
export class NodeResizeControlComponent {
  /** The node to resize. Defaults to the node this control is rendered in. */
  readonly nodeId = input<string>();
  readonly position = input<ControlPosition>();
  readonly variant = input<ResizeVariant>('handle');
  readonly color = input<string>();
  readonly className = input<string>();
  readonly minWidth = input(10, { transform: numberAttribute });
  readonly minHeight = input(10, { transform: numberAttribute });
  readonly maxWidth = input(Number.MAX_VALUE, { transform: numberAttribute });
  readonly maxHeight = input(Number.MAX_VALUE, { transform: numberAttribute });
  readonly keepAspectRatio = input(false, { transform: booleanAttribute });
  readonly resizeDirection = input<ResizeControlDirection>();
  /** Keep handles the same size on screen when zoomed out. */
  readonly autoScale = input(true, { transform: booleanAttribute });
  /** Return `false` to veto a resize step. */
  readonly shouldResize = input<ShouldResize>();

  readonly resizeStart = output<ResizeEvent>();
  readonly resize = output<ResizeEventWithDirection>();
  readonly resizeEnd = output<ResizeEvent>();

  private readonly store = inject(FlowStore);
  private readonly context = inject(NodeContext, { optional: true });
  private readonly host = inject<ElementRef<HTMLDivElement>>(ElementRef).nativeElement;
  private resizer: XYResizerInstance | null = null;

  protected readonly id = computed(() => this.nodeId() ?? this.context?.id());
  protected readonly controlPosition = computed(() => this.position() ?? defaultPositions[this.variant()]);

  protected readonly classes = computed(() =>
    ['xy-flow__resize-control', 'nodrag', ...this.controlPosition().split('-'), this.variant(), this.className() ?? '']
      .filter(Boolean)
      .join(' '),
  );

  protected readonly scale = computed(() =>
    this.variant() === 'handle' && this.autoScale() ? `${Math.max(1 / this.store.transform()[2], 1)}` : null,
  );

  constructor() {
    const store = this.store;

    effect(() => {
      const id = this.id();
      const position = this.controlPosition();
      const boundaries = {
        minWidth: this.minWidth(),
        minHeight: this.minHeight(),
        maxWidth: this.maxWidth(),
        maxHeight: this.maxHeight(),
      };
      const keepAspectRatio = this.keepAspectRatio();
      const resizeDirection = this.resizeDirection();
      const shouldResize = this.shouldResize();
      if (!id || !store.panZoomReady()) return;

      untracked(() => {
        if (!this.resizer) {
          this.resizer = XYResizer({
            domNode: this.host,
            nodeId: id,
            getStoreItems: () => ({
              nodeLookup: store.getNodeLookup() as never,
              transform: store.transform(),
              snapGrid: store.props.snapGrid(),
              snapToGrid: store.props.snapToGrid(),
              nodeOrigin: store.props.nodeOrigin(),
              paneDomNode: store.domNode,
            }),
            onChange: (change, childChanges) => {
              store.getNodeLookup();
              store.triggerNodeChanges(
                getResizeChanges(
                  id,
                  change,
                  childChanges,
                  { nodeLookup: store.nodeLookup as never, parentLookup: store.parentLookup as never, nodeOrigin: store.props.nodeOrigin() },
                  this.resizeDirection(),
                ),
              );
            },
            onEnd: ({ width, height }) => {
              store.triggerNodeChanges([{ id, type: 'dimensions', resizing: false, dimensions: { width, height } }]);
            },
          });
        }
        this.resizer.update({
          controlPosition: position,
          boundaries,
          keepAspectRatio,
          resizeDirection,
          onResizeStart: (event, params) => this.resizeStart.emit({ event, params }),
          onResize: (event, params) => this.resize.emit({ event, params }),
          onResizeEnd: (event, params) => this.resizeEnd.emit({ event, params }),
          shouldResize,
        });
      });
    });

    inject(DestroyRef).onDestroy(() => {
      this.resizer?.destroy();
      this.resizer = null;
    });
  }
}

/**
 * Adds resize handles and lines around a node. Put it in a custom node component:
 *
 * ```html
 * <ng-flow-node-resizer [minWidth]="100" [minHeight]="30" [isVisible]="selected()" />
 * ```
 */
@Component({
  selector: 'ng-flow-node-resizer',
  imports: [NodeResizeControlComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isVisible()) {
      @for (position of linePositions; track position) {
        <ng-flow-node-resize-control
          variant="line"
          [position]="position"
          [nodeId]="nodeId()"
          [className]="lineClassName()"
          [style]="lineStyle() ?? null"
          [color]="color()"
          [minWidth]="minWidth()"
          [minHeight]="minHeight()"
          [maxWidth]="maxWidth()"
          [maxHeight]="maxHeight()"
          [keepAspectRatio]="keepAspectRatio()"
          [autoScale]="autoScale()"
          [shouldResize]="shouldResize()"
          (resizeStart)="resizeStart.emit($event)"
          (resize)="resize.emit($event)"
          (resizeEnd)="resizeEnd.emit($event)"
        />
      }
      @for (position of handlePositions; track position) {
        <ng-flow-node-resize-control
          variant="handle"
          [position]="position"
          [nodeId]="nodeId()"
          [className]="handleClassName()"
          [style]="handleStyle() ?? null"
          [color]="color()"
          [minWidth]="minWidth()"
          [minHeight]="minHeight()"
          [maxWidth]="maxWidth()"
          [maxHeight]="maxHeight()"
          [keepAspectRatio]="keepAspectRatio()"
          [autoScale]="autoScale()"
          [shouldResize]="shouldResize()"
          (resizeStart)="resizeStart.emit($event)"
          (resize)="resize.emit($event)"
          (resizeEnd)="resizeEnd.emit($event)"
        />
      }
    }
  `,
  host: { style: 'display: contents' },
})
export class NodeResizerComponent {
  readonly nodeId = input<string>();
  readonly isVisible = input(true, { transform: booleanAttribute });
  readonly handleClassName = input<string>();
  readonly handleStyle = input<Record<string, string | number>>();
  readonly lineClassName = input<string>();
  readonly lineStyle = input<Record<string, string | number>>();
  readonly color = input<string>();
  readonly minWidth = input(10, { transform: numberAttribute });
  readonly minHeight = input(10, { transform: numberAttribute });
  readonly maxWidth = input(Number.MAX_VALUE, { transform: numberAttribute });
  readonly maxHeight = input(Number.MAX_VALUE, { transform: numberAttribute });
  readonly keepAspectRatio = input(false, { transform: booleanAttribute });
  readonly autoScale = input(true, { transform: booleanAttribute });
  readonly shouldResize = input<ShouldResize>();

  readonly resizeStart = output<ResizeEvent>();
  readonly resize = output<ResizeEventWithDirection>();
  readonly resizeEnd = output<ResizeEvent>();

  protected readonly linePositions = XY_RESIZER_LINE_POSITIONS;
  protected readonly handlePositions = XY_RESIZER_HANDLE_POSITIONS;
}

export { ResizeControlVariant };
