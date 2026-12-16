import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FlowService, injectNodes } from '@hesh/angular-flow';

import type { Edge } from '@hesh/angular-flow';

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

/** A group of nodes and the edges between them, ready to add to the flow. */
export interface ChatBlock {
  nodes: ChatNode[];
  edges: Edge[];
}

/**
 * Creates the block of a palette item. Most are a single node; the "collect email" sub-dialog is a group with three
 * child nodes and the links between them.
 */
export function createChatBlock(type: string, position: { x: number; y: number }): ChatBlock | null {
  if (type !== 'subdialog') {
    const node = createChatNode(type, position);
    return node ? { nodes: [node], edges: [] } : null;
  }
  const uid = crypto.randomUUID().slice(0, 8);
  const group = `subdialog-${uid}`;
  const child = (suffix: string, type: string, x: number, y: number, data: ChatNode['data']): ChatNode => ({
    id: `${group}-${suffix}`,
    type,
    parentId: group,
    extent: 'parent',
    position: { x, y },
    data,
  });
  return {
    nodes: [
      {
        id: group,
        type: 'subdialog',
        position,
        width: 780,
        height: 230,
        data: { text: '📧 Collect email' },
      },
      child('ask', 'message', 20, 50, { text: 'What is your email address?' }),
      child('check', 'condition', 280, 40, { condition: 'isValidEmail(answer)' }),
      child('thanks', 'message', 540, 50, { text: 'Thanks, we will write to you!' }),
    ],
    edges: [
      { id: `e-${group}-1`, source: `${group}-ask`, target: `${group}-check` },
      { id: `e-${group}-2`, source: `${group}-check`, sourceHandle: 'true', target: `${group}-thanks` },
    ],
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

  private addBlock({ nodes, edges }: ChatBlock): void {
    // parents first, so they render below their children
    this.flow.addNodes(nodes);
    if (edges.length) this.flow.addEdges(edges);
  }

  onDragStart(event: DragEvent, type: string): void {
    event.dataTransfer?.setData(DND_TYPE, type);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  /** Adds a block in the middle of what the canvas shows. */
  add(type: string): void {
    const zoom = this.flow.getViewport().zoom;
    // the canvas fills the window between the palette (230px) and the inspector (260px)
    const center = this.flow.screenToFlowPosition({ x: 230 + (window.innerWidth - 490) / 2, y: window.innerHeight / 2 });
    const block = createChatBlock(type, { x: center.x - 110 / zoom, y: center.y - 40 / zoom });
    if (block) this.addBlock(block);
  }
}
