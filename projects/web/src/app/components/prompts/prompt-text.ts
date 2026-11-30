import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { renderPrompt } from '@bradkovach/engines/game-of-prompts';

/** A prompt with its answers interpolated and underlined. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-prompt-text',
  styles: `
    :host {
      white-space: pre-line;
    }
    u {
      font-weight: 700;
      text-decoration-thickness: 2px;
      text-underline-offset: 3px;
    }
  `,
  template: `@for (s of segments(); track $index) {
    @if (s.answer) {
      <u>{{ s.text }}</u>
    } @else {
      {{ s.text }}
    }
  }`,
})
export class PromptTextComponent {
  readonly answers = input<readonly string[]>([]);
  readonly text = input.required<string>();
  protected readonly segments = computed(() =>
    renderPrompt(this.text(), this.answers()),
  );
}
