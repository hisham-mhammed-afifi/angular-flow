import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChild,
  contentChildren,
  type OnInit,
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
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ConnectionLineType,
  ConnectionMode,
  PanOnScrollMode,
  SelectionMode,
  XYPanZoom,
  calcAutoPan,
  getEventPosition,
  infiniteExtent,
  type ZIndexMode,
  type AriaLabelConfig,
  isInputDOMNode,
  isLeftClickPan,
  pointToRendererPoint,
  rendererPointToPoint,
  type Connection,
  type CoordinateExtent,
  type EdgeChange,
  type IsValidConnection,
  type NodeChange,
  type NodeOrigin,
  type Rect,
  type SnapGrid,
  type Viewport,
  type ViewportHelperFunctionOptions,
  type XYPosition,
} from '@xyflow/system';

import { ActiveFlowRegistry } from './active-flow';
import { injectSystemColorScheme, resolveColorMode } from './color-mode';
import {
  ConnectionLineComponent,
  ConnectionLineTemplateDirective,
  MarkerDefinitionsComponent,
} from './connection-line.component';
import { EdgeWrapperComponent } from './edge-wrapper.component';
import { FlowStore, LIB } from './flow-store';
import { FlowService, flowServiceFactory } from './flow.service';
import { NodeWrapperComponent } from './node-wrapper.component';
import { NodesSelectionComponent } from './nodes-selection.component';
import { EdgeTypeTemplateDirective, NodeTypeTemplateDirective } from './type-templates';
import { matchesKey } from './utils';
import type {
  BeforeDelete,
  ClickConnectEndEvent,
  ClickConnectStartEvent,
  ColorMode,
  ConnectEndEvent,
  ConnectionLineTemplateContext,
  FlowErrorEvent,
  ReconnectEndEvent,
  ReconnectEvent,
  ReconnectStartEvent,
  SelectionChangeEvent,
  SelectionContextMenuEvent,
  SelectionDragEvent,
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
  NodeChangesMiddleware,
  EdgeChangesMiddleware,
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
  imports: [
    NodeWrapperComponent,
    EdgeWrapperComponent,
    ConnectionLineComponent,
    MarkerDefinitionsComponent,
    NodesSelectionComponent,
    NgTemplateOutlet,
  ],
  providers: [
    { provide: FlowStore, useFactory: flowStoreFactory },
    { provide: FlowService, useFactory: flowServiceFactory },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div #renderer class="xy-flow__renderer xy-flow__container">
      <div
        #pane
        class="xy-flow__pane xy-flow__container"
        [class.draggable]="paneDraggable()"
        [class.dragging]="store.paneDragging()"
        [class.selection]="isSelecting()"
        (click)="onPaneClick($event)"
        (contextmenu)="onPaneContextMenu($event)"
        (wheel)="onPaneWheel($event)"
        (pointerenter)="onPanePointerEnter($event)"
        (pointerleave)="paneMouseLeave.emit($event)"
        (pointerdown)="onPanePointerDown($event)"
        (pointermove)="onPanePointerMove($event)"
        (pointerup)="onPanePointerUp($event)"
        (pointercancel)="onPanePointerCancel($event)"
      >
        <div class="xy-flow__viewport xyflow__viewport xy-flow__container" [style.transform]="viewportTransform()">
          <div class="xy-flow__edges">
            @for (rendered of store.visibleEdges(); track rendered.edge.id) {
              <ng-flow-edge-wrapper [rendered]="rendered" />
            }
          </div>
          <div class="xy-flow__edgelabel-renderer" [style.z-index]="edgeLabelsAboveNodes() ? store.maxNodeZ() + 1 : null">
            @for (entry of store.portals.edgeLabels(); track entry) {
              <ng-container [ngTemplateOutlet]="entry.template" />
            }
          </div>
          <ng-flow-connection-line />
          <div class="xy-flow__nodes">
            @for (node of store.visibleNodes(); track node.id) {
              <ng-flow-node-wrapper [node]="node" />
            }
          </div>
          <div class="xy-flow__viewport-portal">
            @for (entry of store.portals.viewport(); track entry) {
              <ng-container [ngTemplateOutlet]="entry.template" />
            }
          </div>
        </div>
        @for (entry of store.portals.nodeToolbars(); track entry) {
          <ng-container [ngTemplateOutlet]="entry.template" />
        }
        @if (store.nodesSelectionActive() && !store.userSelectionActive()) {
          <ng-flow-nodes-selection />
        }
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
    <div [id]="store.a11yIds.nodeDesc" style="display: none">
      {{ disableKeyboardA11y() ? labels()['node.a11yDescription.keyboardDisabled'] : labels()['node.a11yDescription.default'] }}
    </div>
    <div [id]="store.a11yIds.edgeDesc" style="display: none">{{ labels()['edge.a11yDescription.default'] }}</div>
    @if (!disableKeyboardA11y()) {
      <div
        [id]="store.a11yIds.live"
        aria-live="assertive"
        aria-atomic="true"
        style="position: absolute; width: 1px; height: 1px; margin: -1px; border: 0; padding: 0; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(100%)"
      >
        {{ store.ariaLiveMessage() }}
      </div>
    }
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
export class FlowComponent implements FlowProps, OnInit {
  // --- data ------------------------------------------------------------------------------------
  /** The nodes. Use `[(nodes)]` with a signal for two-way binding. */
  readonly nodes = model<Node[]>([]);
  /** The edges. Use `[(edges)]` with a signal for two-way binding. */
  readonly edges = model<Edge[]>([]);
  /** Custom node components by type name. Built-in: default, input, output, group. */
  readonly nodeTypes = input<NodeTypes>({});
  /** Custom edge components by type name. Built-in: default, straight, step, smoothstep. */
  readonly edgeTypes = input<EdgeTypes>({});
  /** Render edge labels in a shared layer above all nodes, so a node never covers a label. */
  readonly edgeLabelsAboveNodes = input(false, { transform: booleanAttribute });
  /** Initial nodes for uncontrolled use, without `[(nodes)]`. Read and change them with `FlowService`. */
  readonly defaultNodes = input<Node[]>();
  /** Initial edges for uncontrolled use, without `[(edges)]`. */
  readonly defaultEdges = input<Edge[]>();
  /** Sees all node changes before they are emitted and applied. Return the changes that should go ahead. */
  readonly nodeChangesMiddleware = input<NodeChangesMiddleware>();
  /** Sees all edge changes before they are emitted and applied. */
  readonly edgeChangesMiddleware = input<EdgeChangesMiddleware>();
  /** Applied to edges created by connecting handles. */
  readonly defaultEdgeOptions = input<DefaultEdgeOptions>();

  // --- viewport --------------------------------------------------------------------------------
  /** Fit all nodes into view once they are measured. */
  readonly fitView = input(false, { transform: booleanAttribute });
  readonly fitViewOptions = input<FitViewOptions>();
  readonly minZoom = input(0.5, { transform: numberAttribute });
  readonly maxZoom = input(2, { transform: numberAttribute });
  readonly defaultViewport = input<Viewport>({ x: 0, y: 0, zoom: 1 });
  /** The viewport. Use `[(viewport)]` to read it and to move the canvas from the outside. */
  readonly viewport = model<Viewport | undefined>(undefined);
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
  /** Nodes can be focused with Tab. A node's `focusable` overrides this. */
  readonly nodesFocusable = input(true, { transform: booleanAttribute });
  /** Edges can be focused with Tab. An edge's `focusable` overrides this. */
  readonly edgesFocusable = input(true, { transform: booleanAttribute });
  /** Pan the viewport to a node that gets keyboard focus while it is outside the view. */
  readonly autoPanOnNodeFocus = input(true, { transform: booleanAttribute });
  /** Turns off the arrow-key moves, Enter / Space / Escape selection and the live region. */
  readonly disableKeyboardA11y = input(false, { transform: booleanAttribute });
  /** Replaces single labels and descriptions, e.g. `{ 'controls.zoomIn.ariaLabel': 'Vergrößern' }`. */
  readonly ariaLabelConfig = input<Partial<AriaLabelConfig>>();
  /** Draw a selection box by dragging on the pane, without holding the selection key. Needs `panOnDrag` without the left button. */
  readonly selectionOnDrag = input(false, { transform: booleanAttribute });
  /** `full`: only nodes completely inside the box are selected. `partial`: nodes touched by the box too. */
  readonly selectionMode = input<SelectionMode | `${SelectionMode}`>(SelectionMode.Full);
  /** Pan the pane with the left mouse button while this key is held. Default Space. */
  readonly panActivationKeyCode = input<string | string[] | null>('Space');
  /** Zoom with the wheel while this key is held. Default Meta on macOS, Control elsewhere. */
  readonly zoomActivationKeyCode = input<string | string[] | null>(defaultZoomActivationKey());
  /** Scroll the pane when the pointer is near its edge while drawing a selection box. */
  readonly autoPanOnSelection = input(true, { transform: booleanAttribute });
  readonly nodesConnectable = input(true, { transform: booleanAttribute });
  readonly elementsSelectable = input(true, { transform: booleanAttribute });
  readonly snapToGrid = input(false, { transform: booleanAttribute });
  readonly snapGrid = input<SnapGrid>([15, 15]);
  readonly nodeOrigin = input<NodeOrigin>([0, 0]);
  readonly nodeExtent = input<CoordinateExtent>(infiniteExtent);
  readonly elevateNodesOnSelect = input(true, { transform: booleanAttribute });
  /** How z-indexes are computed: `basic` (selection only), `auto` (also sub-flows) or `manual`. */
  readonly zIndexMode = input<ZIndexMode>('basic');
  /** Raise selected edges above nodes. Default `false`, like React Flow. */
  readonly elevateEdgesOnSelect = input(false, { transform: booleanAttribute });
  /**
   * Render only the nodes and edges that are in the viewport. Speeds up flows with many nodes. Nodes that are not
   * rendered cannot be reached with Tab. Default `false`.
   */
  readonly onlyRenderVisibleElements = input(false, { transform: booleanAttribute });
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
  /** Edge ends can be dragged to other handles. A single edge can override it with `edge.reconnectable`. */
  readonly edgesReconnectable = input(true, { transform: booleanAttribute });
  /** Size of the area around an edge end that grabs the pointer, in pixels. */
  readonly reconnectRadius = input(10, { transform: numberAttribute });
  /** Connect two handles by clicking one and then the other. Default `true`. */
  readonly connectOnClick = input(true, { transform: booleanAttribute });
  /** Styles of the default connection line path. */
  readonly connectionLineStyle = input<Record<string, string | number>>();
  /** Styles of the `<svg>` that holds the connection line. */
  readonly connectionLineContainerStyle = input<Record<string, string | number>>();
  /** Runs before elements are deleted. Return `false` to cancel, or the nodes and edges that may be deleted. */
  readonly beforeDelete = input<BeforeDelete>();
  /** A custom connection line, as `<ng-template ngFlowConnectionLine let-line>`. */
  readonly connectionLineTemplate = contentChild(ConnectionLineTemplateDirective, { read: TemplateRef });

  private readonly nodeTemplateDirectives = contentChildren(NodeTypeTemplateDirective);
  private readonly edgeTemplateDirectives = contentChildren(EdgeTypeTemplateDirective);
  /** Node types declared as `<ng-template ngFlowNodeType="...">`, by type name. */
  readonly nodeTemplates = computed(
    () => new Map(this.nodeTemplateDirectives().map((d) => [d.type(), d.template] as const)),
  );
  /** Edge types declared as `<ng-template ngFlowEdgeType="...">`, by type name. */
  readonly edgeTemplates = computed(
    () => new Map(this.edgeTemplateDirectives().map((d) => [d.type(), d.template] as const)),
  );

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
  readonly edgeDoubleClick = output<EdgeMouseEvent>();
  readonly edgeContextMenu = output<EdgeMouseEvent>();
  readonly edgeMouseEnter = output<EdgeMouseEvent>();
  readonly edgeMouseMove = output<EdgeMouseEvent>();
  readonly edgeMouseLeave = output<EdgeMouseEvent>();
  readonly nodeMouseEnter = output<NodeMouseEvent>();
  readonly nodeMouseMove = output<NodeMouseEvent>();
  readonly nodeMouseLeave = output<NodeMouseEvent>();
  readonly nodeContextMenu = output<NodeMouseEvent>();
  readonly reconnect = output<ReconnectEvent>();
  readonly reconnectStart = output<ReconnectStartEvent>();
  readonly reconnectEnd = output<ReconnectEndEvent>();
  readonly clickConnectStart = output<ClickConnectStartEvent>();
  readonly clickConnectEnd = output<ClickConnectEndEvent>();
  readonly selectionStart = output<PointerEvent>();
  readonly selectionEnd = output<PointerEvent>();
  readonly selectionDragStart = output<SelectionDragEvent>();
  readonly selectionDrag = output<SelectionDragEvent>();
  readonly selectionDragStop = output<SelectionDragEvent>();
  readonly selectionContextMenu = output<SelectionContextMenuEvent>();
  /** Emits when the selected nodes or edges change. */
  readonly selectionChange = output<SelectionChangeEvent>();
  readonly paneMouseEnter = output<PointerEvent>();
  readonly paneMouseMove = output<PointerEvent>();
  readonly paneMouseLeave = output<PointerEvent>();
  readonly paneScroll = output<WheelEvent>();
  readonly nodesDelete = output<Node[]>();
  readonly edgesDelete = output<Edge[]>();
  /** Something went wrong, e.g. an edge points at a missing node or handle. */
  readonly error = output<FlowErrorEvent>();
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
  /** Where the selection box started, in flow coordinates, so it stays put while the pane auto-pans. */
  private selectionStartFlow: XYPosition | null = null;
  private selectionAdditive = false;
  private selectionInProgress = false;
  private containerBounds: DOMRect | null = null;
  private pointerPosition: XYPosition = { x: 0, y: 0 };
  private autoPanId = 0;
  private suppressNextPaneClick = false;
  /** A connection was dropped on the pane: the click that follows is not a pane click. */
  private connectionEndedOnPane = false;
  private fitViewDone = false;

  protected readonly labels = this.store.ariaLabelConfig;

  protected readonly viewportTransform = computed(() => {
    const [x, y, zoom] = this.store.transform();
    return `translate(${x}px, ${y}px) scale(${zoom})`;
  });

  private readonly systemScheme = injectSystemColorScheme();

  /** The theme class in effect: `colorMode`, with `system` resolved from `prefers-color-scheme` (kept live). `null` on the server for `system`. */
  readonly resolvedColorMode = computed(() => resolveColorMode(this.colorMode(), this.systemScheme.prefersDark()));

  protected readonly hostClasses = computed(() =>
    ['xy-flow', 'ng-flow', this.resolvedColorMode() ?? ''].filter(Boolean).join(' '),
  );

  /** While the pan key is held, the pane pans with the left button and the wheel scrolls it. */
  private readonly effectivePanOnDrag = computed(() => this.store.panActivationKeyPressed() || this.panOnDrag());
  private readonly effectivePanOnScroll = computed(() => this.store.panActivationKeyPressed() || this.panOnScroll());
  private readonly selectionOnDragActive = computed(
    () => this.selectionOnDrag() && !isLeftClickPan(this.effectivePanOnDrag()),
  );
  /** True when dragging on the pane draws a selection box. */
  protected readonly isSelecting = computed(
    () => this.store.selectionKeyPressed() || this.store.userSelectionActive() || this.selectionOnDragActive(),
  );
  protected readonly paneDraggable = computed(() => {
    const panOnDrag = this.effectivePanOnDrag();
    return panOnDrag === true || (Array.isArray(panOnDrag) && panOnDrag.includes(0));
  });

  constructor() {
    effect(() => {
      if (this.colorMode() === 'system') this.systemScheme.watch();
    });
    this.store.attach(this);
    this.store.domNode = this.host;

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

      const initial = this.viewport() ?? this.defaultViewport();
      this.store.transform.set([initial.x, initial.y, initial.zoom]);
      this.store.panZoom = XYPanZoom({
        domNode: this.renderer().nativeElement,
        minZoom: this.minZoom(),
        maxZoom: this.maxZoom(),
        translateExtent: this.translateExtent(),
        viewport: initial,
        onDraggingChange: (dragging) => this.store.paneDragging.set(dragging),
        onPanZoomStart: (event, viewport) => {
          this.moveStart.emit({ event, viewport });
          for (const handler of this.store.viewportHandlers) handler.onStart?.(viewport);
        },
        onPanZoom: (event, viewport) => {
          this.move.emit({ event, viewport });
          for (const handler of this.store.viewportHandlers) handler.onChange?.(viewport);
        },
        onPanZoomEnd: (event, viewport) => {
          this.moveEnd.emit({ event, viewport });
          for (const handler of this.store.viewportHandlers) handler.onEnd?.(viewport);
        },
      });
      this.store.panZoomReady.set(true);
      this.init.emit(this.api);

      destroyRef.onDestroy(() => {
        resizeObserver?.disconnect();
        this.cleanupAutoPan();
      });
    });

    // Keep the pan/zoom behaviour in sync with the inputs.
    effect(() => {
      if (!this.store.panZoomReady()) return;
      const panZoom = this.store.panZoom!;
      const options = {
        noWheelClassName: 'nowheel',
        noPanClassName: 'nopan',
        preventScrolling: this.preventScrolling(),
        panOnScroll: this.effectivePanOnScroll(),
        panOnDrag: this.effectivePanOnDrag(),
        panOnScrollMode: this.panOnScrollMode(),
        panOnScrollSpeed: this.panOnScrollSpeed(),
        userSelectionActive: this.isSelecting(),
        zoomOnPinch: this.zoomOnPinch(),
        zoomOnScroll: this.zoomOnScroll(),
        zoomOnDoubleClick: this.zoomOnDoubleClick(),
        panActivationKeyPressed: this.store.panActivationKeyPressed(),
        zoomActivationKeyPressed: this.store.zoomActivationKeyPressed(),
        lib: LIB,
        connectionInProgress: this.store.connection().inProgress,
        paneDragThreshold: 1,
        onTransformChange: (transform: [number, number, number]) => {
          this.store.transform.set(transform);
          const current = this.viewport();
          if (!current || current.x !== transform[0] || current.y !== transform[1] || current.zoom !== transform[2]) {
            this.viewport.set({ x: transform[0], y: transform[1], zoom: transform[2] });
          }
        },
        onPaneContextMenu: (event: MouseEvent) => this.paneContextMenu.emit(event),
      };
      untracked(() => panZoom.update(options));
    });

    // `[(viewport)]`: move the canvas when the bound viewport differs from the current one.
    effect(() => {
      const viewport = this.viewport();
      if (!viewport || !this.store.panZoomReady()) return;
      untracked(() => {
        const [x, y, zoom] = this.store.transform();
        if (viewport.x === x && viewport.y === y && viewport.zoom === zoom) return;
        this.store.panZoom!.syncViewport(viewport);
        this.store.transform.set([viewport.x, viewport.y, viewport.zoom]);
      });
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

    // `(selectionChange)`: emit when the set of selected nodes or edges changes.
    let previousSelection = '';
    effect(() => {
      const nodes = this.nodes().filter((n) => n.selected);
      const edges = this.edges().filter((e) => e.selected);
      const key = nodes.map((n) => n.id).join(',') + '|' + edges.map((e) => e.id).join(',');
      untracked(() => {
        // the selection box only makes sense while nodes are selected
        if (!nodes.length && this.store.nodesSelectionActive()) this.store.nodesSelectionActive.set(false);
        if (key === previousSelection) return;
        previousSelection = key;
        this.selectionChange.emit({ nodes, edges });
      });
    });

    // Keyboard: delete, selection / multi-selection / pan / zoom keys. Only the active flow reacts to keys.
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

  ngOnInit(): void {
    // Uncontrolled mode: the defaults fill the models unless the flow is controlled.
    const defaultNodes = this.defaultNodes();
    const defaultEdges = this.defaultEdges();
    if (defaultNodes) {
      if (this.nodes().length) {
        console.warn('[@heshorg/angular-flow] Both [nodes] and [defaultNodes] are set. [defaultNodes] is ignored.');
      } else {
        this.nodes.set(defaultNodes);
      }
    }
    if (defaultEdges) {
      if (this.edges().length) {
        console.warn('[@heshorg/angular-flow] Both [edges] and [defaultEdges] are set. [defaultEdges] is ignored.');
      } else {
        this.edges.set(defaultEdges);
      }
    }
  }

  /** Marks this flow as the one that receives keyboard shortcuts. */
  protected activate(): void {
    this.registry.activate(this.store.flowId);
  }

  private resetKeys(): void {
    this.store.selectionKeyPressed.set(false);
    this.store.multiSelectionActive.set(false);
    this.store.panActivationKeyPressed.set(false);
    this.store.zoomActivationKeyPressed.set(false);
  }

  // --- public API (also available on `api`) ----------------------------------------------------

  fitViewport(options?: FitViewOptions) {
    return this.api.fitView(options);
  }
  zoomIn(options?: ViewportHelperFunctionOptions) {
    return this.api.zoomIn(options);
  }
  zoomOut(options?: ViewportHelperFunctionOptions) {
    return this.api.zoomOut(options);
  }
  setViewport(viewport: Viewport, options?: ViewportHelperFunctionOptions) {
    return this.api.setViewport(viewport, options);
  }
  getViewport(): Viewport {
    return this.api.getViewport();
  }
  screenToFlowPosition(position: XYPosition, options?: { snapToGrid?: boolean }): XYPosition {
    return this.api.screenToFlowPosition(position, options);
  }

  // --- keyboard --------------------------------------------------------------------------------

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.registry.isActive(this.store.flowId)) return;
    if (matchesKey(event, this.selectionKeyCode())) this.store.selectionKeyPressed.set(true);
    if (matchesKey(event, this.multiSelectionKeyCode())) this.store.multiSelectionActive.set(true);
    if (matchesKey(event, this.zoomActivationKeyCode())) this.store.zoomActivationKeyPressed.set(true);
    if (matchesKey(event, this.panActivationKeyCode()) && !isInputDOMNode(event)) {
      this.store.panActivationKeyPressed.set(true);
    }

    if (matchesKey(event, this.deleteKeyCode()) && !isInputDOMNode(event) && this.store.interactive()) {
      const hasSelection =
        this.nodes().some((n) => n.selected && n.deletable !== false) ||
        this.edges().some((e) => e.selected && e.deletable !== false);
      if (!hasSelection) return;
      // Backspace is "history back" in some browsers (WebKit on Windows): a handled delete key must not also navigate away
      event.preventDefault();
      void this.store.deleteSelected();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (matchesKey(event, this.selectionKeyCode())) this.store.selectionKeyPressed.set(false);
    if (matchesKey(event, this.multiSelectionKeyCode())) this.store.multiSelectionActive.set(false);
    if (matchesKey(event, this.zoomActivationKeyCode())) this.store.zoomActivationKeyPressed.set(false);
    if (matchesKey(event, this.panActivationKeyCode())) this.store.panActivationKeyPressed.set(false);
  }

  // --- pane ------------------------------------------------------------------------------------

  protected onPaneClick(event: MouseEvent): void {
    if (this.suppressNextPaneClick) {
      this.suppressNextPaneClick = false;
      return;
    }
    if (this.connectionEndedOnPane) {
      this.connectionEndedOnPane = false;
      return;
    }
    if (this.store.connection().inProgress) return;
    if (event.target !== this.pane().nativeElement) return;
    this.store.endClickConnect(event);
    this.paneClick.emit(event);
    if (this.elementsSelectable()) this.store.unselectNodesAndEdges();
    this.store.nodesSelectionActive.set(false);
  }

  protected onPaneContextMenu(event: MouseEvent): void {
    const panOnDrag = this.effectivePanOnDrag();
    if (Array.isArray(panOnDrag) && panOnDrag.includes(2)) {
      event.preventDefault();
      return;
    }
    // like React Flow: only a right-click on the empty pane, not one that bubbled up from a node or an edge
    if (event.target !== this.pane().nativeElement) return;
    this.paneContextMenu.emit(event);
  }

  protected onPaneWheel(event: WheelEvent): void {
    if (event.target === this.pane().nativeElement) this.paneScroll.emit(event);
  }

  protected onPanePointerEnter(event: PointerEvent): void {
    if (!this.isSelecting()) this.paneMouseEnter.emit(event);
  }

  protected onPanePointerDown(event: PointerEvent): void {
    this.connectionEndedOnPane = false;
    const pane = this.pane().nativeElement;
    // touch input pans the pane unless the selection key is held
    if (event.pointerType === 'touch' && this.panOnDrag() !== false && !this.store.selectionKeyPressed()) return;
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.target !== pane ||
      !this.elementsSelectable() ||
      !this.store.interactive() ||
      !this.isSelecting()
    ) {
      return;
    }
    pane.setPointerCapture(event.pointerId);
    this.containerBounds = this.host.getBoundingClientRect();
    const position = getEventPosition(event, this.containerBounds);
    this.pointerPosition = position;
    this.selectionStartFlow = pointToRendererPoint(position, this.store.transform());
    this.selectionAdditive = this.store.multiSelectionActive();
    this.selectionInProgress = false;
  }

  protected onPanePointerMove(event: PointerEvent): void {
    const startFlow = this.selectionStartFlow;
    if (!startFlow || !this.containerBounds) {
      if (!this.isSelecting()) this.paneMouseMove.emit(event);
      return;
    }
    const position = getEventPosition(event, this.containerBounds);
    this.pointerPosition = position;

    if (!this.selectionInProgress) {
      const start = rendererPointToPoint(startFlow, this.store.transform());
      // a selection box starts after the pointer moved a bit, so a plain click stays a click
      const required = this.store.selectionKeyPressed() ? 0 : 1;
      if (Math.hypot(position.x - start.x, position.y - start.y) <= required) return;
      if (!this.selectionAdditive) this.store.unselectNodesAndEdges();
      this.selectionInProgress = true;
      this.store.userSelectionActive.set(true);
      this.store.nodesSelectionActive.set(false);
      this.selectionStart.emit(event);
      if (this.autoPanOnSelection()) this.autoPan();
    }
    this.commitSelectionRect(position);
  }

  /** Draws the box from its start (kept in flow coordinates) to the pointer and selects what is inside. */
  private commitSelectionRect(pointer: XYPosition): void {
    const startFlow = this.selectionStartFlow;
    if (!startFlow) return;
    const start = rendererPointToPoint(startFlow, this.store.transform());
    const rect: Rect = {
      x: Math.min(start.x, pointer.x),
      y: Math.min(start.y, pointer.y),
      width: Math.abs(pointer.x - start.x),
      height: Math.abs(pointer.y - start.y),
    };
    this.selectionRect.set(rect);
    this.store.selectInRect(rect, this.selectionAdditive, this.selectionMode() === SelectionMode.Partial);
  }

  private autoPan = (): void => {
    if (!this.selectionStartFlow || !this.containerBounds) return;
    const [x, y] = calcAutoPan(this.pointerPosition, this.containerBounds);
    void this.store.panBy({ x, y }).then((panned) => {
      if (!this.selectionStartFlow) return;
      if (panned && this.selectionInProgress) this.commitSelectionRect(this.pointerPosition);
      this.autoPanId = requestAnimationFrame(this.autoPan);
    });
  };

  private cleanupAutoPan(): void {
    if (this.autoPanId) cancelAnimationFrame(this.autoPanId);
    this.autoPanId = 0;
  }

  protected onPanePointerUp(event: PointerEvent): void {
    if (!this.selectionStartFlow) {
      // the connection is still in progress here: XYHandle ends it on the mouseup that follows
      if (event.target === this.pane().nativeElement && this.store.connection().inProgress) {
        this.connectionEndedOnPane = true;
      }
      return;
    }
    const pane = this.pane().nativeElement;
    if (pane.hasPointerCapture(event.pointerId)) pane.releasePointerCapture(event.pointerId);
    this.cleanupAutoPan();
    this.selectionStartFlow = null;
    this.selectionRect.set(null);
    if (this.selectionInProgress) {
      this.selectionInProgress = false;
      this.store.userSelectionActive.set(false);
      this.suppressNextPaneClick = true;
      this.selectionEnd.emit(event);
      this.store.nodesSelectionActive.set(this.nodes().some((n) => n.selected));
    }
  }

  protected onPanePointerCancel(event: PointerEvent): void {
    this.onPanePointerUp(event);
    this.suppressNextPaneClick = false;
  }
}

/** A flow inside an `ngFlowProvider` uses the provider's store; otherwise it gets its own. */
function flowStoreFactory(): FlowStore {
  const parent = inject(FlowStore, { optional: true, skipSelf: true });
  if (parent?.shared) {
    if (!parent.isAttached) return parent;
    console.warn('[@heshorg/angular-flow] An ngFlowProvider supports one <ng-flow>. This flow uses its own state.');
  }
  return new FlowStore();
}

/** Control on macOS is used for the context menu, so the zoom key is Meta there. */
function defaultZoomActivationKey(): string {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform) ? 'Meta' : 'Control';
}
