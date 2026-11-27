import {
  CdkDrag,
  type CdkDragDrop,
  CdkDropList,
  CdkDropListGroup,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { PreferencesService } from '../../services/preferences';
import { PromptTextComponent } from './prompt-text';

/** A slot's index, or `TRAY`. */
type Target = number;
const TRAY = -1;

/**
 * Fills a prompt's blanks from the player's hand: drag cards from
 * the tray into slots (or tap them), or use the dropdowns.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    PromptTextComponent,
  ],
  selector: 'app-answer-builder',
  styles: `
    .preview {
      background: #111;
      border-radius: 8px;
      color: #fff;
      font-weight: 700;
      margin: 0.5rem 0;
      padding: 0.75rem 1rem;
    }
    .slots {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .slot {
      align-items: stretch;
      border: 2px dashed var(--line);
      border-radius: 8px;
      display: flex;
      flex: 1 1 10rem;
      flex-direction: column;
      min-height: 7rem;
      padding: 0.25rem;
    }
    .slot > span {
      color: var(--muted);
      font-size: 0.8rem;
    }
    .tray {
      display: flex;
      gap: 0.5rem;
      min-height: 7.5rem;
      overflow-x: auto;
      padding: 0.5rem 0.25rem;
      scroll-snap-type: x proximity;
    }
    .card {
      background: #fff;
      border: 1px solid #94a3b8;
      border-radius: 8px;
      color: #111;
      cursor: grab;
      flex: 0 0 9rem;
      font: inherit;
      font-weight: 600;
      min-height: 6rem;
      padding: 0.5rem;
      scroll-snap-align: start;
      text-align: left;
    }
    .slot .card {
      flex: 1;
    }
    .cdk-drag-preview {
      box-shadow: 0 6px 16px rgb(0 0 0 / 35%);
      color: #111;
    }
    .cdk-drag-placeholder {
      opacity: 0.3;
    }
    .cdk-drop-list-dragging .card:not(.cdk-drag-placeholder) {
      transition: transform 200ms;
    }
    label.pick {
      display: block;
      margin-bottom: 0.5rem;
    }
    select {
      max-width: 100%;
      width: 100%;
    }
  `,
  template: `
    <div class="preview" aria-live="polite">
      <app-prompt-text
        [text]="promptText()"
        [answers]="answerTexts()"
      />
    </div>
    <p>
      <label>
        <input
          type="checkbox"
          [checked]="prefs.accessibleSlots()"
          (change)="
            prefs.accessibleSlots.set(!prefs.accessibleSlots())
          "
        />
        Choose with dropdowns instead of dragging
      </label>
    </p>
    @if (prefs.accessibleSlots()) {
      @for (slot of slots(); track $index; let i = $index) {
        <label class="pick">
          Card for blank {{ i + 1 }}
          <select
            [value]="slot === null ? '' : slot"
            (change)="choose(i, $any($event.target).value)"
          >
            <option value="">Choose a card…</option>
            @for (id of hand(); track id) {
              <option
                [value]="id"
                [selected]="slot === id"
                [disabled]="slot !== id && slots().includes(id)"
              >
                {{ texts()[id] }}
              </option>
            }
          </select>
        </label>
      }
    } @else {
      <div cdkDropListGroup>
        <div class="slots">
          @for (slot of slots(); track $index; let i = $index) {
            <div
              class="slot"
              cdkDropList
              [cdkDropListData]="i"
              [cdkDropListSortingDisabled]="true"
              (cdkDropListDropped)="drop($event)"
            >
              <span>Blank {{ i + 1 }}</span>
              @if (slot !== null) {
                <button
                  type="button"
                  class="card"
                  cdkDrag
                  [cdkDragData]="slot"
                  [cdkDragStartDelay]="{ mouse: 0, touch: 120 }"
                  (click)="release(slot)"
                >
                  {{ texts()[slot] }}
                </button>
              }
            </div>
          }
        </div>
        <h4>Your hand</h4>
        <div
          class="tray"
          cdkDropList
          cdkDropListOrientation="horizontal"
          [cdkDropListData]="tray_"
          (cdkDropListDropped)="drop($event)"
        >
          @for (id of tray(); track id) {
            <button
              type="button"
              class="card"
              cdkDrag
              [cdkDragData]="id"
              [cdkDragStartDelay]="{ mouse: 0, touch: 120 }"
              (click)="assign(id)"
            >
              {{ texts()[id] }}
            </button>
          }
        </div>
      </div>
    }
    <p>
      <button
        type="button"
        [disabled]="!complete() || busy()"
        (click)="submit()"
      >
        Play {{ slots().length === 1 ? 'card' : 'cards' }}
      </button>
    </p>
  `,
})
export class AnswerBuilderComponent {
  readonly answer = output<number[]>();
  readonly busy = input(false);
  readonly hand = input.required<number[]>();
  readonly pick = input.required<number>();
  readonly promptText = input.required<string>();
  readonly texts = input.required<Record<number, string>>();
  protected readonly slots = signal<(null | number)[]>([]);
  protected readonly answerTexts = computed(() =>
    this.slots().map((id) =>
      id === null ? '____' : (this.texts()[id] ?? ''),
    ),
  );
  protected readonly complete = computed(() =>
    this.slots().every((id) => id !== null),
  );
  protected readonly order = signal<number[]>([]);
  protected readonly prefs = inject(PreferencesService);
  protected readonly tray = computed(() =>
    this.order().filter((id) => !this.slots().includes(id)),
  );
  protected readonly tray_ = TRAY;

  constructor() {
    // Keeps the player's ordering and picks across hand refills.
    effect(() => {
      const hand = this.hand();
      const pick = this.pick();
      untracked(() => {
        const slots = this.slots();
        const kept =
          slots.length === pick
            ? slots.map((id) =>
                id !== null && hand.includes(id) ? id : null,
              )
            : Array.from({ length: pick }, () => null);
        const known = this.order().filter((id) =>
          hand.includes(id),
        );
        const fresh = hand.filter((id) => !known.includes(id));
        this.slots.set(kept);
        this.order.set([...known, ...fresh]);
      });
    });
  }

  protected assign(id: number): void {
    const slots = [...this.slots()];
    const free = slots.indexOf(null);
    if (free < 0) {
      return;
    }
    slots[free] = id;
    this.slots.set(slots);
  }

  protected choose(index: number, value: string): void {
    const slots = [...this.slots()];
    slots[index] = value === '' ? null : Number(value);
    this.slots.set(slots);
  }

  protected drop(
    event: CdkDragDrop<Target, Target, number>,
  ): void {
    const card = event.item.data;
    const to = event.container.data;
    const slots = [...this.slots()];
    let tray = this.tray().filter((id) => id !== card);
    const from = slots.indexOf(card);
    if (from >= 0) {
      slots[from] = null;
    }
    if (to === TRAY) {
      tray.splice(event.currentIndex, 0, card);
    } else {
      const occupant = slots[to];
      slots[to] = card;
      if (occupant !== null) {
        if (from >= 0) {
          slots[from] = occupant;
        } else {
          tray.splice(event.previousIndex, 0, occupant);
        }
      }
    }
    tray = tray.filter((id) => !slots.includes(id));
    this.slots.set(slots);
    this.order.set([
      ...tray,
      ...slots.filter((id): id is number => id !== null),
    ]);
  }

  protected release(id: number): void {
    this.slots.update((slots) =>
      slots.map((s) => (s === id ? null : s)),
    );
  }

  protected submit(): void {
    this.answer.emit(this.slots() as number[]);
  }
}
