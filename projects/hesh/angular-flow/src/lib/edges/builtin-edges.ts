import { ChangeDetectionStrategy, Component, Directive, computed, input } from '@angular/core';
import { Position, getBezierPath, getSmoothStepPath, getStraightPath } from '@xyflow/system';

import { BaseEdgeComponent } from './base-edge.component';

/**
 * The inputs every edge component may declare. The edge wrapper only passes the ones a
 * component declares, so custom edges can pick what they need.
 */
@Directive()
export abstract class EdgeInputs {
  readonly id = input<string>('');
  readonly source = input<string>('');
  readonly target = input<string>('');
  readonly sourceX = input(0);
  readonly sourceY = input(0);
  readonly targetX = input(0);
  readonly targetY = input(0);
  readonly sourcePosition = input<Position>(Position.Bottom);
  readonly targetPosition = input<Position>(Position.Top);
  readonly selected = input(false);
  readonly animated = input(false);
  readonly label = input<string>();
  readonly markerStart = input<string>();
  readonly markerEnd = input<string>();
  readonly style = input<Record<string, string | number>>();
  readonly interactionWidth = input(20);
  readonly data = input<Record<string, unknown>>();
}

const EDGE_TEMPLATE = `
  <ng-flow-base-edge
    [id]="id()"
    [path]="pathData()[0]"
    [labelX]="pathData()[1]"
    [labelY]="pathData()[2]"
    [label]="label()"
    [markerStart]="markerStart()"
    [markerEnd]="markerEnd()"
    [style]="style()"
    [interactionWidth]="interactionWidth()"
  />
`;

/** `type: 'default'`: a bezier curve. */
@Component({
  selector: 'ng-flow-bezier-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: EDGE_TEMPLATE,
  host: { style: 'display: contents' },
})
export class BezierEdgeComponent extends EdgeInputs {
  readonly pathData = computed(() =>
    getBezierPath({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      targetX: this.targetX(),
      targetY: this.targetY(),
      sourcePosition: this.sourcePosition(),
      targetPosition: this.targetPosition(),
    }),
  );
}

/** `type: 'straight'`: a straight line. */
@Component({
  selector: 'ng-flow-straight-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: EDGE_TEMPLATE,
  host: { style: 'display: contents' },
})
export class StraightEdgeComponent extends EdgeInputs {
  readonly pathData = computed(() =>
    getStraightPath({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      targetX: this.targetX(),
      targetY: this.targetY(),
    }),
  );
}

/** `type: 'smoothstep'`: right angles with rounded corners. */
@Component({
  selector: 'ng-flow-smooth-step-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: EDGE_TEMPLATE,
  host: { style: 'display: contents' },
})
export class SmoothStepEdgeComponent extends EdgeInputs {
  readonly pathData = computed(() =>
    getSmoothStepPath({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      targetX: this.targetX(),
      targetY: this.targetY(),
      sourcePosition: this.sourcePosition(),
      targetPosition: this.targetPosition(),
    }),
  );
}

/** `type: 'step'`: right angles with sharp corners. */
@Component({
  selector: 'ng-flow-step-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: EDGE_TEMPLATE,
  host: { style: 'display: contents' },
})
export class StepEdgeComponent extends EdgeInputs {
  readonly pathData = computed(() =>
    getSmoothStepPath({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      targetX: this.targetX(),
      targetY: this.targetY(),
      sourcePosition: this.sourcePosition(),
      targetPosition: this.targetPosition(),
      borderRadius: 0,
    }),
  );
}
