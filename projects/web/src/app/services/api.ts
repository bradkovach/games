import { inject, Injectable } from '@angular/core';

import type {
  HostStatus,
  InviteInfo,
  SeatGrant,
} from '../../shared/protocol';

import { AuthService } from './auth';
import { withAuth } from './auth-header';

class UnauthorizedError extends Error {}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly auth = inject(AuthService);

  avatarsTaken(code: string): Promise<{ taken: string[] }> {
    return this.request(
      `/api/join/avatars?code=${encodeURIComponent(code)}`,
    );
  }

  createGame(settings: {
    mode: 'classic' | 'tycoon';
    secretHoldings: boolean;
  }): Promise<{ gameId: string }> {
    return this.asHost('/api/games', {
      body: JSON.stringify(settings),
      method: 'POST',
    });
  }

  hostStatus(gameId: string): Promise<HostStatus> {
    return this.request(`${game(gameId)}/host`);
  }

  invite(gameId: string): Promise<InviteInfo> {
    return this.asHost(
      `/api/games/${encodeURIComponent(gameId)}/invites`,
      {
        method: 'POST',
      },
    );
  }

  join(
    code: string,
    name: string,
    avatar?: string,
  ): Promise<SeatGrant> {
    return this.request('/api/join', {
      body: JSON.stringify({ avatar, code, name }),
      method: 'POST',
    });
  }

  /** Seats the signed-in host on this device. */
  seatHost(
    gameId: string,
    name: string,
    avatar?: string,
  ): Promise<SeatGrant> {
    return this.asHost(`${game(gameId)}/seat`, {
      body: JSON.stringify({ avatar, name }),
      method: 'POST',
    });
  }

  async startGame(gameId: string): Promise<void> {
    await this.asHost(`${game(gameId)}/start`, {
      method: 'POST',
    });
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

const game = (id: string) =>
  `/api/games/${encodeURIComponent(id)}`;
