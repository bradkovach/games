import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { PreferencesService } from '../services/preferences';
import { ScreenWakeService } from '../services/screen-wake';
import {
  type ThemePreference,
  ThemeService,
} from '../services/theme';

/** Per-browser display and turn preferences. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  selector: 'app-preferences-panel',
  styles: `
    :host {
      display: grid;
      font-size: 0.9rem;
      gap: 0.5rem;
    }
    label {
      align-items: center;
      display: flex;
      gap: 0.5rem;
    }
    .hint {
      margin: 0;
    }
  `,
  template: `
    @let hideNav = nav();
    @if (player()) {
      <label
        ><input
          type="checkbox"
          name="autoEndTurn"
          [checked]="prefs.autoEndTurn()"
          (change)="prefs.autoEndTurn.set(!prefs.autoEndTurn())"
        />
        Automatically end my turn when I have no moves</label
      >
      <label
        ><input
          type="checkbox"
          name="hideBoard"
          [checked]="prefs.hideBoard()"
          (change)="prefs.hideBoard.set(!prefs.hideBoard())"
        />
        Hide the board (use a shared screen)</label
      >
    }
    <label
      ><input
        type="checkbox"
        name="hideNav"
        [checked]="hideNav()"
        (change)="hideNav.set(!hideNav())"
      />
      Hide the navigation bar</label
    >
    <label
      ><input
        type="checkbox"
        name="keepAwake"
        [checked]="prefs.keepAwake()"
        (change)="wake.toggle()"
      />
      Keep the screen on</label
    >
    @if (wake.blocked()) {
      <p class="muted hint">
        Tap anywhere to keep the screen on.
      </p>
    }
    <label
      >Theme
      <select
        name="theme"
        [value]="theme.preference()"
        (change)="setTheme($event)"
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select></label
    >
    <a routerLink="/">Home</a>
  `,
})
export class PreferencesPanelComponent {
  /** Show options that only matter to a seated player. */
  readonly player = input(false);
  readonly prompts = input(false);
  protected readonly prefs = inject(PreferencesService);
  protected readonly nav = computed(() =>
    this.prompts()
      ? this.prefs.hidePromptsNav
      : this.prefs.hideNav,
  );
  protected readonly theme = inject(ThemeService);
  protected readonly wake = inject(ScreenWakeService);

  protected setTheme(event: Event): void {
    this.theme.preference.set(
      (event.target as HTMLSelectElement)
        .value as ThemePreference,
    );
  }
}
