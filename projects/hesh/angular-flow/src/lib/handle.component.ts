import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { Position, XYHandle, type HandleType, type IsValidConnection } from '@xyflow/system';

import { FlowStore, LIB } from './flow-store';
import { NodeContext } from './node-context';
import type { Edge } from './types';

/**
 * A connection point on a node. Place it inside a custom node component:
 *
 * ```html
 * <ng-flow-handle type="target" position="left" />
 * <ng-flow-handle type="source" position="right" id="yes" />
 * ```
 */
@Component({
  selector: 'ng-flow-handle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    '[class]': 'classes()',
    '[attr.data-handleid]': 'id() ?? null',
    '[attr.data-nodeid]': 'nodeId()',
    '[attr.data-handlepos]': 'position()',
    '[attr.data-id]': 'dataId()',
    '(mousedown)': 'onPointerDown($event)',
    '(touchstart)': 'onPointerDown($event)',
  },
})
export class HandleComponent {
  /** Whether this handle starts (`source`) or ends (`target`) connections. */
  readonly type = input<HandleType>('source');
  /** Which side of the node the handle sits on. */
  readonly position = input<Position | `${Position}`>(Position.Top, { alias: 'position' });
  /** Needed when a node has more than one handle of the same type. */
  readonly id = input<string | null | undefined>(undefined);
  /** Overrides the node's `connectable` setting for this handle. */
  readonly isConnectable = input<boolean | undefined, unknown>(undefined, {
    transform: (v: unknown) => (v === undefined ? undefined : booleanAttribute(v)),
  });
  /** Whether a connection can start from this handle. */
  readonly isConnectableStart = input(true, { transform: booleanAttribute });
  /** Whether a connection can end on this handle. */
  readonly isConnectableEnd = input(true, { transform: booleanAttribute });
  /** Per-handle validation, called in addition to the flow's `isValidConnection`. */
  readonly isValidConnection = input<IsValidConnection<Edge> | undefined>(undefined);

  private readonly store = inject(FlowStore);
  private readonly node = inject(NodeContext);
  private readonly element = inject<ElementRef<HTMLDivElement>>(ElementRef).nativeElement;

  readonly nodeId = this.node.id;

  readonly connectable = computed(() => this.isConnectable() ?? this.node.isConnectable());

  readonly dataId = computed(() => `${this.store.flowId}-${this.nodeId()}-${this.id() ?? null}-${this.type()}`);

  readonly classes = computed(() => {
    const connection = this.store.connection();
    const connectable = this.connectable() && this.store.interactive();
    const type = this.type();
    const id = this.id() ?? null;
    const nodeId = this.nodeId();

    let connectingFrom = false;
    let connectingTo = false;
    let valid = false;
    if (connection.inProgress) {
      connectingFrom =
        connection.fromHandle.nodeId === nodeId &&
        connection.fromHandle.id === id &&
        connection.fromHandle.type === type;
      connectingTo =
        connection.toHandle?.nodeId === nodeId && connection.toHandle?.id === id && connection.toHandle?.type === type;
      valid = connectingTo && connection.isValid === true;
    }

    return [
      `${LIB}-flow__handle`,
      `${LIB}-flow__handle-${this.position()}`,
      'nodrag',
      'nopan',
      type,
      connectable ? 'connectable' : '',
      connectable && this.isConnectableStart() ? 'connectablestart' : '',
      connectable && this.isConnectableEnd() ? 'connectableend' : '',
      // makes the handle interactive (xyflow CSS gives handles `pointer-events: none` otherwise)
      connectable && (connection.inProgress ? this.isConnectableEnd() : this.isConnectableStart())
        ? 'connectionindicator'
        : '',
      connectingFrom ? 'connectingfrom' : '',
      connectingTo ? 'connectingto' : '',
      valid ? 'valid' : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  constructor() {
    // The node has to know where its handles are: re-measure when one appears, moves or goes away.
    effect(() => {
      this.position();
      this.type();
      this.id();
      this.node.updateInternals();
    });
    inject(DestroyRef).onDestroy(() => this.node.updateInternals());
  }

  onPointerDown(event: MouseEvent | TouchEvent): void {
    const isMouse = 'button' in event;
    if (isMouse && event.button !== 0) return;
    if (!this.connectable() || !this.isConnectableStart() || !this.store.interactive()) return;

    const store = this.store;
    const props = store.props;
    const handleValidation = this.isValidConnection();
    const flowValidation = props.isValidConnection();
    const isValidConnection: IsValidConnection<Edge> | undefined =
      handleValidation || flowValidation
        ? (connection) =>
            (flowValidation?.(connection) ?? true) && (handleValidation?.(connection) ?? true)
        : undefined;

    XYHandle.onPointerDown(event, {
      handleId: this.id() ?? null,
      nodeId: this.nodeId(),
      isTarget: this.type() === 'target',
      connectionMode: props.connectionMode(),
      connectionRadius: props.connectionRadius(),
      domNode: store.domNode,
      nodeLookup: store.getNodeLookup() as never,
      lib: LIB,
      flowId: store.flowId,
      autoPanOnConnect: props.autoPanOnConnect(),
      handleDomNode: this.element,
      panBy: (delta) => store.panBy(delta),
      cancelConnection: () => store.cancelConnection(),
      updateConnection: (connection) => store.connection.set(connection as never),
      getTransform: () => store.transform(),
      getFromHandle: () => {
        const connection = store.connection();
        return connection.inProgress ? connection.fromHandle : null;
      },
      isValidConnection: isValidConnection as never,
      onConnectStart: (evt, params) => props.connectStart.emit({ event: evt, params }),
      onConnect: (connection) => store.onConnect(connection),
      onConnectEnd: (evt, connectionState) =>
        props.connectEnd.emit({ event: evt, connectionState: connectionState as never }),
    });
  }
}
