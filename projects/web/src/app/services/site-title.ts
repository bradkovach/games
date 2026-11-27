import { inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import {
  RouterStateSnapshot,
  TitleStrategy,
} from '@angular/router';

import { name } from '../../../../../package.json';

@Injectable({ providedIn: 'root' })
export class SiteTitleStrategy extends TitleStrategy {
  readonly siteTitle = signal(name);
  private pageTitle: string | undefined;
  private readonly title = inject(Title);

  setPageTitle(pageTitle?: string): void {
    this.pageTitle = pageTitle;
    this.refresh();
  }

  setSiteTitle(siteTitle: string): void {
    this.siteTitle.set(siteTitle);
    this.refresh();
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.setPageTitle(this.buildTitle(snapshot));
  }

  private refresh(): void {
    this.title.setTitle(
      this.pageTitle
        ? `${this.pageTitle} · ${this.siteTitle()}`
        : this.siteTitle(),
    );
  }
}
