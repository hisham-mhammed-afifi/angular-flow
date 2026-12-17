import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ConnectionMode,
  ControlsComponent,
  FlowComponent,
  FlowService,
  MiniMapComponent,
  type CoordinateExtent,
  type Edge,
  type Node,
  type SnapGrid,
  type Viewport,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';

/** The inputs a test can set. Anything left out keeps the library default. */
export interface PlaygroundInputs {
  snapToGrid?: boolean;
  snapGrid?: SnapGrid;
  nodeExtent?: CoordinateExtent;
  translateExtent?: CoordinateExtent;
  defaultViewport?: Viewport;
  minZoom?: number;
  maxZoom?: number;
  panOnScroll?: boolean;
  panOnDrag?: boolean;
  zoomOnDoubleClick?: boolean;
  nodesDraggable?: boolean;
  elementsSelectable?: boolean;
  connectionMode?: 'strict' | 'loose';
  connectionRadius?: number;
  deleteKeyCode?: string | string[] | null;
  autoPanOnNodeFocus?: boolean;
  disableKeyboardA11y?: boolean;
  edgesReconnectable?: boolean;
  fitView?: boolean;
  minimap?: { pannable?: boolean; zoomable?: boolean; inversePan?: boolean } | false;
  controls?: boolean;
}

export interface PlaygroundConfig {
  inputs?: PlaygroundInputs;
  nodes?: Node[];
  edges?: Edge[];
}

export interface PlaygroundEvent {
  name: string;
  detail: unknown;
}

/** What `window.__e2e` gives the tests. */
export interface E2eHandle {
  flow: FlowService | undefined;
  events: PlaygroundEvent[];
}

/** Decodes `?c=<base64url JSON>`; a bad or missing value gives an empty config. */
function readConfig(search: string): PlaygroundConfig {
  const raw = new URLSearchParams(search).get('c');
  if (!raw) return {};
  try {
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as PlaygroundConfig;
  } catch {
    return {};
  }
}

/**
 * Test-only route (`/e2e/playground?c=…`, no sidebar link, not prerendered). Binds the `<ng-flow>` inputs that no
 * example page uses, and records every output as `{ name, detail }` in `window.__e2e.events`.
 */
@Component({
  selector: 'app-e2e-playground',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let i = inputs;
    <ng-flow
      data-testid="flow"
      [colorMode]="theme.mode()"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [fitView]="i.fitView ?? false"
      [snapToGrid]="i.snapToGrid ?? false"
      [snapGrid]="i.snapGrid ?? [15, 15]"
      [nodeExtent]="i.nodeExtent ?? infinite"
      [translateExtent]="i.translateExtent ?? infinite"
      [defaultViewport]="i.defaultViewport ?? { x: 0, y: 0, zoom: 1 }"
      [minZoom]="i.minZoom ?? 0.5"
      [maxZoom]="i.maxZoom ?? 2"
      [panOnScroll]="i.panOnScroll ?? false"
      [panOnDrag]="i.panOnDrag ?? true"
      [zoomOnDoubleClick]="i.zoomOnDoubleClick ?? true"
      [nodesDraggable]="i.nodesDraggable ?? true"
      [elementsSelectable]="i.elementsSelectable ?? true"
      [connectionMode]="mode"
      [connectionRadius]="i.connectionRadius ?? 20"
      [deleteKeyCode]="i.deleteKeyCode === undefined ? ['Backspace', 'Delete'] : i.deleteKeyCode"
      [autoPanOnNodeFocus]="i.autoPanOnNodeFocus ?? true"
      [disableKeyboardA11y]="i.disableKeyboardA11y ?? false"
      [edgesReconnectable]="i.edgesReconnectable ?? true"
      (init)="onInit($event)"
      (connect)="record('connect', $event)"
      (nodeClick)="record('nodeClick', { id: $event.node.id })"
      (nodeDragStop)="record('nodeDragStop', { id: $event.node.id })"
      (nodesDelete)="record('nodesDelete', ids($event))"
      (edgesDelete)="record('edgesDelete', ids($event))"
      (moveEnd)="record('moveEnd', $event.viewport)"
    >
      <ng-flow-background />
      @if (i.controls !== false) {
        <ng-flow-controls />
      }
      @if (i.minimap; as mm) {
        <ng-flow-minimap [pannable]="mm.pannable ?? true" [zoomable]="mm.zoomable ?? true" [inversePan]="mm.inversePan ?? false" />
      }
    </ng-flow>
  `,
  host: { class: 'ex-page' },
})
export class E2ePlaygroundPage {
  protected readonly theme = inject(ThemeService);
  private readonly config = readConfig(typeof location === 'undefined' ? '' : location.search);
  protected readonly inputs: PlaygroundInputs = this.config.inputs ?? {};
  protected readonly mode = this.inputs.connectionMode === 'loose' ? ConnectionMode.Loose : ConnectionMode.Strict;
  protected readonly infinite: CoordinateExtent = [
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ];
  protected readonly nodes = signal<Node[]>(this.config.nodes ?? []);
  protected readonly edges = signal<Edge[]>(this.config.edges ?? []);
  private readonly handle: E2eHandle = { flow: undefined, events: [] };

  constructor() {
    if (typeof window !== 'undefined') (window as unknown as { __e2e: E2eHandle }).__e2e = this.handle;
  }

  protected onInit(flow: FlowService): void {
    this.handle.flow = flow;
  }

  protected record(name: string, detail: unknown): void {
    this.handle.events.push({ name, detail });
  }

  protected ids(items: { id: string }[]): string[] {
    return items.map((n) => n.id);
  }
}
