import { inject, Injectable } from '@angular/core';

import type {
  DeckCard,
  DeckSummary,
} from '../../shared/prompts';
import type {
  GameSummary,
  HostStatus,
  InviteInfo,
  SeatGrant,
} from '../../shared/protocol';

import { routes } from '../../shared/routes';
import { AuthService } from './auth';
import { withAuth } from './auth-header';

class UnauthorizedError extends Error {}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly auth = inject(AuthService);

  async addCards(
    deckId: number,
    type: DeckCard['type'],
    texts: string[],
  ): Promise<void> {
    await this.asHost(
      routes.api.prompts.decks.deck.cards({
        id: String(deckId),
      }),
      { body: JSON.stringify({ type, texts }), method: 'POST' },
    );
  }

  avatarsTaken(code: string): Promise<{ taken: string[] }> {
    return this.request(
      `${routes.api.join.avatars()}?code=${encodeURIComponent(code)}`,
    );
  }

  async createDeck(deck: {
    title: string;
    attribution: string;
    prompts: string[];
    responses: string[];
  }): Promise<void> {
    await this.asHost(routes.api.prompts.decks(), {
      body: JSON.stringify(deck),
      method: 'POST',
    });
  }

  /** Creates a table of `gameSlug` with that game's settings. */
  createTable(
    gameSlug: string,
    settings: object,
  ): Promise<{ tableId: string; gameSlug: string }> {
    return this.asHost(routes.api.games.game({ gameSlug }), {
      body: JSON.stringify(settings),
      method: 'POST',
    });
  }

  async deckCards(deckId: number): Promise<DeckCard[]> {
    const { cards } = await this.asHost<{ cards: DeckCard[] }>(
      routes.api.prompts.decks.deck.cards({
        id: String(deckId),
      }),
    );
    return cards;
  }

  async decks(): Promise<DeckSummary[]> {
    const { decks } = await this.request<{
      decks: DeckSummary[];
    }>(routes.api.prompts.decks());
    return decks;
  }

  game(gameSlug: string): Promise<GameSummary> {
    return this.request(routes.api.games.game({ gameSlug }));
  }

  games(): Promise<GameSummary[]> {
    return this.request(routes.api.games());
  }

  hostStatus(
    gameSlug: string,
    tableId: string,
  ): Promise<HostStatus> {
    return this.request(
      routes.api.games.game.table.host({ tableId, gameSlug }),
    );
  }

  invite(
    gameSlug: string,
    tableId: string,
  ): Promise<InviteInfo> {
    return this.asHost(
      routes.api.games.game.table.invites({ tableId, gameSlug }),
      { method: 'POST' },
    );
  }

  join(
    code: string,
    name: string,
    avatar?: string,
  ): Promise<SeatGrant> {
    return this.request(routes.api.join(), {
      body: JSON.stringify({ name, avatar, code }),
      method: 'POST',
    });
  }

  async patchDeck(
    id: number,
    patch: { title?: string; attribution?: string },
  ): Promise<void> {
    await this.asHost(
      routes.api.prompts.decks.deck({ id: String(id) }),
      { body: JSON.stringify(patch), method: 'PATCH' },
    );
  }

  /** Seats the signed-in host on this device. */
  async promptsAdmin(): Promise<boolean> {
    try {
      const { admin } = await this.request<{ admin: boolean }>(
        routes.api.prompts.me(),
      );
      return admin;
    } catch {
      return false;
    }
  }

  async retireCard(id: number, retired: boolean): Promise<void> {
    await this.asHost(
      routes.api.prompts.card({ id: String(id) }),
      { body: JSON.stringify({ retired }), method: 'PATCH' },
    );
  }

  seatHost(
    gameSlug: string,
    tableId: string,
    name: string,
    avatar?: string,
  ): Promise<SeatGrant> {
    return this.asHost(
      routes.api.games.game.table.seat({ tableId, gameSlug }),
      {
        body: JSON.stringify({ name, avatar }),
        method: 'POST',
      },
    );
  }

  async startGame(
    gameSlug: string,
    tableId: string,
  ): Promise<void> {
    await this.asHost(
      routes.api.games.game.table.start({ tableId, gameSlug }),
      { method: 'POST' },
    );
  }

  /** Host-only call: signs in when the server says we aren't. */
  private async asHost<T>(
    url: string,
    init?: RequestInit,
  ): Promise<T> {
    try {
      return await this.request<T>(url, init);
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        await this.auth.login(
          location.pathname + location.search,
        );
      }
      throw error;
    }
  }

  private async request<T>(
    url: string,
    init?: RequestInit,
  ): Promise<T> {
    await this.auth.init();
    const response = await fetch(
      url,
      withAuth(init, this.auth.idToken()),
    );
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message =
        (body as { error?: string }).error ??
        response.statusText;
      throw response.status === 401
        ? new UnauthorizedError(message)
        : new Error(message);
    }
    return body as T;
  }
}
