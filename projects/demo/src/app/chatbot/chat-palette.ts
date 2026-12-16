import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FlowService, injectNodes } from '@hesh/angular-flow';

import { paletteItems, type ChatNode } from './chatbot-nodes';

export const DND_TYPE = 'application/x-chatbot-node';

/** Creates a node from a palette item at a flow position. */
export function createChatNode(type: string, position: { x: number; y: number }): ChatNode | null {
  const item = paletteItems.find((p) => p.type === type);
  if (!item) return null;
  return {
    id: `${type}-${crypto.randomUUID().slice(0, 8)}`,
    type: item.type,
    position,
    data: structuredClone(item.data),
  };
}

/**
 * The palette lives outside `<ng-flow>`. It reaches the flow through `FlowService`, which the page provides
 * with `ngFlowProvider`: no `viewChild` needed.
 */
@Component({
  selector: 'app-chat-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Chatbot builder</h2>
    <p class="hint">Drag a block onto the canvas, or click it to add it in the middle.</p>
    @for (item of items; track item.type) {
      <div class="palette__item" draggable="true" (dragstart)="onDragStart($event, item.type)" (click)="add(item.type)">
        <span>{{ item.icon }}</span> {{ item.label }}
      </div>
    }
    <p class="hint palette__count">{{ nodes().length }} blocks on the canvas</p>
    <div class="hint">
      <p><b>Connect:</b> drag from a dot to another dot.</p>
      <p><b>Reconnect:</b> drag the end of a link to another dot. Drop it on the canvas to delete it.</p>
      <p><b>New block:</b> drop a link on the empty canvas.</p>
      <p><b>Click to connect:</b> click a dot, then another.</p>
      <p><b>Select many:</b> Shift + drag on the canvas, then drag the box.</p>
      <p><b>Pan:</b> hold Space and drag.</p>
      <p><b>Delete:</b> select, then Backspace / Delete.</p>
    </div>
  `,
  host: { class: 'palette' },
})
export class ChatPalette {
  private readonly flow = inject(FlowService);
  readonly nodes = injectNodes();
  readonly items = paletteItems;

  onDragStart(event: DragEvent, type: string): void {
    event.dataTransfer?.setData(DND_TYPE, type);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  /** Adds a block in the middle of what the canvas shows. */
  add(type: string): void {
    const zoom = this.flow.getViewport().zoom;
    // the canvas fills the window between the palette (230px) and the inspector (260px)
    const center = this.flow.screenToFlowPosition({ x: 230 + (window.innerWidth - 490) / 2, y: window.innerHeight / 2 });
    const node = createChatNode(type, { x: center.x - 110 / zoom, y: center.y - 40 / zoom });
    if (node) this.flow.addNodes(node);
  }
}
