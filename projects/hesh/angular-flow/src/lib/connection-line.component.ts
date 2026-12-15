import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  ConnectionLineType,
  createMarkerIds,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type MarkerProps,
} from '@xyflow/system';

import { FlowStore } from './flow-store';

/** The line drawn while the user drags a new connection out of a handle. @internal */
@Component({
  selector: 'ng-flow-connection-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (path(); as d) {
      <svg class="xy-flow__connectionline">
        <g class="xy-flow__connection" [class]="statusClass()">
          <path class="xy-flow__connection-path" [attr.d]="d" fill="none" />
        </g>
      </svg>
    }
  `,
  host: { style: 'display: contents' },
})
export class ConnectionLineComponent {
  private readonly store = inject(FlowStore);

  readonly statusClass = computed(() => {
    const isValid = this.store.connection().isValid;
    return isValid === true ? 'valid' : isValid === false ? 'invalid' : '';
  });

  readonly path = computed<string | null>(() => {
    const connection = this.store.connection();
    if (!connection.inProgress) return null;

    const params = {
      sourceX: connection.from.x,
      sourceY: connection.from.y,
      sourcePosition: connection.fromPosition,
      targetX: connection.to.x,
      targetY: connection.to.y,
      targetPosition: connection.toPosition,
    };

    switch (this.store.props.connectionLineType()) {
      case ConnectionLineType.Straight:
        return getStraightPath(params)[0];
      case ConnectionLineType.Step:
        return getSmoothStepPath({ ...params, borderRadius: 0 })[0];
      case ConnectionLineType.SmoothStep:
        return getSmoothStepPath(params)[0];
      default:
        return getBezierPath(params)[0];
    }
  });
}

/** SVG `<marker>` definitions for edge arrowheads. @internal */
@Component({
  selector: 'ng-flow-marker-definitions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg style="position: absolute; width: 0; height: 0" aria-hidden="true">
      <defs>
        @for (marker of markers(); track marker.id) {
          <marker
            class="xy-flow__arrowhead"
            [attr.id]="marker.id"
            [attr.markerWidth]="(marker.width ?? 12.5) + ''"
            [attr.markerHeight]="(marker.height ?? 12.5) + ''"
            viewBox="-10 -10 20 20"
            [attr.markerUnits]="marker.markerUnits ?? 'strokeWidth'"
            [attr.orient]="marker.orient ?? 'auto-start-reverse'"
            refX="0"
            refY="0"
          >
            @if (marker.type === 'arrowclosed') {
              <polyline
                class="arrowclosed"
                [style.stroke]="marker.color ?? null"
                [style.fill]="marker.color ?? null"
                stroke-linecap="round"
                stroke-linejoin="round"
                [attr.stroke-width]="marker.strokeWidth ?? 1"
                points="-5,-4 0,0 -5,4 -5,-4"
              />
            } @else {
              <polyline
                class="arrow"
                [style.stroke]="marker.color ?? null"
                stroke-linecap="round"
                stroke-linejoin="round"
                fill="none"
                [attr.stroke-width]="marker.strokeWidth ?? 1"
                points="-5,-4 0,0 -5,4"
              />
            }
          </marker>
        }
      </defs>
    </svg>
  `,
  host: { style: 'display: contents' },
})
export class MarkerDefinitionsComponent {
  private readonly store = inject(FlowStore);

  readonly markers = computed<MarkerProps[]>(() => {
    const defaults = this.store.props.defaultEdgeOptions();
    return createMarkerIds(this.store.props.edges(), {
      id: this.store.flowId,
      defaultMarkerStart: defaults?.markerStart,
      defaultMarkerEnd: defaults?.markerEnd,
    });
  });
}
