import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FlowService, injectNodes } from '@heshorg/angular-flow';

import { chatAriaLabel, type ChatNode, type ChatNodeData } from './chatbot-nodes';

/** Edits the selected block. Lives outside `<ng-flow>` and talks to the flow with `FlowService`. */
@Component({
  selector: 'app-chat-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="inspector-title">Inspector</h2>
    @if (selected(); as node) {
      <p class="hint" data-testid="inspector-hint"><b>{{ node.type }}</b> · {{ node.id }}</p>
      @for (field of fields; track field.key) {
        @if (node.data[field.key] !== undefined) {
          <label class="inspector__field">
            {{ field.label }}
            <input [value]="node.data[field.key]" (input)="update(node.id, field.key, $any($event.target).value)" />
          </label>
        }
      }
    } @else {
      <p class="hint" data-testid="inspector-hint">Select a single block to edit it.</p>
    }
  `,
  host: { class: 'inspector-pane', role: 'region', 'aria-labelledby': 'inspector-title' },
})
export class ChatInspector {
  private readonly flow = inject(FlowService);
  private readonly nodes = injectNodes();

  readonly fields: { key: keyof ChatNodeData; label: string }[] = [
    { key: 'text', label: 'Text' },
    { key: 'condition', label: 'Condition' },
    { key: 'url', label: 'URL' },
  ];

  readonly selected = computed(() => {
    const selected = this.nodes().filter((n) => n.selected);
    return selected.length === 1 ? selected[0] : null;
  });

  update(id: string, key: keyof ChatNodeData, value: string): void {
    this.flow.updateNodeData(id, { [key]: value });
    const node = this.flow.getNode(id) as ChatNode | undefined;
    if (node) this.flow.updateNode(id, { ariaLabel: chatAriaLabel(node.type, node.data) });
  }
}
