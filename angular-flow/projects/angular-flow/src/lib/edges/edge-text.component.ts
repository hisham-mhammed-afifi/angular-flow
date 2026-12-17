import {
  ChangeDetectionStrategy,
  Component,
  afterRenderEffect,
  computed,
  signal,
  viewChild,
  input,
  type ElementRef,
} from '@angular/core';

/**
 * SVG text with an optional background, centered on a point. Port of React Flow's `<EdgeText>` for
 * custom edges that draw their label inside the edge's `<svg>`:
 *
 * ```html
 * <svg:g ng-flow-edge-text [x]="labelX()" [y]="labelY()" label="Hello" />
 * ```
 */
@Component({
  selector: 'svg:g[ng-flow-edge-text]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (label()) {
      <svg:g
        class="xy-flow__edge-textwrapper"
        [attr.transform]="'translate(' + (x() - bbox().width / 2) + ' ' + (y() - bbox().height / 2) + ')'"
        [attr.visibility]="bbox().width ? 'visible' : 'hidden'"
      >
        @if (labelShowBg()) {
          <svg:rect
            class="xy-flow__edge-textbg"
            [attr.width]="bbox().width + 2 * labelBgPadding()[0]"
            [attr.height]="bbox().height + 2 * labelBgPadding()[1]"
            [attr.x]="-labelBgPadding()[0]"
            [attr.y]="-labelBgPadding()[1]"
            [attr.rx]="labelBgBorderRadius()"
            [attr.ry]="labelBgBorderRadius()"
            [style]="labelBgStyle() ?? null"
          />
        }
        <svg:text #text class="xy-flow__edge-text" [attr.y]="bbox().height / 2" dy="0.3em" [style]="labelStyle() ?? null">
          {{ label() }}
        </svg:text>
        <ng-content />
      </svg:g>
    }
  `,
})
export class EdgeTextComponent {
  readonly x = input(0);
  readonly y = input(0);
  readonly label = input<string>();
  readonly labelStyle = input<Record<string, string | number>>();
  readonly labelShowBg = input(true);
  readonly labelBgStyle = input<Record<string, string | number>>();
  readonly labelBgPadding = input<[number, number]>([2, 4]);
  readonly labelBgBorderRadius = input(2);

  private readonly text = viewChild<ElementRef<SVGTextElement>>('text');
  protected readonly bbox = signal({ x: 1, y: 0, width: 0, height: 0 });

  constructor() {
    afterRenderEffect(() => {
      this.label();
      const element = this.text()?.nativeElement;
      if (!element?.getBBox) return;
      const box = element.getBBox();
      const current = this.bbox();
      if (box.width !== current.width || box.height !== current.height) {
        this.bbox.set({ x: box.x, y: box.y, width: box.width, height: box.height });
      }
    });
  }
}
