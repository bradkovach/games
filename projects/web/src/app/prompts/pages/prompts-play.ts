import type {
  PlayerView,
  PublicView,
} from '@bradkovach/engines/game-of-prompts';

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  type OnInit,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { PromptsTexts } from '../../../shared/prompts';
import { pages } from '../../../shared/routes';
import { ChatPanelComponent } from '../../components/chat-panel/chat-panel';
import { PreferencesPanelComponent } from '../../components/preferences-panel';
import { AnswerBuilderComponent } from '../../components/prompts/answer-builder';
import { PromptTextComponent } from '../../components/prompts/prompt-text';
import { GameClient } from '../../services/game-client';
import { keepScreenAwake } from '../../services/screen-wake';
import { loadSeat } from '../../services/seats';

type PromptsView = (PlayerView | PublicView) & PromptsTexts;

/** Player (`watch` false) and shared-screen views of a prompts table. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnswerBuilderComponent,
    ChatPanelComponent,
    PreferencesPanelComponent,
    PromptTextComponent,
    RouterLink,
  ],
  providers: [GameClient],
  selector: 'app-prompts-play',
  styles: `
    .layout {
      display: grid;
      gap: 1rem;
      grid-template-columns: minmax(0, 2fr) minmax(16rem, 1fr);
    }
    @media (max-width: 800px) {
      .layout {
        grid-template-columns: 1fr;
      }
    }
    .prompt {
      background: #111;
      border-radius: 10px;
      color: #fff;
      font-size: 1.25rem;
      font-weight: 700;
      padding: 1rem 1.25rem;
    }
    .answers {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: repeat(
        auto-fill,
        minmax(16rem, 1fr)
      );
      list-style: none;
      padding: 0;
    }
    .answer {
      background: #fff;
      border: 2px solid transparent;
      border-radius: 8px;
      color: #111;
      padding: 0.75rem;
    }
    .answer.winner {
      border-color: var(--gold);
    }
    .answer.mine {
      outline: 2px solid var(--accent);
    }
    .answer button {
      display: block;
      margin-top: 0.5rem;
    }
    .players {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .players li {
      display: flex;
      gap: 0.5rem;
      justify-content: space-between;
    }
  `,
  template: `
    @if (view(); as view) {
      @if (view.phase === 'lobby') {
        <section class="panel">
          <h2>Waiting for the game to start</h2>
          <a [routerLink]="lobbyUrl()">Back to the lobby</a>
        </section>
      } @else {
        <div class="layout">
          <div>
            <section class="panel">
              <h2>Round {{ view.round }}</h2>
              <div class="prompt">
                <app-prompt-text
                  [text]="promptText()"
                  [answers]="
                    view.phase === 'roundOver' ||
                    view.phase === 'gameOver'
                      ? winningTexts()
                      : []
                  "
                />
              </div>
              <p class="muted">
                {{ nameOf(view.czarId) }} is the judge · pick
                {{ view.pick }}
              </p>
              @if (client.error(); as error) {
                <p class="error">{{ error }}</p>
              }
            </section>

            @switch (view.phase) {
              @case ('playing') {
                <section class="panel">
                  @if (!me()) {
                    <p>
                      Waiting for answers ({{ waitingOn() }}
                      to go).
                    </p>
                  } @else if (me() === view.czarId) {
                    <h3>You are the judge</h3>
                    <p>
                      Waiting for the others ({{ waitingOn() }}
                      to go).
                    </p>
                  } @else if (hasPlayed()) {
                    <p>
                      Answer submitted. Waiting for
                      {{ waitingOn() }}.
                    </p>
                  } @else if (player(); as p) {
                    <h3>Your answer</h3>
                    <app-answer-builder
                      [hand]="p.hand"
                      [pick]="view.pick"
                      [promptText]="promptText()"
                      [texts]="view.texts"
                      [busy]="client.pending()"
                      (answer)="play($event)"
                    />
                  }
                </section>
              }
              @case ('judging') {
                <section class="panel">
                  <h3>
                    {{
                      me() === view.czarId
                        ? 'Pick the best answer'
                        : nameOf(view.czarId) + ' is judging…'
                    }}
                  </h3>
                  <ul class="answers">
                    @for (play of view.plays; track play.index) {
                      <li
                        class="answer"
                        [class.mine]="play.mine"
                      >
                        <app-prompt-text
                          [text]="promptText()"
                          [answers]="textsOf(play.cardIds)"
                        />
                        @if (me() === view.czarId) {
                          <button
                            type="button"
                            [disabled]="client.pending()"
                            (click)="judge(play.index)"
                          >
                            Pick this one
                          </button>
                        }
                      </li>
                    }
                  </ul>
                </section>
              }
              @default {
                <section class="panel">
                  <h3>
                    @if (view.phase === 'gameOver') {
                      Game over — {{ winnerNames() }} won!
                    } @else {
                      Round over
                    }
                  </h3>
                  <ul class="answers">
                    @for (play of view.plays; track play.index) {
                      <li
                        class="answer"
                        [class.winner]="play.winner"
                        [class.mine]="play.mine"
                      >
                        <app-prompt-text
                          [text]="promptText()"
                          [answers]="textsOf(play.cardIds)"
                        />
                        <p class="muted">
                          {{ nameOf(play.playerId)
                          }}{{
                            play.winner ? ' · winner 🏆' : ''
                          }}
                        </p>
                      </li>
                    }
                  </ul>
                  @if (view.phase === 'roundOver' && me()) {
                    <button
                      type="button"
                      [disabled]="client.pending()"
                      (click)="
                        client.send({ type: 'nextRound' })
                      "
                    >
                      Next round
                    </button>
                  }
                </section>
              }
            }
          </div>
          <aside>
            <details class="panel">
              <summary>Preferences</summary>
              <app-preferences-panel [prompts]="true" />
            </details>
            <section class="panel">
              <h3>Scores (first to {{ view.winScore }})</h3>
              <ul class="players">
                @for (p of sorted(); track p.id) {
                  <li>
                    <span>
                      {{ p.name }}
                      {{ p.isCzar ? '⚖️' : '' }}
                      {{
                        view.phase === 'playing' &&
                        p.hasPlayed &&
                        !p.isCzar
                          ? '✓'
                          : ''
                      }}
                      {{ p.id === me() ? '(you)' : '' }}
                    </span>
                    <strong>{{ p.score }}</strong>
                  </li>
                }
              </ul>
              <p class="muted">
                {{ view.responsesLeft }} answers and
                {{ view.promptsLeft }} prompts left
              </p>
            </section>
            <section class="panel">
              <h3>Table talk</h3>
              <app-chat-panel
                [messages]="client.chat()"
                [names]="client.names()"
                [avatars]="client.avatars()"
                [canSend]="!!client.you()"
                [error]="client.chatError()"
                (say)="client.say($event)"
              />
            </section>
          </aside>
        </div>
      }
    } @else if (client.error(); as error) {
      <p class="error page">{{ error }}</p>
    } @else {
      <p class="muted page">Connecting…</p>
    }
  `,
})
export class PromptsPlayPage implements OnInit {
  readonly gameSlug = input.required<string>();
  readonly tableId = input.required<string>();
  readonly watch = input(false);
  protected readonly client = inject(GameClient);
  protected readonly view = computed(
    () => this.client.view() as null | PromptsView,
  );
  protected readonly player = computed(() => {
    const view = this.view();
    return view && 'me' in view ? view : null;
  });
  protected readonly me = computed(() => {
    const view = this.player();
    return view ? view.me : null;
  });
  protected readonly hasPlayed = computed(
    () =>
      this.view()?.players.find((p) => p.id === this.me())
        ?.hasPlayed ?? false,
  );
  protected readonly lobbyUrl = computed(() =>
    pages.game.table({
      tableId: this.tableId(),
      gameSlug: this.gameSlug(),
    }),
  );
  protected readonly promptText = computed(() => {
    const view = this.view();
    return view ? (view.texts[view.promptId] ?? '') : '';
  });
  protected readonly sorted = computed(() =>
    [...(this.view()?.players ?? [])].sort(
      (a, b) => b.score - a.score,
    ),
  );
  protected readonly waitingOn = computed(
    () =>
      this.view()?.players.filter(
        (p) => !p.rando && !p.isCzar && !p.hasPlayed,
      ).length ?? 0,
  );
  protected readonly nameOf = (id: string) =>
    this.client.names().get(id) ??
    this.view()?.players.find((p) => p.id === id)?.name ??
    '';
  protected readonly winnerNames = computed(() =>
    (this.view()?.winnerIds ?? [])
      .map((id) => this.nameOf(id))
      .join(', '),
  );
  protected readonly winningTexts = computed(() => {
    const view = this.view();
    const winner = view?.plays.find((p) => p.winner);
    return winner ? this.textsOf(winner.cardIds) : [];
  });

  private readonly router = inject(Router);

  constructor() {
    keepScreenAwake();
    // Seats are only playable once the host starts; wait in the lobby.
    effect(() => {
      if (this.client.lobby()?.status === 'in_lobby') {
        void this.router.navigateByUrl(this.lobbyUrl(), {
          replaceUrl: true,
        });
      }
    });
  }

  ngOnInit(): void {
    const spectate =
      this.watch() || loadSeat(this.tableId()) === null;
    this.client.connect(
      this.gameSlug(),
      this.tableId(),
      spectate,
    );
  }

  protected judge(playIndex: number): void {
    this.client.send({ type: 'judge', playIndex });
  }

  protected play(cardIds: number[]): void {
    this.client.send({ type: 'play', cardIds });
  }

  protected textsOf(ids: number[]): string[] {
    const texts = this.view()?.texts ?? {};
    return ids.map((id) => texts[id] ?? '');
  }
}
