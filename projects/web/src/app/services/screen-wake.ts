import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';

import { PreferencesService } from './preferences';

/** Silent, black, looping clips (see public/keep-awake.*). */
const SOURCES = [
  { type: 'video/webm', src: 'keep-awake.webm' },
  { type: 'video/mp4', src: 'keep-awake.mp4' },
] as const;

const GESTURES = ['pointerdown', 'keydown'] as const;

/**
 * Keeps tablets used as controllers or shared boards from
 * sleeping. Browsers don't dim the screen while media plays, so
 * this loops an invisible muted video, and also takes a Wake Lock
 * where the API exists. Only active while a game page holds it
 * and the `keepAwake` preference is on.
 */
@Injectable({ providedIn: 'root' })
export class ScreenWakeService {
  private readonly holders = signal(0);
  private readonly prefs = inject(PreferencesService);
  /** True while a game page wants the screen kept on. */
  readonly active = computed(
    () => this.holders() > 0 && this.prefs.keepAwake(),
  );
  /** The browser refused to start; the next tap retries. */
  readonly blocked = signal(false);
  private readonly browser = isPlatformBrowser(
    inject(PLATFORM_ID),
  );
  private readonly document = inject(DOCUMENT);
  private lock: null | WakeLockSentinel = null;
  private starting = false;
  private video: HTMLVideoElement | null = null;
  constructor() {
    if (!this.browser) {
      return;
    }
    effect(() => {
      this.active();
      this.sync();
    });
    // Hidden pages lose both the lock and playback.
    this.document.addEventListener('visibilitychange', () =>
      this.sync(),
    );
  }

  /** Keeps the screen on until the returned function is called. */
  hold(): () => void {
    this.holders.update((n) => n + 1);
    let held = true;
    return () => {
      if (held) {
        held = false;
        this.holders.update((n) => n - 1);
      }
    };
  }

  /**
   * Flips the preference and applies it at once, so playback
   * starts inside the click that asked for it.
   */
  toggle(): void {
    this.prefs.keepAwake.update((on) => !on);
    this.sync();
  }

  private disarm(): void {
    for (const type of GESTURES) {
      this.document.removeEventListener(type, this.retry, true);
    }
  }

  private media(): HTMLVideoElement {
    if (this.video) {
      return this.video;
    }
    const video = this.document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;
    // Kept in the viewport: some browsers pause off-screen video.
    Object.assign(video.style, {
      bottom: '0',
      height: '1px',
      left: '0',
      opacity: '0',
      pointerEvents: 'none',
      position: 'fixed',
      width: '1px',
    });
    for (const { type, src } of SOURCES) {
      const source = this.document.createElement('source');
      source.src = src;
      source.type = type;
      video.append(source);
    }
    this.document.body.append(video);
    return (this.video = video);
  }

  private readonly retry = () => this.sync();

  private async start(): Promise<void> {
    if (this.starting) {
      return;
    }
    this.starting = true;
    try {
      await this.wake();
    } finally {
      this.starting = false;
    }
  }

  private stop(): void {
    this.disarm();
    this.blocked.set(false);
    this.video?.pause();
    void this.lock?.release().catch(() => undefined);
    this.lock = null;
  }

  private sync(): void {
    if (!this.browser) {
      return;
    }
    if (this.active() && !this.document.hidden) {
      void this.start();
    } else {
      this.stop();
    }
  }

  private async takeLock(): Promise<boolean> {
    if (this.lock && !this.lock.released) {
      return true;
    }
    const wakeLock =
      this.document.defaultView?.navigator.wakeLock;
    if (!wakeLock) {
      return false;
    }
    try {
      this.lock = await wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  }

  private async wake(): Promise<void> {
    const video = this.media();
    const playing = video.paused
      ? video.play().then(
          () => true,
          () => false,
        )
      : Promise.resolve(true);
    const locking = this.takeLock();
    const [played, locked] = await Promise.all([
      playing,
      locking,
    ]);
    if (!this.active() || this.document.hidden) {
      this.stop();
      return;
    }
    const ok = played || locked;
    this.blocked.set(!ok);
    if (ok) {
      this.disarm();
    } else {
      for (const type of GESTURES) {
        this.document.addEventListener(type, this.retry, true);
      }
    }
  }
}

/** Keeps the screen on while the calling component lives. */
export function keepScreenAwake(): void {
  inject(DestroyRef).onDestroy(inject(ScreenWakeService).hold());
}
