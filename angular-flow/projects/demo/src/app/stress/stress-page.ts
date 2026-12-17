import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import {
  BackgroundComponent,
  ControlsComponent,
  FlowComponent,
  MiniMapComponent,
  type Edge,
  type FlowService,
  type Node,
} from '@heshorg/angular-flow';

import { ThemeService } from '../theme.service';
import { runBenchmark, type BenchResult } from './bench';

const COUNTS = [500, 1000, 2000] as const;
let generation = 0;

function generate(count: number): { nodes: Node[]; edges: Edge[] } {
  const gen = generation++;
  const cols = Math.ceil(Math.sqrt(count));
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  for (let i = 0; i < count; i++) {
    const x = i % cols;
    const y = Math.floor(i / cols);
    nodes.push({ id: `g${gen}-${i}`, position: { x: x * 180, y: y * 80 }, data: { label: `Node ${i}` } });
    if (x > 0) edges.push({ id: `e${gen}-${i}`, source: `g${gen}-${i - 1}`, target: `g${gen}-${i}` });
  }
  return { nodes, edges };
}

/** Performance benchmark: many nodes, a live FPS meter and a scripted drag / pan run. */
@Component({
  selector: 'app-stress-page',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow data-testid="flow" [colorMode]="theme.mode()" [(nodes)]="nodes" [(edges)]="edges" [minZoom]="0.05" [onlyRenderVisibleElements]="onlyVisible()" fitView (init)="api = $event">
      <ng-flow-background />
      <ng-flow-controls />
      @if (showMiniMap()) {
        <ng-flow-minimap />
      }
    </ng-flow>
    <div class="stress-panel" data-testid="stress-panel">
      <div class="stress-panel__row">
        @for (c of counts; track c) {
          <button type="button" [class.on]="count() === c" (click)="setCount(c)">{{ c }}</button>
        }
      </div>
      <label><input type="checkbox" [checked]="showMiniMap()" (change)="showMiniMap.set(!showMiniMap())" /> MiniMap</label>
      <label><input type="checkbox" [checked]="onlyVisible()" (change)="onlyVisible.set(!onlyVisible())" /> onlyRenderVisibleElements</label>
      <div class="stress-panel__fps" data-testid="stress-fps">{{ fps() }} fps</div>
      <button type="button" [disabled]="running()" (click)="bench()">{{ running() ? 'Running…' : 'Run benchmark' }}</button>
      @if (results().length) {
        <table>
          @for (r of results(); track r.name) {
            <tr>
              <td>{{ r.name }}</td>
              <td>{{ r.extra ? r.worstFrameMs + ' ms' : r.avgFps + ' fps' }}</td>
              <td>{{ r.extra ? '' : 'p95 ' + r.p95FrameMs + ' ms' }}</td>
            </tr>
          }
        </table>
      }
    </div>
  `,
  styles: `
    :host { display: block; height: 100%; position: relative; }
    .stress-panel { position: absolute; top: 8px; left: 8px; z-index: 10; background: #fff; color: #222; border: 1px solid #ccc; border-radius: 6px; padding: 8px; font: 12px/1.4 system-ui; display: flex; flex-direction: column; gap: 6px; max-width: 320px; }
    .stress-panel__row { display: flex; gap: 4px; }
    .stress-panel button.on { background: #222; color: #fff; }
    .stress-panel__fps { font-size: 20px; font-weight: 600; }
    td { padding: 0 6px 0 0; }
  `,
})
export class StressPage implements OnDestroy {
  protected readonly theme = inject(ThemeService);
  protected readonly counts = COUNTS;
  protected readonly count = signal<number>(1000);
  protected readonly showMiniMap = signal(true);
  protected readonly onlyVisible = signal(false);
  protected readonly fps = signal(0);
  protected readonly running = signal(false);
  protected readonly results = signal<BenchResult[]>([]);
  api!: FlowService;

  private readonly initial = generate(this.count());
  readonly nodes = signal<Node[]>(this.initial.nodes);
  readonly edges = signal<Edge[]>(this.initial.edges);
  private rafId = 0;

  constructor() {
    let frames = 0;
    let start = performance.now();
    const tick = (now: number) => {
      frames++;
      if (now - start >= 1000) {
        this.fps.set(Math.round((frames * 1000) / (now - start)));
        frames = 0;
        start = now;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    (window as unknown as { ngFlowBench: unknown }).ngFlowBench = {
      run: () => this.bench(),
      setCount: (n: number) => this.setCount(n),
      setOnlyVisible: (v: boolean) => this.onlyVisible.set(v),
      selectAll: () => this.nodes.set(this.nodes().map((n) => ({ ...n, selected: true }))),
    };
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  protected setCount(count: number): void {
    this.count.set(count);
    const next = generate(count);
    this.edges.set(next.edges);
    this.nodes.set(next.nodes);
    setTimeout(() => void this.api?.fitView(), 100);
  }

  protected async bench(): Promise<BenchResult[]> {
    this.running.set(true);
    const count = this.count();
    const results = await runBenchmark({
      api: this.api,
      getNodes: () => this.nodes(),
      setNodes: (n) => this.nodes.set(n),
      regenerate: () => {
        const next = generate(count);
        this.edges.set(next.edges);
        return next.nodes;
      },
    });
    this.results.set(results);
    this.running.set(false);
    (window as unknown as { ngFlowBenchResults: unknown }).ngFlowBenchResults = results;
    return results;
  }
}
