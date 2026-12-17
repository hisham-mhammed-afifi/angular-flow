import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  Renderer2,
  computed,
  effect,
  inject,
  input,
  reflectComponentType,
  untracked,
  type Type,
} from '@angular/core';
import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  Position,
  XYDrag,
  elementSelectionKeys,
  errorMessages,
  getNodesInside,
  isInputDOMNode,
  type XYDragInstance,
} from '@xyflow/system';

import { FlowStore } from './flow-store';
import { NodeContext } from './node-context';
import { applyHostState, styleEntries, type HostState } from './host-state';
import { arrowKeyDiffs, isAllowedDomAttribute } from './utils';
import type { InternalNode, Node, NodeTemplateContext, NodeTemplateProps } from './types';
import { DefaultNodeComponent, GroupNodeComponent, InputNodeComponent, OutputNodeComponent } from './nodes/default-nodes';

export const builtinNodeTypes: Record<string, Type<unknown>> = {
  default: DefaultNodeComponent,
  input: InputNodeComponent,
  output: OutputNodeComponent,
  group: GroupNodeComponent,
};

/** The props passed as inputs to node components, when they declare them. */
const NODE_INPUTS = [
  'id',
  'data',
  'type',
  'selected',
  'dragging',
  'draggable',
  'selectable',
  'deletable',
  'isConnectable',
  'positionAbsoluteX',
  'positionAbsoluteY',
  'width',
  'height',
  'sourcePosition',
  'targetPosition',
  'zIndex',
  'parentId',
  'dragHandle',
] as const;

/** How far (px) a click may differ from its pointerdown and still count as a click: `pointerdown` is fractional, `click` is rounded. */
const CLICK_SLOP = 2;

