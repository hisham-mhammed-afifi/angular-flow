import { Directive, TemplateRef, inject, input } from '@angular/core';

import type { EdgeTemplateContext, NodeTemplateContext } from './types';

/**
 * Declares a node type as a template, inside `<ng-flow>`:
 *
 * ```html
 * <ng-flow [(nodes)]="nodes">
 *   <ng-template ngFlowNodeType="message" let-node>
 *     <ng-flow-handle type="target" position="left" />
 *     {{ node.data.text }}
 *   </ng-template>
 * </ng-flow>
 * ```
 *
 * `nodeTypes` entries win over templates with the same name.
 */
@Directive({ selector: 'ng-template[ngFlowNodeType]' })
export class NodeTypeTemplateDirective {
  /** The node `type` this template renders. */
  readonly type = input.required<string>({ alias: 'ngFlowNodeType' });
  readonly template = inject<TemplateRef<NodeTemplateContext>>(TemplateRef);

  static ngTemplateContextGuard(_dir: NodeTypeTemplateDirective, _ctx: unknown): _ctx is NodeTemplateContext {
    return true;
  }
}

/**
 * Declares an edge type as a template. Render the edge with `<ng-flow-base-edge>` or your own `<svg>`:
 *
 * ```html
 * <ng-template ngFlowEdgeType="thick" let-edge>
 *   <ng-flow-base-edge [id]="edge.id" [path]="path(edge)" />
 * </ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[ngFlowEdgeType]' })
export class EdgeTypeTemplateDirective {
  /** The edge `type` this template renders. */
  readonly type = input.required<string>({ alias: 'ngFlowEdgeType' });
  readonly template = inject<TemplateRef<EdgeTemplateContext>>(TemplateRef);

  static ngTemplateContextGuard(_dir: EdgeTypeTemplateDirective, _ctx: unknown): _ctx is EdgeTemplateContext {
    return true;
  }
}
