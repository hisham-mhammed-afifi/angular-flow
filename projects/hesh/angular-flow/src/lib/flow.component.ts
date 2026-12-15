import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  model,
  numberAttribute,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import {
  ConnectionLineType,
  ConnectionMode,
  PanOnScrollMode,
  XYPanZoom,
  infiniteExtent,
  isInputDOMNode,
  type Connection,
  type CoordinateExtent,
  type EdgeChange,
  type IsValidConnection,
  type NodeChange,
  type NodeOrigin,
  type Rect,
  type SnapGrid,
  type Viewport,
  type XYPosition,
} from '@xyflow/system';

import { ActiveFlowRegistry } from './active-flow';
import { ConnectionLineComponent, MarkerDefinitionsComponent } from './connection-line.component';
import { EdgeWrapperComponent } from './edge-wrapper.component';
import { FlowStore, LIB } from './flow-store';
import { FlowService } from './flow.service';
import { NodeWrapperComponent } from './node-wrapper.component';
import type {
  ColorMode,
  ConnectEndEvent,
  ConnectStartEvent,
  DefaultEdgeOptions,
  DeleteEvent,
  Edge,
  EdgeMouseEvent,
  EdgeTypes,
  FitViewOptions,
  FlowProps,
  Node,
  NodeDragEvent,
  NodeMouseEvent,
  NodeTypes,
  ViewportEvent,
} from './types';

/**
 * A node-based editor canvas. The Angular counterpart of `<ReactFlow />`.
 *
 * ```html
 * <ng-flow [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" fitView>
 *   <ng-flow-background />
 *   <ng-flow-controls />
 * </ng-flow>
 * ```
 */
