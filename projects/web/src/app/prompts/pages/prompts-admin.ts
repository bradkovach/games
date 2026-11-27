import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type {
  DeckCard,
  DeckSummary,
} from '../../../shared/prompts';

import { pages } from '../../../shared/routes';
import { Api } from '../../services/api';
import { AuthService } from '../../services/auth';

const lines = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Deck management for signed-in admins (`PROMPTS_ADMINS`). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  selector: 'app-prompts-admin',
  template: `
    <section class="panel">
      <h2>Decks</h2>
      <p><a [routerLink]="homeUrl()">Back</a></p>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      @if (!me()) {
        <p>Sign in to manage decks.</p>
        <button type="button" (click)="login()">Sign in</button>
      } @else if (!admin()) {
        <p class="error">You are not a deck administrator.</p>
      } @else {
        <ul>
          @for (deck of decks(); track deck.id) {
            <li>
              <button
                type="button"
                class="secondary"
                (click)="open(deck)"
              >
                {{ deck.title }}
              </button>
              <span class="muted">
                {{ deck.prompts }} prompts,
                {{ deck.responses }} answers
              </span>
            </li>
          }
        </ul>
      }
    </section>
    @if (admin()) {
      @if (selected(); as deck) {
        <section class="panel">
          <h3>{{ deck.title }}</h3>
          <p>
            <label
              >Attribution (blank hides it)
              <input
                #attribution
                [value]="deck.attribution"
                (change)="
                  saveAttribution(deck, attribution.value)
                "
              />
            </label>
          </p>
          <p>
            <label
              >Add prompts (one per line; use {{ '{0}' }},
              {{ '{1}' }} for blanks)
              <textarea #prompts rows="4"></textarea>
            </label>
            <button
              type="button"
              (click)="add(deck, 'prompt', prompts)"
            >
              Add prompts
            </button>
          </p>
          <p>
            <label
              >Add answers (one per line)
              <textarea #responses rows="4"></textarea>
            </label>
            <button
              type="button"
              (click)="add(deck, 'response', responses)"
            >
              Add answers
            </button>
          </p>
          <h4>Cards</h4>
          <ul>
            @for (card of cards(); track card.id) {
              <li>
                <span [class.muted]="card.retired">
                  {{ card.type === 'prompt' ? '⬛' : '⬜' }}
                  {{ card.text }}
                </span>
                <button
                  type="button"
                  class="secondary"
                  (click)="retire(card)"
                >
                  {{ card.retired ? 'Restore' : 'Retire' }}
                </button>
              </li>
            }
          </ul>
        </section>
      }
      <section class="panel">
        <h3>New deck</h3>
        <p>
          <label>Title <input #title maxlength="80" /> </label>
        </p>
        <p>
          <label
            >Attribution (optional)
            <input #credit maxlength="500" />
          </label>
        </p>
        <button
          type="button"
          [disabled]="!title.value.trim()"
          (click)="create(title, credit)"
        >
          Create deck
        </button>
      </section>
    }
  `,
})
export class PromptsAdminPage implements OnInit {
  readonly gameSlug = input.required<string>();
  protected readonly admin = signal(false);
  protected readonly cards = signal<DeckCard[]>([]);
  protected readonly decks = signal<DeckSummary[]>([]);
  protected readonly error = signal<null | string>(null);
  protected readonly me = inject(AuthService).me;
  protected readonly selected = signal<DeckSummary | null>(null);
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);

  async ngOnInit(): Promise<void> {
    await this.auth.init();
    if (this.me()) {
      this.admin.set(await this.api.promptsAdmin());
    }
    if (this.admin()) {
      await this.refresh();
    }
  }

  protected async add(
    deck: DeckSummary,
    type: DeckCard['type'],
    box: HTMLTextAreaElement,
  ): Promise<void> {
    const texts = lines(box.value);
    if (texts.length === 0) {
      return;
    }
    await this.guard(async () => {
      await this.api.addCards(deck.id, type, texts);
      box.value = '';
      await this.refresh(deck.id);
    });
  }

  protected async create(
    title: HTMLInputElement,
    credit: HTMLInputElement,
  ): Promise<void> {
    await this.guard(async () => {
      await this.api.createDeck({
        attribution: credit.value,
        prompts: [],
        responses: [],
        title: title.value,
      });
      title.value = '';
      credit.value = '';
      await this.refresh();
    });
  }

  protected homeUrl(): string {
    return pages.game({ gameSlug: this.gameSlug() });
  }

  protected async login(): Promise<void> {
    await this.auth.login(
      pages.game.admin({ gameSlug: this.gameSlug() }),
    );
  }

  protected async open(deck: DeckSummary): Promise<void> {
    await this.guard(async () => {
      this.selected.set(deck);
      this.cards.set(await this.api.deckCards(deck.id));
    });
  }

  protected async retire(card: DeckCard): Promise<void> {
    await this.guard(async () => {
      await this.api.retireCard(card.id, !card.retired);
      const deck = this.selected();
      if (deck) {
        await this.refresh(deck.id);
      }
    });
  }

  protected async saveAttribution(
    deck: DeckSummary,
    attribution: string,
  ): Promise<void> {
    await this.guard(async () => {
      await this.api.patchDeck(deck.id, { attribution });
      await this.refresh(deck.id);
    });
  }

  private async guard(run: () => Promise<void>): Promise<void> {
    this.error.set(null);
    try {
      await run();
    } catch (error) {
      this.error.set((error as Error).message);
    }
  }

  private async refresh(openId?: number): Promise<void> {
    const decks = await this.api.decks();
    this.decks.set(decks);
    const deck = decks.find((d) => d.id === openId) ?? null;
    if (openId !== undefined) {
      this.selected.set(deck);
      this.cards.set(
        deck ? await this.api.deckCards(deck.id) : [],
      );
    }
  }
}
