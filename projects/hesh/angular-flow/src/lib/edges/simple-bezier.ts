import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { Position, getBezierEdgeCenter } from '@xyflow/system';

import { BaseEdgeComponent } from './base-edge.component';
import { EdgeInputs, EDGE_TEMPLATE } from './builtin-edges';

export interface GetSimpleBezierPathParams {
  sourceX: number;
  sourceY: number;
  sourcePosition?: Position;
  targetX: number;
  targetY: number;
  targetPosition?: Position;
}

function getControl(pos: Position, x1: number, y1: number, x2: number, y2: number): [number, number] {
  return pos === Position.Left || pos === Position.Right ? [0.5 * (x1 + x2), y1] : [x1, 0.5 * (y1 + y2)];
}

/** A bezier path whose control points sit halfway between the two ends. Port of React Flow's `getSimpleBezierPath`. */
export function getSimpleBezierPath({
  sourceX,
  sourceY,
  sourcePosition = Position.Bottom,
  targetX,
  targetY,
  targetPosition = Position.Top,
}: GetSimpleBezierPathParams): [path: string, labelX: number, labelY: number, offsetX: number, offsetY: number] {
  const [sourceControlX, sourceControlY] = getControl(sourcePosition, sourceX, sourceY, targetX, targetY);
  const [targetControlX, targetControlY] = getControl(targetPosition, targetX, targetY, sourceX, sourceY);
  const [labelX, labelY, offsetX, offsetY] = getBezierEdgeCenter({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourceControlX,
    sourceControlY,
    targetControlX,
    targetControlY,
  });
  return [
    `M${sourceX},${sourceY} C${sourceControlX},${sourceControlY} ${targetControlX},${targetControlY} ${targetX},${targetY}`,
    labelX,
    labelY,
    offsetX,
    offsetY,
  ];
}

/** `type: 'simplebezier'`. */
@Component({
  selector: 'ng-flow-simple-bezier-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: EDGE_TEMPLATE,
  host: { style: 'display: contents' },
})
export class SimpleBezierEdgeComponent extends EdgeInputs {
  readonly pathData = computed(() =>
    getSimpleBezierPath({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      targetX: this.targetX(),
      targetY: this.targetY(),
      sourcePosition: this.sourcePosition(),
      targetPosition: this.targetPosition(),
    }),
  );
}
