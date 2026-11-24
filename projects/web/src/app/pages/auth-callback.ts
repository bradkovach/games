import {
  ChangeDetectionStrategy,
  Component,
  inject,
  type OnInit,
} from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../services/auth';

/** Finishes the Dex redirect, then returns to where login began. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-auth-callback',
  template: `<p class="muted">Signing in…</p>`,
})
export class AuthCallbackPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  async ngOnInit(): Promise<void> {
    await this.auth.init();
    await this.router.navigateByUrl(
      this.auth.me()
        ? this.auth.returnTo()
        : '/?error=Login%20failed',
      { replaceUrl: true },
    );
  }
}
