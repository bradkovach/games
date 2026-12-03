import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  effect,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';

import {
  PREFERENCE_KEYS,
  readPreference,
  removePreference,
  writePreference,
} from './preferences';

export type ThemePreference = 'dark' | 'light' | 'system';

/** Shared with the inline script in index.html. */
export const THEME_STORAGE_KEY = PREFERENCE_KEYS.global.theme;

const PREFERENCES: readonly ThemePreference[] = [
  'dark',
  'light',
  'system',
];

/**
 * Colour scheme preference. "system" follows the OS setting via
 * `prefers-color-scheme`; the others pin `data-theme` on <html>.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly browser = isPlatformBrowser(
    inject(PLATFORM_ID),
  );
  readonly preference = signal<ThemePreference>(
    this.browser ? readTheme() : 'system',
  );
  private readonly document = inject(DOCUMENT);

  constructor() {
    effect(() => {
      const preference = this.preference();
      const root = this.document.documentElement;
      if (preference === 'system') {
        root.removeAttribute('data-theme');
      } else {
        root.setAttribute('data-theme', preference);
      }
      if (!this.browser) {
        return;
      }
      if (preference === 'system') {
        removePreference(THEME_STORAGE_KEY);
      } else {
        writePreference(THEME_STORAGE_KEY, preference);
      }
    });
  }
}

function readTheme(): ThemePreference {
  const stored = readPreference(THEME_STORAGE_KEY);
  return PREFERENCES.find((p) => p === stored) ?? 'system';
}
