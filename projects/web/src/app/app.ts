import { HttpClient } from '@angular/common/http';
import {
  Component,
  computed,
  ErrorHandler,
  inject,
  OnInit,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  type ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';

import { routes } from '../shared/routes';
import { PreferencesService } from './services/preferences';
import { SiteTitleStrategy } from './services/site-title';
import {
  type ThemePreference,
  ThemeService,
} from './services/theme';

@Component({
  imports: [RouterLink, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  private readonly routeData = routeData();
  /** Routes with `data.frame` fill the viewport without scrolling. */
  protected readonly frame = computed(
    () => this.routeData()['frame'] === true,
  );
  protected readonly prefs = inject(PreferencesService);
  protected readonly hideNav = computed(() =>
    this.routeData()['promptsNav'] === true
      ? this.prefs.hidePromptsNav()
      : this.frame() && this.prefs.hideNav(),
  );
  protected readonly siteTitle = inject(SiteTitleStrategy);
  protected readonly theme = inject(ThemeService);
  private readonly errors = inject(ErrorHandler);
  private readonly http = inject(HttpClient);

  ngOnInit(): void {
    this.http
      .get<{ siteTitle: string }>(routes.api.site())
      .subscribe({
        error: (error: unknown) =>
          this.errors.handleError(error),
        next: ({ siteTitle }) =>
          this.siteTitle.setSiteTitle(siteTitle),
      });
  }

  protected setTheme(event: Event): void {
    this.theme.preference.set(
      (event.target as HTMLSelectElement)
        .value as ThemePreference,
    );
  }
}

function leaf(
  route: ActivatedRouteSnapshot,
): ActivatedRouteSnapshot {
  let deepest = route;
  while (deepest.firstChild) {
    deepest = deepest.firstChild;
  }
  return deepest;
}

function routeData() {
  const router = inject(Router);
  const read = () => leaf(router.routerState.snapshot.root).data;
  return toSignal(
    router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(read),
    ),
    { initialValue: read() },
  );
}