@Component({
  selector: 'ng-flow-node-wrapper',
  imports: [NgComponentOutlet, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (template(); as tpl) {
      <ng-container *ngTemplateOutlet="tpl; context: templateContext(); injector: nodeInjector" />
    } @else {
      <ng-container *ngComponentOutlet="component(); inputs: componentInputs(); injector: nodeInjector" />
    }
  `,
  host: {
    // class, attributes and styles are applied by `hostState`, see host-state.ts
    '(keydown)': 'onKeyDown($event)',
    '(focus)': 'onFocus()',
    '(focusin)': 'store.focusedNodeId.set(node().id)',
    '(focusout)': 'onFocusOut()',
    '(pointerdown)': 'onPointerDown($event)',
    '(click)': 'onClick($event)',
    '(dblclick)': 'onDoubleClick($event)',
    '(mouseenter)': 'emitMouse(store.props.nodeMouseEnter, $event)',
    '(mousemove)': 'emitMouse(store.props.nodeMouseMove, $event)',
    '(mouseleave)': 'emitMouse(store.props.nodeMouseLeave, $event)',
    '(contextmenu)': 'emitMouse(store.props.nodeContextMenu, $event)',
  },
})
export class NodeWrapperComponent {
  readonly node = input.required<InternalNode>();

  protected readonly store = inject(FlowStore);
  private readonly element = inject<ElementRef<HTMLDivElement>>(ElementRef).nativeElement;

  readonly type = computed(() => this.node().type ?? 'default');

  /** A `<ng-template ngFlowNodeType>` for this type, unless the `nodeTypes` input has a component for it. */
  readonly template = computed(() => {
    const type = this.type();
    if (this.store.props.nodeTypes()[type]) return undefined;
    return this.store.props.nodeTemplates().get(type);
  });

  readonly component = computed<Type<unknown>>(() => {
    const type = this.type();
    const component = this.store.props.nodeTypes()[type] ?? builtinNodeTypes[type];
    if (!component) {
      if (this.template()) return DefaultNodeComponent;
      const message = errorMessages['error003'](type);
      console.warn(`[@heshorg/angular-flow] ${message} Using fallback type "default".`);
      queueMicrotask(() => this.store.onError('003', message));
      return DefaultNodeComponent;
    }
    return component;
  });

  private readonly componentInputNames = computed(() => {
    const mirror = reflectComponentType(this.component());
    return new Set(mirror?.inputs.map((i) => i.templateName) ?? []);
  });

  readonly draggable = computed(
    () => !!(this.node().draggable || (this.store.props.nodesDraggable() && typeof this.node().draggable === 'undefined')),
  );

  readonly selectable = computed(
    () =>
      !!(this.node().selectable || (this.store.props.elementsSelectable() && typeof this.node().selectable === 'undefined')),
  );

  readonly focusable = computed(
    () => !!(this.node().focusable || (this.store.props.nodesFocusable() && typeof this.node().focusable === 'undefined')),
  );

  readonly connectable = computed(
    () =>
      !!(this.node().connectable || (this.store.props.nodesConnectable() && typeof this.node().connectable === 'undefined')),
  );

  readonly measured = computed(() => !!this.node().measured.width && !!this.node().measured.height);

  readonly transform = computed(() => {
    const { x, y } = this.node().internals.positionAbsolute;
    return `translate(${x}px, ${y}px)`;
  });

  readonly sizeStyle = computed(() => {
    const node = this.node();
    const width = node.width ?? node.initialWidth;
    const height = node.height ?? node.initialHeight;
    return {
      width: width !== undefined ? `${width}px` : null,
      height: height !== undefined ? `${height}px` : null,
    };
  });

  readonly classes = computed(() => {
    const node = this.node();
    const interactive = this.store.interactive();
    return [
      'xy-flow__node',
      `xy-flow__node-${this.type()}`,
      node.class ?? '',
      node.selected ? 'selected' : '',
      node.dragging ? 'dragging' : '',
      this.selectable() ? 'selectable' : '',
      this.draggable() && interactive ? 'draggable' : '',
      this.connectable() ? 'connectable' : '',
      node.internals.isParent ? 'parent' : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  /** Everything on the host element. Applied by an effect, so wrappers of unchanged nodes do no work. */
  private readonly hostState = computed<HostState>(() => {
    const node = this.node();
    const size = this.sizeStyle();
    const focusable = this.focusable();
    const styles: Record<string, string | null> = {
      transform: this.transform(),
      'z-index': String(node.internals.z),
      visibility: this.measured() ? 'visible' : 'hidden',
      width: size.width,
      height: size.height,
      ...styleEntries(node.style),
    };
    return {
      className: this.classes(),
      attrs: {
        'data-id': node.id,
        'data-testid': 'rf__node-' + node.id,
        tabindex: focusable ? '0' : null,
        role: node.ariaRole ?? (focusable ? 'group' : null),
        'aria-roledescription': 'node',
        'aria-describedby': this.store.props.disableKeyboardA11y() ? null : this.store.a11yIds.nodeDesc,
        'aria-label': node.ariaLabel ?? null,
      },
      styles,
    };
  });

  /** All props of the node, passed as inputs to components and as the context of templates. */
  readonly nodeProps = computed<NodeTemplateProps>(() => {
    const node = this.node();
    return {
      id: node.id,
      data: node.data,
      type: this.type(),
      selected: !!node.selected,
      dragging: !!node.dragging,
      draggable: this.draggable(),
      selectable: this.selectable(),
      deletable: node.deletable ?? true,
      isConnectable: this.connectable(),
      positionAbsoluteX: node.internals.positionAbsolute.x,
      positionAbsoluteY: node.internals.positionAbsolute.y,
      width: node.width,
      height: node.height,
      sourcePosition: node.sourcePosition ?? Position.Bottom,
      targetPosition: node.targetPosition ?? Position.Top,
      zIndex: node.internals.z,
      parentId: node.parentId,
      dragHandle: node.dragHandle,
    };
  });

  readonly templateContext = computed<NodeTemplateContext>(() => ({ $implicit: this.nodeProps() }));

  readonly componentInputs = computed(() => {
    const all = this.nodeProps() as unknown as Record<(typeof NODE_INPUTS)[number], unknown>;
    const names = this.componentInputNames();
    const inputs: Record<string, unknown> = {};
    for (const key of NODE_INPUTS) {
      if (names.has(key)) inputs[key] = all[key];
    }
    return inputs;
  });

  readonly nodeInjector = Injector.create({
    providers: [
      {
        provide: NodeContext,
        useFactory: () =>
          new NodeContext(
            computed(() => this.node().id),
            this.node,
            this.connectable,
            this.store,
          ),
      },
    ],
    parent: inject(Injector),
  });

  private drag: XYDragInstance | null = null;
  private readonly renderer = inject(Renderer2);
  private appliedDomAttributes = new Set<string>();

  constructor() {
    let appliedHostState: HostState | null = null;
    effect(() => {
      const next = this.hostState();
      untracked(() => {
        applyHostState(this.renderer, this.element, appliedHostState, next);
        appliedHostState = next;
      });
    });

    // `domAttributes` of the node: set new ones, remove those that went away.
    effect(() => {
      const attributes = this.node().domAttributes ?? {};
      untracked(() => {
        const next = new Set<string>();
        for (const [name, value] of Object.entries(attributes)) {
          if (!isAllowedDomAttribute(name)) continue;
          if (value === null || value === undefined || value === false) continue;
          next.add(name);
          this.renderer.setAttribute(this.element, name, value === true ? '' : String(value));
        }
        for (const name of this.appliedDomAttributes) {
          if (!next.has(name)) this.renderer.removeAttribute(this.element, name);
        }
        this.appliedDomAttributes = next;
      });
    });

    // Measure the node whenever its size changes (and once initially).
    effect((onCleanup) => {
      const id = this.node().id;
      untracked(() => this.store.observeNode(id, this.element));
      onCleanup(() => this.store.unobserveNode(id, this.element));
    });

    // Re-measure when the node's type changes (a different component may render other handles).
    // The first measurement comes with `observeNode`, so only a change of type measures again.
    let firstTypeRun = true;
    effect(() => {
      this.component();
      this.template();
      if (firstTypeRun) {
        firstTypeRun = false;
        return;
      }
      const id = untracked(() => this.node().id);
      this.store.requestNodeUpdate(id);
    });

    // Dragging, powered by XYDrag from @xyflow/system.
    effect(() => {
      const enabled = this.draggable() && this.store.interactive();
      const id = this.node().id;
      const dragHandle = this.node().dragHandle;
      const isSelectable = this.selectable();

      untracked(() => {
        if (!enabled) {
          this.drag?.destroy();
          this.drag = null;
          return;
        }
        this.drag ??= this.createDrag();
        this.drag.update({
          domNode: this.element,
          nodeId: id,
          handleSelector: dragHandle,
          isSelectable,
          noDragClassName: 'nodrag',
        });
      });
    });

    inject(DestroyRef).onDestroy(() => {
      this.drag?.destroy();
      this.drag = null;
    });
  }

  private createDrag(): XYDragInstance {
    const store = this.store;
    return XYDrag<Node>({
      getStoreItems: () => store.dragStoreItems(),
      onNodeMouseDown: (id) => store.handleNodeSelection(id),
    });
  }

  private pointerDownPos: { x: number; y: number } | null = null;

  onPointerDown(event: PointerEvent): void {
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
  }

  onClick(event: MouseEvent): void {
    const node = this.node().internals.userNode as Node;
    const draggable = this.draggable() && this.store.interactive();
    // Draggable nodes are selected by XYDrag once the pointer moved. A click without movement never
    // starts a drag, so select (or, with Ctrl/Cmd, toggle) here, like React Flow's handleNodeClick.
    const start = this.pointerDownPos;
    // `pointerdown` reports fractional coordinates (zoomed pages, high-DPI screens) but `click` reports rounded ones, so a
    // click without movement can still differ by up to ~1.4px. A real drag is told apart by XYDrag's own threshold.
    const moved = !!start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLOP;
    this.pointerDownPos = null;
    if (this.selectable() && (!draggable || !moved)) {
      const keys = this.store.props.multiSelectionKeyCode();
      const codes = keys ? (Array.isArray(keys) ? keys : [keys]) : [];
      const multi =
        this.store.multiSelectionActive() ||
        (codes.includes('Control') && event.ctrlKey) ||
        (codes.includes('Meta') && event.metaKey);
      this.store.handleNodeSelection(node.id, { toggle: true, multi });
    }
    this.store.props.nodeClick.emit({ event, node });
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (!this.focusable() || this.store.props.disableKeyboardA11y() || isInputDOMNode(event)) return;
    const store = this.store;
    const node = this.node();

    if (elementSelectionKeys.includes(event.key)) {
      // keys pressed on something inside the node (a button, a link) are not ours
      if (event.target !== this.element || !this.selectable()) return;
      event.preventDefault();
      const unselect = event.key === 'Escape';
      store.handleNodeSelection(node.id, { unselect });
      if (unselect) requestAnimationFrame(() => this.element.blur());
    } else if (
      Object.prototype.hasOwnProperty.call(arrowKeyDiffs, event.key) &&
      node.selected &&
      this.draggable() &&
      store.interactive()
    ) {
      // keep the page from scrolling while a node moves
      event.preventDefault();
      store.moveSelectedNodes(arrowKeyDiffs[event.key], event.shiftKey ? 4 : 1);
      const moved = store.getInternalNode(node.id) ?? node;
      store.announceMove(event.key.replace('Arrow', '').toLowerCase(), moved.internals.positionAbsolute);
    }
  }

  protected onFocusOut(): void {
    if (this.store.focusedNodeId() === this.node().id) this.store.focusedNodeId.set(null);
  }

  /** Keyboard focus on a node outside of the view pans to it. */
  protected onFocus(): void {
    const store = this.store;
    if (store.props.disableKeyboardA11y() || !store.props.autoPanOnNodeFocus()) return;
    if (!this.element.matches(':focus-visible')) return;
    const node = this.node();
    const transform = store.transform();
    const visible = getNodesInside(
      new Map([[node.id, node]]),
      { x: 0, y: 0, width: store.width(), height: store.height() },
      transform,
      true,
    );
    if (visible.length > 0) return;
    const { x, y } = node.internals.positionAbsolute;
    void store.setCenter(x + (node.measured.width ?? 0) / 2, y + (node.measured.height ?? 0) / 2, { zoom: transform[2] });
  }

  protected emitMouse(output: { emit(value: { event: MouseEvent; node: Node }): void }, event: MouseEvent): void {
    output.emit({ event, node: this.node().internals.userNode as Node });
  }

  onDoubleClick(event: MouseEvent): void {
    this.store.props.nodeDoubleClick.emit({ event, node: this.node().internals.userNode as Node });
  }
}
