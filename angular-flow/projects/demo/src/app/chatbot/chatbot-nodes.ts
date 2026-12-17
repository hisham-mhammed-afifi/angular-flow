import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FlowService, HandleComponent, NodeResizerComponent, type Node } from '@heshorg/angular-flow';

export interface ChatButton {
  id: string;
  label: string;
}

export interface ChatNodeData extends Record<string, unknown> {
  text?: string;
  buttons?: ChatButton[];
  condition?: string;
  url?: string;
}

export type ChatNode = Node<ChatNodeData>;

/** Entry point of the conversation. */
@Component({
  selector: 'app-start-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chat-node__header chat-node__header--start">▶ Start</div>
    <div class="chat-node__body">{{ data().text || 'User opens the chat' }}</div>
    <ng-flow-handle type="source" position="right" />
  `,
  host: { class: 'chat-node chat-node--start', '[class.selected]': 'selected()' },
})
export class StartNodeComponent {
  readonly data = input<ChatNodeData>({});
  readonly selected = input(false);
}

/** The bot sends a text message. */
@Component({
  selector: 'app-message-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div class="chat-node__header chat-node__header--message">💬 Send message</div>
    <div class="chat-node__body">{{ data().text || 'Empty message' }}</div>
    <ng-flow-handle type="source" position="right" />
  `,
  host: { class: 'chat-node', '[class.selected]': 'selected()' },
})
export class MessageNodeComponent {
  readonly data = input<ChatNodeData>({});
  readonly selected = input(false);
}

/** The bot asks a question with quick-reply buttons. Every button has its own output handle. */
@Component({
  selector: 'app-question-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div class="chat-node__header chat-node__header--question">❓ Ask question</div>
    <div class="chat-node__body">{{ data().text || 'Empty question' }}</div>
    <div class="chat-node__buttons">
      @for (button of buttons(); track button.id) {
        <div class="chat-node__button">
          {{ button.label }}
          <ng-flow-handle type="source" position="right" [id]="button.id" />
        </div>
      }
      <button type="button" class="chat-node__add nodrag" (click)="addButton()">+ Add button</button>
    </div>
  `,
  host: { class: 'chat-node', '[class.selected]': 'selected()' },
})
export class QuestionNodeComponent {
  readonly id = input('');
  readonly data = input<ChatNodeData>({});
  readonly selected = input(false);

  private readonly flow = inject(FlowService);
  readonly buttons = computed(() => this.data().buttons ?? []);

  addButton(): void {
    const buttons = this.buttons();
    this.flow.updateNodeData(this.id(), {
      buttons: [...buttons, { id: `btn-${Date.now()}`, label: `Option ${buttons.length + 1}` }],
    });
  }
}

/** Branches on a condition: true / false outputs. */
@Component({
  selector: 'app-condition-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div class="chat-node__header chat-node__header--condition">🔀 Condition</div>
    <div class="chat-node__body"><code>{{ data().condition || 'no condition' }}</code></div>
    <div class="chat-node__buttons">
      <div class="chat-node__button chat-node__button--yes">
        True <ng-flow-handle type="source" position="right" id="true" />
      </div>
      <div class="chat-node__button chat-node__button--no">
        False <ng-flow-handle type="source" position="right" id="false" />
      </div>
    </div>
  `,
  host: { class: 'chat-node', '[class.selected]': 'selected()' },
})
export class ConditionNodeComponent {
  readonly data = input<ChatNodeData>({});
  readonly selected = input(false);
}

/** Calls an external API: success / error outputs. */
@Component({
  selector: 'app-api-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div class="chat-node__header chat-node__header--api">⚡ API call</div>
    <div class="chat-node__body"><code>{{ data().url || 'https://…' }}</code></div>
    <div class="chat-node__buttons">
      <div class="chat-node__button chat-node__button--yes">
        Success <ng-flow-handle type="source" position="right" id="success" />
      </div>
      <div class="chat-node__button chat-node__button--no">
        Error <ng-flow-handle type="source" position="right" id="error" />
      </div>
    </div>
  `,
  host: { class: 'chat-node', '[class.selected]': 'selected()' },
})
export class ApiNodeComponent {
  readonly data = input<ChatNodeData>({});
  readonly selected = input(false);
}

/** Hands the conversation over to a human agent. Ends the flow. */
@Component({
  selector: 'app-handoff-node',
  imports: [HandleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-handle type="target" position="left" />
    <div class="chat-node__header chat-node__header--handoff">🧑‍💼 Handoff to agent</div>
    <div class="chat-node__body">{{ data().text || 'Transfer to support team' }}</div>
  `,
  host: { class: 'chat-node', '[class.selected]': 'selected()' },
})
export class HandoffNodeComponent {
  readonly data = input<ChatNodeData>({});
  readonly selected = input(false);
}

/**
 * A reusable block of several steps, e.g. "collect email". The steps are child nodes (`parentId`) that stay inside it
 * (`extent: 'parent'`); the whole block connects to the rest of the conversation through its own handles.
 */
@Component({
  selector: 'app-subdialog-node',
  imports: [HandleComponent, NodeResizerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-flow-node-resizer [isVisible]="selected()" [minWidth]="300" [minHeight]="140" />
    <ng-flow-handle type="target" position="left" />
    <div class="subdialog__title">{{ data().text || 'Sub-dialog' }}</div>
    <ng-flow-handle type="source" position="right" />
  `,
  host: { class: 'chat-node chat-node--subdialog', '[class.selected]': 'selected()' },
})
export class SubDialogNodeComponent {
  readonly data = input<ChatNodeData>({});
  readonly selected = input(false);
}

export const chatNodeTypes = {
  subdialog: SubDialogNodeComponent,
  start: StartNodeComponent,
  message: MessageNodeComponent,
  question: QuestionNodeComponent,
  condition: ConditionNodeComponent,
  api: ApiNodeComponent,
  handoff: HandoffNodeComponent,
};

/** Items of the drag-and-drop palette. */
export const paletteItems: { type: keyof typeof chatNodeTypes; label: string; icon: string; data: ChatNodeData }[] = [
  { type: 'message', label: 'Send message', icon: '💬', data: { text: 'Hello! 👋' } },
  {
    type: 'question',
    label: 'Ask question',
    icon: '❓',
    data: { text: 'What can I help you with?', buttons: [{ id: 'b1', label: 'Option 1' }] },
  },
  { type: 'condition', label: 'Condition', icon: '🔀', data: { condition: 'user.isVip' } },
  { type: 'api', label: 'API call', icon: '⚡', data: { url: 'GET /api/orders' } },
  { type: 'handoff', label: 'Handoff to agent', icon: '🧑‍💼', data: { text: 'Transfer to support team' } },
  { type: 'subdialog', label: 'Collect email (sub-dialog)', icon: '📧', data: { text: '📧 Collect email' } },
];

const nodeTypeLabels: Record<string, string> = {
  start: 'Start',
  message: 'Message block',
  question: 'Question block',
  condition: 'Condition block',
  api: 'API call block',
  handoff: 'Handoff block',
  subdialog: 'Sub-dialog',
};

/** The screen reader name of a block, e.g. "Message block: Hello!". */
export function chatAriaLabel(type: string | undefined, data: ChatNodeData): string {
  const text = data.text ?? data.condition ?? data.url ?? '';
  return `${nodeTypeLabels[type ?? ''] ?? 'Block'}${text ? `: ${text}` : ''}`;
}

/** Gives a block its `ariaLabel` from its type and text. */
export function withAriaLabel<T extends ChatNode>(node: T): T {
  return { ...node, ariaLabel: chatAriaLabel(node.type, node.data) };
}
