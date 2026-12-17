import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  Renderer2,
  computed,
  effect,
  untracked,
  inject,
  input,
  reflectComponentType,
  signal,
  type Type,
} from '@angular/core';
import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  Position,
  XYHandle,
  elementSelectionKeys,
  errorMessages,
  getMarkerId,
  type Connection,
  type FinalConnectionState,
  type HandleType,
  type OnConnectStart,
} from '@xyflow/system';

import { EdgeContext } from './edge-context';
import { applyHostState, type HostState } from './host-state';
import { isAllowedDomAttribute } from './utils';
import { FlowStore, type RenderedEdge } from './flow-store';
import type { Edge, EdgeTemplateContext, EdgeTemplateProps } from './types';
import {
  BezierEdgeComponent,
  SmoothStepEdgeComponent,
  StepEdgeComponent,
  StraightEdgeComponent,
} from './edges/builtin-edges';
import { SimpleBezierEdgeComponent } from './edges/simple-bezier';

export const builtinEdgeTypes: Record<string, Type<unknown>> = {
  default: BezierEdgeComponent,
  bezier: BezierEdgeComponent,
  simplebezier: SimpleBezierEdgeComponent,
  straight: StraightEdgeComponent,
  step: StepEdgeComponent,
  smoothstep: SmoothStepEdgeComponent,
};

const EDGE_INPUTS = [
  'id',
  'type',
  'source',
  'target',
  'sourceHandleId',
  'targetHandleId',
  'sourceX',
  'sourceY',
  'targetX',
  'targetY',
  'sourcePosition',
  'targetPosition',
  'selected',
  'animated',
  'label',
  'labelStyle',
  'labelShowBg',
  'labelBgStyle',
  'labelBgPadding',
  'labelBgBorderRadius',
  'pathOptions',
  'markerStart',
  'markerEnd',
  'style',
  'interactionWidth',
  'data',
  'selectable',
  'deletable',
] as const;

