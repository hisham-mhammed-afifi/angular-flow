import { ChangeDetectionStrategy, Component, computed, inject, input, reflectComponentType, type Type } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { getMarkerId } from '@xyflow/system';

import { FlowStore, type RenderedEdge } from './flow-store';
import type { Edge } from './types';
import {
  BezierEdgeComponent,
  SmoothStepEdgeComponent,
  StepEdgeComponent,
  StraightEdgeComponent,
} from './edges/builtin-edges';

export const builtinEdgeTypes: Record<string, Type<unknown>> = {
  default: BezierEdgeComponent,
  bezier: BezierEdgeComponent,
  simplebezier: BezierEdgeComponent,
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
  imports: [NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-container *ngComponentOutlet="component(); inputs: componentInputs()" />`,
  host: {
    '[class]': 'classes()',
    '[attr.data-id]': 'edge().id',
    '[attr.data-testid]': '"rf__edge-" + edge().id',
    '[style.z-index]': 'rendered().zIndex',
    '[attr.tabindex]': 'selectable() ? 0 : null',
    '[attr.role]': 'selectable() ? "button" : "img"',
    '[attr.aria-label]': 'edge().ariaLabel ?? "Edge from " + edge().source + " to " + edge().target',
    '(click)': 'onClick($event)',
  },
})
export class EdgeWrapperComponent {
  readonly rendered = input.required<RenderedEdge>();

  private readonly store = inject(FlowStore);

  readonly edge = computed<Edge>(() => this.rendered().edge);
  readonly type = computed(() => this.edge().type ?? 'default');

  readonly component = computed<Type<unknown>>(() => {
    const type = this.type();
    const component = this.store.props.edgeTypes()[type] ?? builtinEdgeTypes[type];
    if (!component) {
      console.warn(`[@hesh/angular-flow] Edge type "${type}" not found. Using fallback type "default".`);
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

  readonly classes = computed(() => {
    const edge = this.edge();
    return [
      'xy-flow__edge',
      `xy-flow__edge-${this.type()}`,
      edge.class ?? '',
      edge.selected ? 'selected' : '',
      edge.animated ? 'animated' : '',
      this.selectable() ? 'selectable' : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  readonly componentInputs = computed(() => {
    const r = this.rendered();
    const edge = r.edge;
    const defaults = this.store.props.defaultEdgeOptions();
    const markerStart = edge.markerStart ?? defaults?.markerStart;
    const markerEnd = edge.markerEnd ?? defaults?.markerEnd;
    const all: Record<(typeof EDGE_INPUTS)[number], unknown> = {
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
      markerStart: markerStart ? `url('#${getMarkerId(markerStart, this.store.flowId)}')` : undefined,
      markerEnd: markerEnd ? `url('#${getMarkerId(markerEnd, this.store.flowId)}')` : undefined,
      style: edge.style,
      interactionWidth: edge.interactionWidth ?? 20,
      data: edge.data,
      selectable: this.selectable(),
      deletable: edge.deletable ?? true,
    };
    const names = this.componentInputNames();
    const inputs: Record<string, unknown> = {};
    for (const key of EDGE_INPUTS) {
      if (names.has(key)) inputs[key] = all[key];
    }
    return inputs;
  });

  onClick(event: MouseEvent): void {
    if (this.selectable()) this.store.handleEdgeSelection(this.edge().id);
    this.store.props.edgeClick.emit({ event, edge: this.edge() });
  }
}
