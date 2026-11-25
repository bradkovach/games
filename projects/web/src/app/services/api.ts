import { inject, Injectable } from '@angular/core';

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

  avatarsTaken(code: string): Promise<{ taken: string[] }> {
    return this.request(
      `${routes.api.join.avatars()}?code=${encodeURIComponent(code)}`,
    );
  }

  /** Creates a table of `gameSlug` with that game's settings. */
  createTable(
    gameSlug: string,
    settings: object,
  ): Promise<{ gameSlug: string; tableId: string }> {
    return this.asHost(routes.api.games.game({ gameSlug }), {
      body: JSON.stringify(settings),
      method: 'POST',
    });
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
      routes.api.games.game.table.host({ gameSlug, tableId }),
    );
  }

  invite(
    gameSlug: string,
    tableId: string,
  ): Promise<InviteInfo> {
    return this.asHost(
      routes.api.games.game.table.invites({ gameSlug, tableId }),
      { method: 'POST' },
    );
  }

  join(
    code: string,
    name: string,
    avatar?: string,
  ): Promise<SeatGrant> {
    return this.request(routes.api.join(), {
      body: JSON.stringify({ avatar, code, name }),
      method: 'POST',
    });
  }

  /** Seats the signed-in host on this device. */
  seatHost(
    gameSlug: string,
    tableId: string,
    name: string,
    avatar?: string,
  ): Promise<SeatGrant> {
    return this.asHost(
      routes.api.games.game.table.seat({ gameSlug, tableId }),
      {
        body: JSON.stringify({ avatar, name }),
        method: 'POST',
      },
    );
  }

  async startGame(
    gameSlug: string,
    tableId: string,
  ): Promise<void> {
    await this.asHost(
      routes.api.games.game.table.start({ gameSlug, tableId }),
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
