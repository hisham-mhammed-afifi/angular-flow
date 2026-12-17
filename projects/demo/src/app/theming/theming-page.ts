import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, inject, input, signal } from '@angular/core';
import {
  BackgroundComponent,
  BaseEdgeComponent,
  ControlsComponent,
  FlowComponent,
  HandleComponent,
  MiniMapComponent,
  Position,
  getBezierPath,
  type Edge,
  type EdgeTypes,
  type Node,
  type NodeTypes,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

type Look = 'default' | 'xy-theme' | 'utility' | 'turbo';

/** Loads the optional `xy-theme.css` while it is on the page. Angular removes the styles when it is destroyed. */
@Component({
  selector: 'app-xy-theme-styles',
  template: '',
  styleUrl: '../../../../hesh/angular-flow/src/lib/styles/xy-theme.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class XyThemeStyles {}

/** A node with a gradient border, an icon and two text lines: the "turbo flow" look. */
@Component({
  selector: 'app-turbo-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="turbo-node__body">
      <span class="turbo-node__icon">{{ data()['icon'] ?? '⚡' }}</span>
      <div>
        <div class="turbo-node__title">{{ data()['title'] }}</div>
        <div class="turbo-node__subtitle">{{ data()['subtitle'] }}</div>
      </div>
    </div>
    <ng-flow-handle type="target" position="left" />
    <ng-flow-handle type="source" position="right" />
  `,
  host: { class: 'turbo-node', '[class.selected]': 'selected()' },
})
export class TurboNode {
  readonly data = input<Record<string, unknown>>({});
  readonly selected = input(false);
}

/** An edge stroked with a gradient. */
@Component({
  selector: 'app-turbo-edge',
  imports: [BaseEdgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg width="0" height="0" style="position: absolute"><defs>
      <linearGradient [id]="'turbo-' + id()" gradientUnits="userSpaceOnUse"
        [attr.x1]="sourceX()" [attr.y1]="sourceY()" [attr.x2]="targetX()" [attr.y2]="targetY()">
        <stop offset="0%" stop-color="#ae53ba" />
        <stop offset="100%" stop-color="#2a8af6" />
      </linearGradient>
    </defs></svg>
    <ng-flow-base-edge [id]="id()" [path]="path()" [style]="{ stroke: 'url(#turbo-' + id() + ')', 'stroke-width': 2 }" />
  `,
})
export class TurboEdge {
  readonly id = input('');
  readonly sourceX = input(0);
  readonly sourceY = input(0);
  readonly targetX = input(0);
  readonly targetY = input(0);
  readonly sourcePosition = input<Position>(Position.Right);
  readonly targetPosition = input<Position>(Position.Left);
  readonly path = computed(
    () =>
      getBezierPath({
        sourceX: this.sourceX(),
        sourceY: this.sourceY(),
        targetX: this.targetX(),
        targetY: this.targetY(),
        sourcePosition: this.sourcePosition(),
        targetPosition: this.targetPosition(),
      })[0],
  );
}

const baseNodes: Node[] = [
  { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Input' } },
  { id: '2', position: { x: -120, y: 120 }, data: { label: 'Default A' } },
  { id: '3', position: { x: 120, y: 120 }, data: { label: 'Default B' } },
  { id: '4', type: 'output', position: { x: 0, y: 240 }, data: { label: 'Output' } },
];
const baseEdges: Edge[] = [
  { id: 'e1-2', source: '1', target: '2' },
  { id: 'e1-3', source: '1', target: '3', animated: true },
  { id: 'e2-4', source: '2', target: '4' },
  { id: 'e3-4', source: '3', target: '4' },
];

const utilityClass = 'tw-rounded-xl tw-shadow-lg tw-bg-sky-50 tw-border-2 tw-border-sky-400 tw-text-sky-900 tw-font-semibold tw-px-4 tw-py-2';
const utilityNodes: Node[] = baseNodes.map((n) => ({ ...n, class: utilityClass }));

const turboNodes: Node[] = [
  { id: 't1', type: 'turbo', position: { x: 0, y: 60 }, data: { icon: '🌐', title: 'Request', subtitle: 'POST /chat' } },
  { id: 't2', type: 'turbo', position: { x: 280, y: 0 }, data: { icon: '🧠', title: 'Model', subtitle: 'Generate reply' } },
  { id: 't3', type: 'turbo', position: { x: 280, y: 130 }, data: { icon: '🔎', title: 'Search', subtitle: 'Find context' } },
  { id: 't4', type: 'turbo', position: { x: 560, y: 60 }, data: { icon: '✅', title: 'Response', subtitle: 'Stream to user' } },
];
const turboEdges: Edge[] = [
  { id: 'te1', source: 't1', target: 't2', type: 'turbo' },
  { id: 'te2', source: 't1', target: 't3', type: 'turbo' },
  { id: 'te3', source: 't2', target: 't4', type: 'turbo' },
  { id: 'te4', source: 't3', target: 't4', type: 'turbo' },
];

/** Color modes, the optional theme, utility classes over the `xyflow` layer, and a custom "turbo" look. */
@Component({
  selector: 'app-theming-page',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent, XyThemeStyles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="theming__bar">
      <div class="segmented" role="group" aria-label="Look">
        @for (l of looks; track l.id) {
          <button type="button" [class.on]="look() === l.id" (click)="look.set(l.id)">{{ l.label }}</button>
        }
      </div>
      <div class="segmented" role="group" aria-label="Color mode">
        @for (m of theme.modes; track m) {
          <button type="button" [class.on]="theme.mode() === m" (click)="theme.mode.set(m)">{{ m }}</button>
        }
      </div>
      <span class="hint">{{ caption() }}</span>
    </div>
    @if (look() === 'xy-theme') {
      <app-xy-theme-styles />
    }
    <!-- A new flow per look, so fitView runs again for the new nodes. -->
    @for (current of [look()]; track current) {
    <ng-flow
      class="theming__flow"
      [class.turbo-flow]="look() === 'turbo'"
      [colorMode]="look() === 'turbo' ? 'dark' : theme.mode()"
      [nodes]="nodes()"
      [edges]="edges()"
      [nodeTypes]="nodeTypes"
      [edgeTypes]="edgeTypes"
      fitView
      [fitViewOptions]="{ padding: 0.3 }"
    >
      <ng-flow-background [variant]="look() === 'turbo' ? 'lines' : 'dots'" />
      <ng-flow-controls />
      @if (look() !== 'turbo') {
        <ng-flow-minimap />
      }
    </ng-flow>
    }
  `,
  host: { class: 'theming-page', style: 'display: flex; flex-direction: column; height: 100%' },
})
export class ThemingPage {
  protected readonly theme = inject(ThemeService);
  readonly looks: { id: Look; label: string }[] = [
    { id: 'default', label: 'Default' },
    { id: 'xy-theme', label: 'xy-theme.css' },
    { id: 'utility', label: 'Utility classes' },
    { id: 'turbo', label: 'Turbo flow' },
  ];
  readonly look = signal<Look>('default');
  readonly nodeTypes: NodeTypes = { turbo: TurboNode };
  readonly edgeTypes: EdgeTypes = { turbo: TurboEdge };

  readonly nodes = computed(() => (this.look() === 'utility' ? utilityNodes : this.look() === 'turbo' ? turboNodes : baseNodes));
  readonly edges = computed(() => (this.look() === 'turbo' ? turboEdges : baseEdges));
  readonly caption = computed(
    () =>
      ({
        default: 'style.css, layered in @layer xyflow',
        'xy-theme': 'style.css plus the optional xy-theme.css',
        utility: 'Tailwind-style utility classes in the app stylesheet win over the layer, no !important',
        turbo: 'Custom node and edge, dark background, gradient strokes',
      })[this.look()],
  );
}

