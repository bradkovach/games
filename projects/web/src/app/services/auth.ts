import { isPlatformBrowser } from '@angular/common';
import {
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { OAuthService } from 'angular-oauth2-oidc';
import { JwksValidationHandler } from 'angular-oauth2-oidc-jwks';

import type { Me } from '../../shared/protocol';

/**
 * Cookie-free host sign-in: the browser is a public OIDC client
 * (code + PKCE) of Dex. Tokens live in localStorage; the server
 * verifies the ID token we send as a Bearer credential.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  /** The signed-in host, or null. Valid once `init()` resolves. */
  readonly me = signal<Me | null>(null);
  private readonly browser = isPlatformBrowser(
    inject(PLATFORM_ID),
  );
  private readonly oauth = inject(OAuthService);
  private started: Promise<void> | undefined;

  /** The ID token to send to the API, if still valid. */
  idToken(): null | string {
    return this.oauth.hasValidIdToken()
      ? this.oauth.getIdToken()
      : null;
  }

  /** Configures the client and finishes a login redirect, once. */
  init(): Promise<void> {
    this.started ??= this.start();
    return this.started;
  }

  /** Redirects to Dex, then back to `returnTo`. */
  async login(returnTo = '/'): Promise<void> {
    await this.init();
    this.oauth.initLoginFlow(returnTo);
  }

  async logout(): Promise<void> {
    await this.init();
    this.oauth.logOut(true);
    this.me.set(null);
  }

  /** Where to go after a login redirect completes. */
  returnTo(): string {
    const state = this.oauth.state ?? '';
    return state.startsWith('/') && !state.startsWith('//')
      ? state
      : '/';
  }

  private async start(): Promise<void> {
    if (!this.browser) {
      return;
    }
    const response = await fetch('/api/config');
    if (!response.ok) {
      return;
    }
    const config = (await response.json()) as {
      clientId: string;
      issuer: string;
    };
    this.oauth.configure({
      responseType: 'code',
      clientId: config.clientId,
      issuer: config.issuer,
      redirectUri: `${location.origin}/auth/callback`,
      requireHttps: config.issuer.startsWith('https:'),
      scope: 'openid profile email offline_access',
      showDebugInformation: false,
    });
    this.oauth.setStorage(localStorage);
    this.oauth.tokenValidationHandler =
      new JwksValidationHandler();
    this.oauth.events.subscribe(() => this.sync());
    try {
      await this.oauth.loadDiscoveryDocumentAndTryLogin();
    } catch (error) {
      // Public pages must still work when the issuer is
      // unreachable or misconfigured; hosts just can't sign in.
      console.error('OIDC sign-in unavailable:', error);
      this.sync();
      return;
    }
    this.oauth.setupAutomaticSilentRefresh();
    this.sync();
  }

  private sync(): void {
    if (!this.oauth.hasValidIdToken()) {
      this.me.set(null);
      return;
    }
    const claims = this.oauth.getIdentityClaims() as {
      name?: string;
      email?: string;
      sub: string;
    };
    this.me.set({
      id: claims.sub,
      name: claims.name ?? claims.email ?? 'Host',
      email: claims.email,
    });
  }
}