@Component({
  selector: 'ng-flow-edge-wrapper',
  imports: [NgComponentOutlet, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!reconnecting()) {
      @if (template(); as tpl) {
        <ng-container *ngTemplateOutlet="tpl; context: templateContext(); injector: edgeInjector" />
      } @else {
        <ng-container *ngComponentOutlet="component(); inputs: componentInputs(); injector: edgeInjector" />
      }
    }
    @if (reconnectable(); as which) {
      <svg>
        @if (which === true || which === 'source') {
          <circle
            class="xy-flow__edgeupdater xy-flow__edgeupdater-source"
            [attr.cx]="anchor('source').x"
            [attr.cy]="anchor('source').y"
            [attr.r]="radius()"
            stroke="transparent"
            fill="transparent"
            (mousedown)="onAnchorDown($event, 'source')"
            (touchstart)="onAnchorDown($event, 'source')"
            (mouseenter)="updateHover.set(true)"
            (mouseout)="updateHover.set(false)"
          />
        }
        @if (which === true || which === 'target') {
          <circle
            class="xy-flow__edgeupdater xy-flow__edgeupdater-target"
            [attr.cx]="anchor('target').x"
            [attr.cy]="anchor('target').y"
            [attr.r]="radius()"
            stroke="transparent"
            fill="transparent"
            (mousedown)="onAnchorDown($event, 'target')"
            (touchstart)="onAnchorDown($event, 'target')"
            (mouseenter)="updateHover.set(true)"
            (mouseout)="updateHover.set(false)"
          />
        }
      </svg>
    }
  `,
  host: {
    // class, attributes and styles are applied by `hostState`, see host-state.ts
    '(keydown)': 'onKeyDown($event)',
    '(click)': 'onClick($event)',
    '(dblclick)': 'emitMouse(store.props.edgeDoubleClick, $event)',
    '(contextmenu)': 'emitMouse(store.props.edgeContextMenu, $event)',
    '(mouseenter)': 'emitMouse(store.props.edgeMouseEnter, $event)',
    '(mousemove)': 'emitMouse(store.props.edgeMouseMove, $event)',
    '(mouseleave)': 'emitMouse(store.props.edgeMouseLeave, $event)',
  },
})
export class EdgeWrapperComponent {
  readonly rendered = input.required<RenderedEdge>();

  protected readonly store = inject(FlowStore);

  /** True while the pointer is over a reconnect anchor. */
  protected readonly updateHover = signal(false);
  /** True while one end of this edge is being dragged. */
  protected readonly reconnecting = signal(false);

  readonly edge = computed<Edge>(() => this.rendered().edge);
  readonly type = computed(() => this.edge().type ?? 'default');

  /** A `<ng-template ngFlowEdgeType>` for this type, unless the `edgeTypes` input has a component for it. */
  readonly template = computed(() => {
    const type = this.type();
    if (this.store.props.edgeTypes()[type]) return undefined;
    return this.store.props.edgeTemplates().get(type);
  });

  readonly component = computed<Type<unknown>>(() => {
    const type = this.type();
    const component = this.store.props.edgeTypes()[type] ?? builtinEdgeTypes[type];
    if (!component) {
      if (this.template()) return BezierEdgeComponent;
      const message = errorMessages['error011'](type);
      console.warn(`[@heshorg/angular-flow] ${message} Using fallback type "default".`);
      queueMicrotask(() => this.store.onError('011', message));
      return BezierEdgeComponent;
    }
    return component;
  });

  private readonly componentInputNames = computed(() => {
    const mirror = reflectComponentType(this.component());
    return new Set(mirror?.inputs.map((i) => i.templateName) ?? []);
  });

  readonly selectable = computed(() => {
    const edge = this.edge();
    return !!(edge.selectable || (this.store.props.elementsSelectable() && typeof edge.selectable === 'undefined'));
  });

  readonly focusable = computed(() => {
    const edge = this.edge();
    return !!(edge.focusable || (this.store.props.edgesFocusable() && typeof edge.focusable === 'undefined'));
  });

  /** Which ends of the edge can be dragged, or false. */
  readonly reconnectable = computed<boolean | 'source' | 'target'>(() => {
    const edge = this.edge();
    return edge.reconnectable ?? this.store.props.edgesReconnectable();
  });

  protected readonly radius = computed(() => this.store.props.reconnectRadius());

  /** Center of the reconnect anchor of one end, moved out of the node by the radius. */
  protected anchor(end: 'source' | 'target'): { x: number; y: number } {
    const r = this.rendered();
    const radius = this.radius();
    const x = end === 'source' ? r.sourceX : r.targetX;
    const y = end === 'source' ? r.sourceY : r.targetY;
    const position = end === 'source' ? r.sourcePosition : r.targetPosition;
    return {
      x: position === Position.Left ? x - radius : position === Position.Right ? x + radius : x,
      y: position === Position.Top ? y - radius : position === Position.Bottom ? y + radius : y,
    };
  }

  readonly classes = computed(() => {
    const edge = this.edge();
    return [
      'xy-flow__edge',
      `xy-flow__edge-${this.type()}`,
      'nopan',
      edge.class ?? '',
      edge.selected ? 'selected' : '',
      edge.animated ? 'animated' : '',
      this.selectable() ? 'selectable' : '',
      this.updateHover() ? 'updating' : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  /** Everything on the host element. Applied by an effect, so wrappers of unchanged edges do no work. */
  private readonly hostState = computed<HostState>(() => {
    const edge = this.edge();
    const focusable = this.focusable();
    return {
      className: this.classes(),
      attrs: {
        'data-id': edge.id,
        'data-testid': 'rf__edge-' + edge.id,
        tabindex: focusable ? '0' : null,
        role: edge.ariaRole ?? (focusable ? 'group' : 'img'),
        'aria-roledescription': 'edge',
        'aria-describedby': focusable ? this.store.a11yIds.edgeDesc : null,
        'aria-label': edge.ariaLabel ?? 'Edge from ' + edge.source + ' to ' + edge.target,
      },
      styles: { 'z-index': String(this.rendered().zIndex) },
    };
  });

  readonly templateContext = computed<EdgeTemplateContext>(() => ({ $implicit: this.edgeProps() }));

  /** All props of the edge, passed as inputs to components and as the context of templates. */
  readonly edgeProps = computed<EdgeTemplateProps>(() => {
    const r = this.rendered();
    const edge = r.edge;
    const defaults = this.store.props.defaultEdgeOptions();
    const markerStart = edge.markerStart ?? defaults?.markerStart;
    const markerEnd = edge.markerEnd ?? defaults?.markerEnd;
    return {
      id: edge.id,
      type: this.type(),
      source: edge.source,
      target: edge.target,
      sourceHandleId: edge.sourceHandle ?? null,
      targetHandleId: edge.targetHandle ?? null,
      sourceX: r.sourceX,
      sourceY: r.sourceY,
      targetX: r.targetX,
      targetY: r.targetY,
      sourcePosition: r.sourcePosition,
      targetPosition: r.targetPosition,
      selected: !!edge.selected,
      animated: !!edge.animated,
      label: edge.label,
      labelStyle: edge.labelStyle,
      labelShowBg: edge.labelShowBg,
      labelBgStyle: edge.labelBgStyle,
      labelBgPadding: edge.labelBgPadding,
      labelBgBorderRadius: edge.labelBgBorderRadius,
      pathOptions: edge.pathOptions,
      markerStart: markerStart ? `url('#${getMarkerId(markerStart, this.store.flowId)}')` : undefined,
      markerEnd: markerEnd ? `url('#${getMarkerId(markerEnd, this.store.flowId)}')` : undefined,
      style: edge.style,
      interactionWidth: edge.interactionWidth ?? 20,
      data: edge.data,
      selectable: this.selectable(),
      deletable: edge.deletable ?? true,
    };
  });

  readonly componentInputs = computed(() => {
    const all = this.edgeProps() as unknown as Record<(typeof EDGE_INPUTS)[number], unknown>;
    const names = this.componentInputNames();
    const inputs: Record<string, unknown> = {};
    for (const key of EDGE_INPUTS) {
      if (names.has(key)) inputs[key] = all[key];
    }
    return inputs;
  });

  readonly edgeInjector = Injector.create({
    providers: [{ provide: EdgeContext, useFactory: () => new EdgeContext(computed(() => this.edge().id), this.edge) }],
    parent: inject(Injector),
  });

  private readonly element = inject<ElementRef<SVGElement | HTMLElement>>(ElementRef).nativeElement;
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

    // `domAttributes` of the edge: set new ones, remove those that went away.
    effect(() => {
      const attributes = this.edge().domAttributes ?? {};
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
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (!this.focusable() || this.store.props.disableKeyboardA11y()) return;
    if (!elementSelectionKeys.includes(event.key) || !this.selectable()) return;
    if (event.target !== this.element) return;
    event.preventDefault();
    if (event.key === 'Escape') {
      (this.element as HTMLElement).blur();
      this.store.unselectEdge(this.edge().id);
    } else {
      this.store.nodesSelectionActive.set(false);
      this.store.handleEdgeSelection(this.edge().id);
    }
  }

  onClick(event: MouseEvent): void {
    if (this.selectable()) {
      this.store.nodesSelectionActive.set(false);
      this.store.handleEdgeSelection(this.edge().id);
    }
    this.store.props.edgeClick.emit({ event, edge: this.edge() });
  }

  protected emitMouse(output: { emit(value: { event: MouseEvent; edge: Edge }): void }, event: MouseEvent): void {
    output.emit({ event, edge: this.edge() });
  }

  /** Drags one end of the edge: starts a connection from the handle on the opposite end. */
  protected onAnchorDown(event: MouseEvent | TouchEvent, end: 'source' | 'target'): void {
    if ('button' in event && event.button !== 0) return;
    const store = this.store;
    const props = store.props;
    const edge = this.edge();
    const opposite: { nodeId: string; id: string | null; type: HandleType } =
      end === 'source'
        ? { nodeId: edge.target, id: edge.targetHandle ?? null, type: 'target' }
        : { nodeId: edge.source, id: edge.sourceHandle ?? null, type: 'source' };

    const onConnectStart: OnConnectStart = (evt, params) => {
      this.reconnecting.set(true);
      props.reconnectStart.emit({ event: event as MouseEvent, edge, handleType: opposite.type });
      props.connectStart.emit({ event: evt, params });
    };
    const onReconnectEnd = (evt: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      this.reconnecting.set(false);
      this.updateHover.set(false);
      props.reconnectEnd.emit({ event: evt, edge, handleType: opposite.type, connectionState: connectionState as never });
    };

    XYHandle.onPointerDown(event, {
      ...store.handlePointerDownParams(),
      handleId: opposite.id,
      nodeId: opposite.nodeId,
      isTarget: opposite.type === 'target',
      edgeUpdaterType: opposite.type,
      handleDomNode: event.currentTarget as Element,
      isValidConnection: store.combineValidation() as never,
      onConnect: (connection: Connection) => store.onReconnect(edge, connection),
      onConnectStart,
      onConnectEnd: (evt, connectionState) =>
        props.connectEnd.emit({ event: evt, connectionState: connectionState as never }),
      onReconnectEnd,
    });
  }
}
