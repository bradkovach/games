import { isPlatformBrowser } from '@angular/common';
import {
  effect,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
  type WritableSignal,
} from '@angular/core';

/**
 * localStorage keys. Preferences shared by every game have no
 * prefix; game-specific ones are prefixed with the game slug.
 */
export const PREFERENCE_KEYS = {
  acquire: {
    autoEndTurn: 'acquire.autoEndTurn',
    hideBoard: 'acquire.hideBoard',
    hideNav: 'acquire.hideNav',
  },
  global: {
    collapsed: 'collapsed',
    keepAwake: 'keepAwake',
    /** Also read by the inline script in index.html. */
    theme: 'theme',
  },
  prompts: {
    accessibleSlots: 'prompts.accessibleSlots',
    hideNav: 'prompts.hideNav',
  },
} as const;

/** Keys that used to live elsewhere; moved on first read. */
const LEGACY_KEYS: Readonly<Record<string, string>> = {
  [PREFERENCE_KEYS.global.collapsed]: 'acquire.collapsed',
  [PREFERENCE_KEYS.global.theme]: 'acquire.theme',
  [PREFERENCE_KEYS.prompts.accessibleSlots]:
    'acquire.accessibleSlots',
};

/** Per-browser preferences; never sent to the server. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  /** Prompts: fill blanks from dropdowns instead of dragging. */
  readonly accessibleSlots = this.flag(
    PREFERENCE_KEYS.prompts.accessibleSlots,
    false,
  );
  /** Acquire: end the turn when there is nothing to do. */
  readonly autoEndTurn = this.flag(
    PREFERENCE_KEYS.acquire.autoEndTurn,
    true,
  );
  /** Panels the player has collapsed, by panel key. */
  readonly collapsed = signal<Record<string, boolean>>(
    this.readCollapsed(),
  );
  /** Acquire: leave the board to a shared screen. */
  readonly hideBoard = this.flag(
    PREFERENCE_KEYS.acquire.hideBoard,
    false,
  );
  /** Acquire: hide the site navigation bar on game screens. */
  readonly hideNav = this.flag(
    PREFERENCE_KEYS.acquire.hideNav,
    false,
  );
  /** Prompts: hide the site navigation bar on game screens. */
  readonly hidePromptsNav = this.flag(
    PREFERENCE_KEYS.prompts.hideNav,
    false,
  );
  /** Keep the screen on while a game is open. */
  readonly keepAwake = this.flag(
    PREFERENCE_KEYS.global.keepAwake,
    false,
  );
  // Field initializers run in sorted (not dependency) order, so each
  // one checks the platform itself.
  private readonly browser = inBrowser();

  constructor() {
    effect(() => {
      const value = JSON.stringify(this.collapsed());
      if (this.browser) {
        writePreference(PREFERENCE_KEYS.global.collapsed, value);
      }
    });
  }

  isCollapsed(key: string): boolean {
    return this.collapsed()[key] === true;
  }

  toggleCollapsed(key: string): void {
    this.collapsed.update((c) => ({ ...c, [key]: !c[key] }));
  }

  private flag(
    key: string,
    fallback: boolean,
  ): WritableSignal<boolean> {
    const browser = inBrowser();
    const stored = browser ? readPreference(key) : null;
    const value = signal(
      stored === null ? fallback : stored === 'true',
    );
    effect(() => {
      const next = value();
      if (browser) {
        writePreference(key, String(next));
      }
    });
    return value;
  }

  private readCollapsed(): Record<string, boolean> {
    if (!inBrowser()) {
      return {};
    }
    try {
      const parsed: unknown = JSON.parse(
        readPreference(PREFERENCE_KEYS.global.collapsed) ?? '{}',
      );
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, boolean>)
        : {};
    } catch {
      return {};
    }
  }
}

/** Reads a stored preference, moving it from its legacy key. */
export function readPreference(key: string): null | string {
  try {
    const value = localStorage.getItem(key);
    const legacy = LEGACY_KEYS[key];
    if (value !== null || !legacy) {
      return value;
    }
    const old = localStorage.getItem(legacy);
    if (old !== null) {
      localStorage.setItem(key, old);
      localStorage.removeItem(legacy);
    }
    return old;
  } catch {
    return null;
  }
}

export function removePreference(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode); ignore.
  }
}

export function writePreference(
  key: string,
  value: string,
): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); ignore.
  }
}

function inBrowser(): boolean {
  return isPlatformBrowser(inject(PLATFORM_ID));
}