@Component({
  selector: 'ng-flow',
  imports: [NodeWrapperComponent, EdgeWrapperComponent, ConnectionLineComponent, MarkerDefinitionsComponent],
  providers: [FlowStore, FlowService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div #renderer class="xy-flow__renderer xy-flow__container">
      <div
        #pane
        class="xy-flow__pane xy-flow__container"
        [class.draggable]="panOnDrag() !== false && !selectionRect()"
        [class.dragging]="store.paneDragging()"
        [class.selection]="!!selectionRect()"
        (click)="onPaneClick($event)"
        (contextmenu)="paneContextMenu.emit($event)"
        (pointerdown)="onPanePointerDown($event)"
        (pointermove)="onPanePointerMove($event)"
        (pointerup)="onPanePointerUp($event)"
      >
        <div class="xy-flow__viewport xyflow__viewport xy-flow__container" [style.transform]="viewportTransform()">
          <div class="xy-flow__edges">
            @for (rendered of store.renderedEdges(); track rendered.edge.id) {
              <ng-flow-edge-wrapper [rendered]="rendered" />
            }
          </div>
          <ng-flow-connection-line />
          <div class="xy-flow__nodes">
            @for (node of store.internalNodes(); track node.id) {
              <ng-flow-node-wrapper [node]="node" />
            }
          </div>
        </div>
        @if (selectionRect(); as rect) {
          <div
            class="xy-flow__selection xy-flow__container"
            [style.width.px]="rect.width"
            [style.height.px]="rect.height"
            [style.transform]="'translate(' + rect.x + 'px, ' + rect.y + 'px)'"
          ></div>
        }
      </div>
    </div>
    <ng-flow-marker-definitions />
    <ng-content />
  `,
  host: {
    '[class]': 'hostClasses()',
    '[attr.data-testid]': '"rf__wrapper"',
    '(pointerenter)': 'activate()',
    '(pointerdown)': 'activate()',
    '(focusin)': 'activate()',
    style: 'position: relative; display: block; overflow: hidden; width: 100%; height: 100%; z-index: 0',
  },
})
export class FlowComponent implements FlowProps {
  // --- data ------------------------------------------------------------------------------------
  /** The nodes. Use `[(nodes)]` with a signal for two-way binding. */
  readonly nodes = model<Node[]>([]);
  /** The edges. Use `[(edges)]` with a signal for two-way binding. */
  readonly edges = model<Edge[]>([]);
  /** Custom node components by type name. Built-in: default, input, output, group. */
  readonly nodeTypes = input<NodeTypes>({});
  /** Custom edge components by type name. Built-in: default, straight, step, smoothstep. */
  readonly edgeTypes = input<EdgeTypes>({});
  /** Applied to edges created by connecting handles. */
  readonly defaultEdgeOptions = input<DefaultEdgeOptions>();

  // --- viewport --------------------------------------------------------------------------------
  /** Fit all nodes into view once they are measured. */
  readonly fitView = input(false, { transform: booleanAttribute });
  readonly fitViewOptions = input<FitViewOptions>();
  readonly minZoom = input(0.5, { transform: numberAttribute });
  readonly maxZoom = input(2, { transform: numberAttribute });
  readonly defaultViewport = input<Viewport>({ x: 0, y: 0, zoom: 1 });
  readonly translateExtent = input<CoordinateExtent>(infiniteExtent);
  readonly panOnDrag = input<boolean | number[]>(true);
  readonly panOnScroll = input(false, { transform: booleanAttribute });
  readonly panOnScrollSpeed = input(0.5, { transform: numberAttribute });
  readonly panOnScrollMode = input<PanOnScrollMode>(PanOnScrollMode.Free);
  readonly zoomOnScroll = input(true, { transform: booleanAttribute });
  readonly zoomOnPinch = input(true, { transform: booleanAttribute });
  readonly zoomOnDoubleClick = input(true, { transform: booleanAttribute });
  readonly preventScrolling = input(true, { transform: booleanAttribute });

  // --- interaction -----------------------------------------------------------------------------
  readonly nodesDraggable = input(true, { transform: booleanAttribute });
  readonly nodesConnectable = input(true, { transform: booleanAttribute });
  readonly elementsSelectable = input(true, { transform: booleanAttribute });
  readonly snapToGrid = input(false, { transform: booleanAttribute });
  readonly snapGrid = input<SnapGrid>([15, 15]);
  readonly nodeOrigin = input<NodeOrigin>([0, 0]);
  readonly nodeExtent = input<CoordinateExtent>(infiniteExtent);
  readonly elevateNodesOnSelect = input(true, { transform: booleanAttribute });
  /** Raise selected edges above nodes. Default `false`, like React Flow. */
  readonly elevateEdgesOnSelect = input(false, { transform: booleanAttribute });
  readonly autoPanOnNodeDrag = input(true, { transform: booleanAttribute });
  readonly autoPanOnConnect = input(true, { transform: booleanAttribute });
  /** Keys that delete selected elements. Set to `null` to disable. */
  readonly deleteKeyCode = input<string | string[] | null>(['Backspace', 'Delete']);
  /** Hold this key and drag on the pane to select with a box. */
  readonly selectionKeyCode = input<string | null>('Shift');
  /** Hold this key to select more than one element. */
  readonly multiSelectionKeyCode = input<string | string[] | null>(['Meta', 'Control']);

  // --- connections -----------------------------------------------------------------------------
  readonly connectionMode = input<ConnectionMode>(ConnectionMode.Strict);
  readonly connectionLineType = input<ConnectionLineType>(ConnectionLineType.Bezier);
  readonly connectionRadius = input(20, { transform: numberAttribute });
  readonly isValidConnection = input<IsValidConnection<Edge>>();
  /** Add an edge automatically when the user connects two handles. Default `true`. */
  readonly autoConnect = input(true, { transform: booleanAttribute });

  // --- appearance ------------------------------------------------------------------------------
  readonly colorMode = input<ColorMode>('light');

  // --- outputs ---------------------------------------------------------------------------------
  /** Raw node changes, as in React Flow's `onNodesChange`. Already applied to `nodes`. */
  readonly nodeChanges = output<NodeChange<Node>[]>();
  /** Raw edge changes, as in React Flow's `onEdgesChange`. Already applied to `edges`. */
  readonly edgeChanges = output<EdgeChange<Edge>[]>();
  readonly connect = output<Connection>();
  readonly connectStart = output<ConnectStartEvent>();
  readonly connectEnd = output<ConnectEndEvent>();
  readonly nodeClick = output<NodeMouseEvent>();
  readonly nodeDoubleClick = output<NodeMouseEvent>();
  readonly nodeDragStart = output<NodeDragEvent>();
  readonly nodeDrag = output<NodeDragEvent>();
  readonly nodeDragStop = output<NodeDragEvent>();
  readonly edgeClick = output<EdgeMouseEvent>();
  readonly paneClick = output<MouseEvent>();
  readonly paneContextMenu = output<MouseEvent>();
  readonly moveStart = output<ViewportEvent>();
  readonly move = output<ViewportEvent>();
  readonly moveEnd = output<ViewportEvent>();
  readonly delete = output<DeleteEvent>();
  /** Emits once the viewport is ready, with the flow's API. */
  readonly init = output<FlowService>();

  // ---------------------------------------------------------------------------------------------

  protected readonly store = inject(FlowStore);
  /** The flow's API, the same instance child components get with `inject(FlowService)`. */
  readonly api = inject(FlowService);

  private readonly registry = inject(ActiveFlowRegistry);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLDivElement>>(ElementRef).nativeElement;
  private readonly renderer = viewChild.required<ElementRef<HTMLDivElement>>('renderer');
  private readonly pane = viewChild.required<ElementRef<HTMLDivElement>>('pane');

  protected readonly selectionRect = signal<Rect | null>(null);
  private selectionStart: XYPosition | null = null;
  private selectionAdditive = false;
  private suppressNextPaneClick = false;
  private fitViewDone = false;

  protected readonly viewportTransform = computed(() => {
    const [x, y, zoom] = this.store.transform();
    return `translate(${x}px, ${y}px) scale(${zoom})`;
  });

  protected readonly hostClasses = computed(() => {
    const mode = this.colorMode();
    return ['xy-flow', 'ng-flow', mode === 'system' ? '' : mode].filter(Boolean).join(' ');
  });

  constructor() {
    this.store.props = this;
    this.store.domNode = this.host;
    this.store.transform.set([this.defaultViewport().x, this.defaultViewport().y, this.defaultViewport().zoom]);

    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const resizeObserver =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              this.store.width.set(this.host.offsetWidth);
              this.store.height.set(this.host.offsetHeight);
            })
          : null;
      resizeObserver?.observe(this.host);
      this.store.width.set(this.host.offsetWidth);
      this.store.height.set(this.host.offsetHeight);

      this.store.panZoom = XYPanZoom({
        domNode: this.renderer().nativeElement,
        minZoom: this.minZoom(),
        maxZoom: this.maxZoom(),
        translateExtent: this.translateExtent(),
        viewport: this.defaultViewport(),
        onDraggingChange: (dragging) => this.store.paneDragging.set(dragging),
        onPanZoomStart: (event, viewport) => this.moveStart.emit({ event, viewport }),
        onPanZoom: (event, viewport) => this.move.emit({ event, viewport }),
        onPanZoomEnd: (event, viewport) => this.moveEnd.emit({ event, viewport }),
      });
      this.store.panZoomReady.set(true);
      this.init.emit(this.api);

      destroyRef.onDestroy(() => resizeObserver?.disconnect());
    });

    // Keep the pan/zoom behaviour in sync with the inputs.
    effect(() => {
      if (!this.store.panZoomReady()) return;
      const panZoom = this.store.panZoom!;
      const options = {
        noWheelClassName: 'nowheel',
        noPanClassName: 'nopan',
        preventScrolling: this.preventScrolling(),
        panOnScroll: this.panOnScroll(),
        panOnDrag: this.panOnDrag(),
        panOnScrollMode: this.panOnScrollMode(),
        panOnScrollSpeed: this.panOnScrollSpeed(),
        userSelectionActive: this.store.selectionKeyPressed() || !!this.selectionRect(),
        zoomOnPinch: this.zoomOnPinch(),
        zoomOnScroll: this.zoomOnScroll(),
        zoomOnDoubleClick: this.zoomOnDoubleClick(),
        zoomActivationKeyPressed: false,
        lib: LIB,
        connectionInProgress: this.store.connection().inProgress,
        paneDragThreshold: 1,
        onTransformChange: (transform: [number, number, number]) => this.store.transform.set(transform),
        onPaneContextMenu: (event: MouseEvent) => this.paneContextMenu.emit(event),
      };
      untracked(() => panZoom.update(options));
    });

    effect(() => {
      if (!this.store.panZoomReady()) return;
      this.store.panZoom!.setScaleExtent([this.minZoom(), this.maxZoom()]);
    });

    effect(() => {
      if (!this.store.panZoomReady()) return;
      this.store.panZoom!.setTranslateExtent(this.translateExtent());
    });

    // fitView once all nodes were measured.
    effect(() => {
      if (this.fitViewDone || !this.fitView() || !this.store.panZoomReady() || !this.store.nodesInitialized()) return;
      if (!this.store.width() || !this.store.height()) return;
      this.fitViewDone = true;
      const options = this.fitViewOptions();
      untracked(() => void this.store.fitView(options));
    });

    // Keyboard: delete, selection box key, multi-selection key. Only the active flow reacts to keys.
    // Listeners are added after render, so nothing touches `document` or `window` on the server.
    const flowId = this.store.flowId;
    this.registry.register(flowId);
    afterNextRender(() => {
      const onKeyDown = (event: KeyboardEvent) => this.onKeyDown(event);
      const onKeyUp = (event: KeyboardEvent) => this.onKeyUp(event);
      const onBlur = () => this.resetKeys();
      const view = this.document.defaultView;
      this.document.addEventListener('keydown', onKeyDown);
      this.document.addEventListener('keyup', onKeyUp);
      view?.addEventListener('blur', onBlur);
      destroyRef.onDestroy(() => {
        this.document.removeEventListener('keydown', onKeyDown);
        this.document.removeEventListener('keyup', onKeyUp);
        view?.removeEventListener('blur', onBlur);
      });
    });

    // A flow that is no longer active must not stay in "selection key / multi-select" mode.
    effect(() => {
      if (!this.registry.isActive(flowId)) untracked(() => this.resetKeys());
    });

    destroyRef.onDestroy(() => {
      this.registry.unregister(flowId);
      this.store.destroy();
    });
  }

  /** Marks this flow as the one that receives keyboard shortcuts. */
  protected activate(): void {
    this.registry.activate(this.store.flowId);
  }

  private resetKeys(): void {
    this.store.selectionKeyPressed.set(false);
    this.store.multiSelectionActive.set(false);
  }

  // --- public API (also available on `api`) ----------------------------------------------------

  fitViewport(options?: FitViewOptions) {
    return this.api.fitView(options);
  }
  zoomIn(options?: { duration?: number }) {
    return this.api.zoomIn(options);
  }
  zoomOut(options?: { duration?: number }) {
    return this.api.zoomOut(options);
  }
  setViewport(viewport: Viewport, options?: { duration?: number }) {
    return this.api.setViewport(viewport, options);
  }
  getViewport(): Viewport {
    return this.api.getViewport();
  }
  screenToFlowPosition(position: XYPosition, options?: { snapToGrid?: boolean }): XYPosition {
    return this.api.screenToFlowPosition(position, options);
  }

  // --- keyboard --------------------------------------------------------------------------------

  private matches(key: string, codes: string | string[] | null): boolean {
    if (!codes) return false;
    return (Array.isArray(codes) ? codes : [codes]).includes(key);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.registry.isActive(this.store.flowId)) return;
    if (this.matches(event.key, this.selectionKeyCode())) this.store.selectionKeyPressed.set(true);
    if (this.matches(event.key, this.multiSelectionKeyCode())) this.store.multiSelectionActive.set(true);

    if (this.matches(event.key, this.deleteKeyCode()) && !isInputDOMNode(event) && this.store.interactive()) {
      const hasSelection =
        this.nodes().some((n) => n.selected && n.deletable !== false) ||
        this.edges().some((e) => e.selected && e.deletable !== false);
      if (!hasSelection) return;
      void this.store.deleteSelected().then((deleted) => {
        if (deleted.nodes.length || deleted.edges.length) this.delete.emit(deleted);
      });
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (this.matches(event.key, this.selectionKeyCode())) this.store.selectionKeyPressed.set(false);
    if (this.matches(event.key, this.multiSelectionKeyCode())) this.store.multiSelectionActive.set(false);
  }

  // --- pane ------------------------------------------------------------------------------------

  protected onPaneClick(event: MouseEvent): void {
    if (this.suppressNextPaneClick) {
      this.suppressNextPaneClick = false;
      return;
    }
    if (event.target !== this.pane().nativeElement) return;
    this.paneClick.emit(event);
    if (this.elementsSelectable()) this.store.unselectNodesAndEdges();
  }

  protected onPanePointerDown(event: PointerEvent): void {
    const pane = this.pane().nativeElement;
    if (
      event.button !== 0 ||
      event.target !== pane ||
      !this.elementsSelectable() ||
      !this.store.interactive() ||
      !this.store.selectionKeyPressed()
    ) {
      return;
    }
    pane.setPointerCapture(event.pointerId);
    const bounds = this.host.getBoundingClientRect();
    this.selectionStart = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    this.selectionAdditive = this.store.multiSelectionActive();
    this.selectionRect.set({ ...this.selectionStart, width: 0, height: 0 });
    if (!this.selectionAdditive) this.store.unselectNodesAndEdges();
  }

  protected onPanePointerMove(event: PointerEvent): void {
    const start = this.selectionStart;
    if (!start) return;
    const bounds = this.host.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const rect: Rect = {
      x: Math.min(start.x, x),
      y: Math.min(start.y, y),
      width: Math.abs(x - start.x),
      height: Math.abs(y - start.y),
    };
    this.selectionRect.set(rect);
    this.store.selectInRect(rect, this.selectionAdditive);
  }

  protected onPanePointerUp(event: PointerEvent): void {
    if (!this.selectionStart) return;
    this.pane().nativeElement.releasePointerCapture(event.pointerId);
    this.selectionStart = null;
    this.selectionRect.set(null);
    this.suppressNextPaneClick = true;
  }
}
