import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import {
  ActivatedRoute,
  Router,
  RouterLink,
} from '@angular/router';
import {
  HAND_SIZE_DEFAULT,
  HAND_SIZE_MAX,
  HAND_SIZE_MIN,
  WIN_SCORE_DEFAULT,
} from '@bradkovach/engines/game-of-prompts';

import { DeckSummary } from '../../../shared/prompts';
import { GameSummary } from '../../../shared/protocol';
import { pages } from '../../../shared/routes';
import { Api } from '../../services/api';
import { AuthService } from '../../services/auth';
import { SiteTitleStrategy } from '../../services/site-title';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  selector: 'app-prompts-home',
  template: `
    <div class="grid-2">
      <section class="panel">
        <h2>{{ summary()?.title ?? gameSlug() }}</h2>
        @if (summary(); as game) {
          <p>
            {{ game.inGame }} game(s) in progress,
            {{ game.inLobby }} waiting for players.
          </p>
        }
        <h3>Host a game</h3>
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
        @if (loading()) {
          <p class="muted">Loading…</p>
        } @else if (me(); as me) {
          <p>
            Signed in as <strong>{{ me.name }}</strong
            >.
            <button
              type="button"
              class="secondary"
              (click)="logout()"
            >
              Sign out
            </button>
          </p>
          <fieldset>
            <legend>Decks (none selected means all)</legend>
            @for (deck of decks(); track deck.id) {
              <p>
                <label>
                  <input
                    type="checkbox"
                    [checked]="chosen().includes(deck.id)"
                    (change)="toggle(deck.id)"
                  />
                  {{ deck.title }}
                  <span class="muted"
                    >({{ deck.prompts }} prompts,
                    {{ deck.responses }} answers)</span
                  >
                </label>
                @if (deck.attribution.trim().length > 0) {
                  <br /><small class="muted">{{
                    deck.attribution
                  }}</small>
                }
              </p>
            }
          </fieldset>
          <p>
            <label
              >Cards in hand
              <input
                type="number"
                [min]="handMin"
                [max]="handMax"
                [value]="handSize()"
                (input)="
                  handSize.set(+$any($event.target).value)
                "
              />
            </label>
          </p>
          <p>
            <label
              >Points to win
              <input
                type="number"
                min="1"
                max="50"
                [value]="winScore()"
                (input)="
                  winScore.set(+$any($event.target).value)
                "
              />
            </label>
          </p>
          <p>
            <label>
              <input
                type="checkbox"
                [checked]="rando()"
                (change)="rando.set(!rando())"
              />
              Add Rando Cardrissian (a random house player)
            </label>
          </p>
          <p>
            <button
              type="button"
              [disabled]="busy()"
              (click)="create()"
            >
              Create table
            </button>
            @if (admin()) {
              <a [routerLink]="adminUrl()">Manage decks</a>
            }
          </p>
        } @else {
          <p>Hosting requires signing in.</p>
          <button type="button" (click)="login()">
            Sign in
          </button>
        }
      </section>
      <section class="panel">
        <h2>Join a table</h2>
        <p>Scan the host's QR code, or enter the PIN.</p>
        <a routerLink="/join"
          ><button type="button">Enter PIN</button></a
        >
      </section>
    </div>
  `,
})
export class PromptsHomePage implements OnInit {
  // readonly gameSlug = input.required<string>();
  readonly gameSlug = signal('prompts').asReadonly();
  protected readonly admin = signal(false);
  protected readonly busy = signal(false);
  protected readonly chosen = signal<number[]>([]);
  protected readonly decks = signal<DeckSummary[]>([]);
  protected readonly error = signal<null | string>(null);
  protected readonly handMax = HAND_SIZE_MAX;
  protected readonly handMin = HAND_SIZE_MIN;
  protected readonly handSize = signal<number>(
    HAND_SIZE_DEFAULT,
  );
  protected readonly loading = signal(true);
  protected readonly me = inject(AuthService).me;
  protected readonly rando = signal(false);
  protected readonly summary = signal<GameSummary | null>(null);
  protected readonly winScore = signal<number>(
    WIN_SCORE_DEFAULT,
  );
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(SiteTitleStrategy);

  async ngOnInit(): Promise<void> {
    this.error.set(
      this.route.snapshot.queryParamMap.get('error'),
    );
    this.api
      .game(this.gameSlug())
      .then((game) => {
        if (!this.destroyRef.destroyed) {
          this.summary.set(game);
          this.title.setPageTitle(game.title);
        }
      })
      .catch(() => undefined);
    this.api
      .decks()
      .then((decks) => this.decks.set(decks))
      .catch(() => undefined);
    await this.auth.init();
    this.loading.set(false);
    if (this.me()) {
      this.admin.set(await this.api.promptsAdmin());
    }
  }

  protected adminUrl(): string {
    return pages.game.admin({ gameSlug: this.gameSlug() });
  }

  protected async create(): Promise<void> {
    this.busy.set(true);
    try {
      const { tableId, gameSlug } = await this.api.createTable(
        this.gameSlug(),
        {
          deckIds: this.chosen(),
          handSize: this.handSize(),
          rando: this.rando(),
          winScore: this.winScore(),
        },
      );
      await this.router.navigateByUrl(
        pages.game.table({ tableId, gameSlug }),
      );
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async login(): Promise<void> {
    await this.auth.login(
      pages.game({ gameSlug: this.gameSlug() }),
    );
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    this.admin.set(false);
  }

  protected toggle(id: number): void {
    this.chosen.update((ids) =>
      ids.includes(id)
        ? ids.filter((i) => i !== id)
        : [...ids, id],
    );
  }
}
