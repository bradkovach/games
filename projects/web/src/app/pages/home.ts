import {
  ChangeDetectionStrategy,
  Component,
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
  template: `
    <div class="grid-2">
      <section class="panel">
        <h2>Games</h2>
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
        @for (game of games(); track game.slug) {
          <p>
            <a [routerLink]="url(game.slug)"
              ><button type="button">{{ game.title }}</button></a
            >
            <span class="muted">
              {{ game.inGame }} in progress,
              {{ game.inLobby }} waiting
            </span>
          </p>
        } @empty {
          <p class="muted">No games available.</p>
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
export class HomePage implements OnInit {
  protected readonly error = signal<null | string>(null);
  protected readonly games = signal<GameSummary[]>([]);
  private readonly api = inject(Api);

  async ngOnInit(): Promise<void> {
    try {
      this.games.set(await this.api.games());
    } catch (error) {
      this.error.set((error as Error).message);
    }
  }

  protected url(gameSlug: string): string {
    return pages.game({ gameSlug });
  }
}
