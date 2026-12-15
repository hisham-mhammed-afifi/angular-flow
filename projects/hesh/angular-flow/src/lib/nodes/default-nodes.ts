import { ChangeDetectionStrategy, Component, Directive, computed, input } from '@angular/core';
import { Position } from '@xyflow/system';

import { HandleComponent } from '../handle.component';

/** Shared inputs of the built-in nodes. */
@Directive()
abstract class BuiltinNode {
  readonly data = input<Record<string, unknown>>({});
  readonly sourcePosition = input<Position>(Position.Bottom);
  readonly targetPosition = input<Position>(Position.Top);
  readonly isConnectable = input(true);
  readonly label = computed(() => {
    const label = this.data()['label'];
    return label === undefined || label === null ? '' : String(label);
  });
}

/** `type: 'default'`: a label with a target handle on top and a source handle at the bottom. */
@Component({
  selector: 'ng-flow-default-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" [position]="targetPosition()" [isConnectable]="isConnectable()" />
    {{ label() }}
    <ng-flow-handle type="source" [position]="sourcePosition()" [isConnectable]="isConnectable()" />
  `,
})
export class DefaultNodeComponent extends BuiltinNode {}

/** `type: 'input'`: a label with only a source handle. */
@Component({
  selector: 'ng-flow-input-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    {{ label() }}
    <ng-flow-handle type="source" [position]="sourcePosition()" [isConnectable]="isConnectable()" />
  `,
})
export class InputNodeComponent extends BuiltinNode {}

/** `type: 'output'`: a label with only a target handle. */
@Component({
  selector: 'ng-flow-output-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" [position]="targetPosition()" [isConnectable]="isConnectable()" />
    {{ label() }}
  `,
})
export class OutputNodeComponent extends BuiltinNode {}

/** `type: 'group'`: an empty container for sub-flows. */
@Component({
  selector: 'ng-flow-group-node',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class GroupNodeComponent {}
