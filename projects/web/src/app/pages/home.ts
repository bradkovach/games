import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import type { GameSummary } from '../../shared/protocol';

import { pages } from '../../shared/routes';
import { Api } from '../services/api';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  selector: 'app-home',
  styles: [
    `
      .banner {
        display: flex;
        flex-direction: row;
        padding: 2em;
        border: 1px solid var(--line);

        /* de-linkify the presentation */
        color: inherit;
        text-decoration: inherit;

        /* flex items should be aligned at the bottom of the banner */
        align-items: flex-end;

        border-radius: 5px;
        transition: border-radius 0.3s;
      }

      .banner:hover {
        border-radius: 2em;
      }

      .banner + .banner {
        margin-top: 1em;
      }

      .banner__section {
        flex: 1;
      }

      /** chunky, fun catalog presentation */
      .game {
        /* black to transparent scrim up from bottom */
        background:
          linear-gradient(to top, black, transparent),
          var(--game-background);
        text-shadow: 1px 1px 2px black;
        /* light text on the dark scrim in either theme */
        color: #fff;
        background-size: cover;
        background-position: center;

        /* animate background */
        transition: all 0.3s;
      }
      .game:hover {
        /* pans each screenshot top to bottom; every loop
           (animationiteration) advances to the next one */
        animation: game-pan 4.5s linear infinite;
      }
      @keyframes game-pan {
        0% {
          background-position: center top;
        }

        100% {
          background-position: center bottom;
        }
      }
      @keyframes game-drift {
        0% {
          background-position: left center;
        }

        100% {
          background-position: right center;
        }
      }

      /* Small and touch screens: there is no hover, and the
         wide screenshots are cropped to a tall card, so stack
         the text and drift sideways across the first image. */
      @media (max-width: 40em), (hover: none) {
        .game:hover {
          animation: none;
        }
      }
      @media (max-width: 40em) {
        .banner {
          flex-direction: column;
          align-items: stretch;
          gap: 0.5em;
          padding: 1em;
          min-height: 14em;
          justify-content: flex-end;
        }

        .banner:hover {
          border-radius: 5px;
        }

        .game {
          background-size: auto 100%;
          animation: game-drift 14s ease-in-out infinite
            alternate;
        }

        .game:hover {
          animation: game-drift 14s ease-in-out infinite
            alternate;
        }

        .banner__section {
          flex: 0 0 auto;
        }

        .game__identity h3 {
          margin-top: 2em;
          font-size: 1.5em;
        }

        .game__stats {
          text-align: start;
          font-size: 0.875em;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .game,
        .game:hover {
          animation: none;
          background-position: center;
        }
      }
      .game p {
        margin: 0.5em 0;

        font-weight: normal;
      }

      .game__identity {
        flex: 1;
        font-weight: bold;
      }

      .game__identity h3 {
        margin: 0;
        font-size: 2em;
        margin-top: 3em;
      }

      .game__stats {
        flex: 0 0 auto;
        text-align: end;
      }

      .panel > .panel__section + .panel__section {
        margin-top: 1.5rem;
        border-top: 1px solid var(--line);
        padding-top: 1.5rem;
      }

      .section > * + * {
        margin-top: 1em;
      }

      .section__head > * + * {
        margin-top: 0.5em;
      }
    `,
  ],
  template: `
    <div class="">
      <section class="panel">
        <section class="panel__section section">
          <h2>Join a table</h2>
          <p>Scan the host's QR code, or enter the PIN.</p>
          <a routerLink="/join"
            ><button type="button">Enter PIN</button></a
          >
        </section>
        <section class="panel__section section">
          <div class="section__head">
            <h2 class="">Create a Game</h2>
            <p class="">
              Create a new game. Invite your friends to play with
              a QR code or a PIN.
            </p>
          </div>
          <div class="section__body">
            @let gameArray = games();
            @if (error()) {
              <p class="error">{{ error() }}</p>
            } @else if (gameArray.length === 0) {
              <p>No games yet.</p>
            } @else {
              @for (game of gameArray; track game.slug) {
                <a
                  class="banner game"
                  [routerLink]="url(game.slug)"
                  [style.--game-background]="
                    isHovered(game)
                      ? hoveredGameBackground()
                      : getGameBackground(game)
                  "
                  (mouseenter)="setHovered(game)"
                  (mouseleave)="setHovered(null)"
                  (animationiteration)="nextShot()"
                >
                  <div class="banner__section game__identity">
                    <h3>{{ game.title }}</h3>
                    @if (game.description) {
                      <p>{{ game.description }}</p>
                    }
                    @if (game.screenshots.length > 1) {
                      <!-- Preloads the hover slideshow. -->
                      <div
                        class="visually-hidden"
                        aria-hidden="true"
                      >
                        @for (s of game.screenshots; track s) {
                          <img
                            alt=""
                            fetchpriority="low"
                            [src]="s"
                          />
                        }
                      </div>
                    }
                  </div>
                  <div class="banner__section game__stats">
                    <p>
                      Players {{ game.minPlayers }}-{{
                        game.maxPlayers
                      }}
                      / Game Length: {{ game.duration }}
                    </p>
                    <p>
                      Playing: {{ game.inGame }} / Waiting for
                      others:
                      {{ game.inLobby }}
                    </p>
                  </div>
                </a>
              }
            }
          </div>
        </section>
      </section>
    </div>
  `,
})
export class HomePage implements OnInit {
  #hoveredGame = signal<GameSummary | null>(null);
  /** Advanced by each loop of the hover pan animation. */
  #shot = signal(0);
  hoveredGameBackground = computed(() => {
    const idx = this.#shot();
    const game = this.#hoveredGame();
    const { screenshots } = game ?? {};

    if (screenshots && screenshots.length) {
      return `url(${screenshots[idx % screenshots.length]})`;
    }
    return '#111';
  });

  protected readonly error = signal<null | string>(null);

  protected readonly games = signal<GameSummary[]>([]);

  private readonly api = inject(Api);

  getGameBackground(game: GameSummary) {
    const { screenshots } = game;
    const [first] = screenshots;
    if (first) {
      return `url(${first})`;
    }
    return '#111';
  }

  isHovered(game: GameSummary) {
    return this.#hoveredGame() === game;
  }

  nextShot() {
    this.#shot.update((i) => i + 1);
  }

  async ngOnInit(): Promise<void> {
    try {
      this.games.set(await this.api.games());
    } catch (error) {
      this.error.set((error as Error).message);
    }
  }

  setHovered(game: GameSummary | null) {
    this.#shot.set(0);
    this.#hoveredGame.set(game);
  }

  protected url(gameSlug: string): string {
    return pages.game({ gameSlug });
  }
}
