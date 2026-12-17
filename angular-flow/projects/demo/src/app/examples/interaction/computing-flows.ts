import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  FlowService,
  HandleComponent,
  injectNodeConnections,
  injectNodesData,
  type Edge,
  type Node,
  type NodeTypes,
} from '@heshorg/angular-flow';

import { ThemeService } from '../../theme.service';

/** A number you can type: the value lives in the node's data. */
@Component({
  selector: 'app-number-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div>Number</div>
    <input class="nodrag" type="number" aria-label="Value" [value]="data()['value']" (input)="set($any($event.target).valueAsNumber)" />
    <ng-flow-handle type="source" position="right" />
  `,
  host: { class: 'calc-node' },
})
export class NumberNode {
  private readonly flow = inject(FlowService);
  readonly id = input('');
  readonly data = input<Record<string, unknown>>({});

  set(value: number): void {
    this.flow.updateNodeData(this.id(), { value: Number.isFinite(value) ? value : 0 });
  }
}

/** Adds up the numbers that are connected to it. It reads them with `injectNodesData`, so typing recomputes it. */
@Component({
  selector: 'app-sum-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div>Sum of {{ inputs().length }} input(s)</div>
    <strong data-testid="sum-total">{{ total() }}</strong>
  `,
  host: { class: 'calc-node calc-node--sum' },
})
export class SumNode {
  private readonly connections = injectNodeConnections({ handleType: 'target' });
  private readonly sources = computed(() => this.connections().map((c) => c.source));
  readonly inputs = injectNodesData(this.sources);
  readonly total = computed(() => this.inputs().reduce((sum, n) => sum + Number(n.data['value'] ?? 0), 0));
}

@Component({
  selector: 'app-computing-flows-example',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" fitView>
      <ng-flow-background />
      <ng-flow-controls />
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class ComputingFlowsExample {
  protected readonly theme = inject(ThemeService);
  readonly nodeTypes: NodeTypes = { number: NumberNode, sum: SumNode };
  readonly nodes = signal<Node[]>([
    { id: 'a', type: 'number', position: { x: 0, y: 0 }, data: { value: 3 } },
    { id: 'b', type: 'number', position: { x: 0, y: 110 }, data: { value: 4 } },
    { id: 'c', type: 'number', position: { x: 0, y: 220 }, data: { value: 5 } },
    { id: 'sum', type: 'sum', position: { x: 280, y: 100 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'a-sum', source: 'a', target: 'sum' },
    { id: 'b-sum', source: 'b', target: 'sum' },
  ]);
}
