import { TestBed } from '@angular/core/testing';

import { PreferencesService } from './preferences';
import { ThemeService } from './theme';

describe('PreferencesService', () => {
  afterEach(() => localStorage.clear());

  it('reads stored choices and defaults auto-end on', () => {
    localStorage.setItem('acquire.hideNav', 'true');
    localStorage.setItem('collapsed', '{"log":true}');
    const prefs = TestBed.inject(PreferencesService);
    TestBed.tick();
    expect(prefs.hideNav()).toBe(true);
    expect(prefs.hideBoard()).toBe(false);
    expect(prefs.autoEndTurn()).toBe(true);
    expect(prefs.keepAwake()).toBe(false);
    expect(prefs.isCollapsed('log')).toBe(true);
    expect(localStorage.getItem('acquire.hideNav')).toBe('true');
  });

  it('moves shared and misfiled choices to their new keys', () => {
    localStorage.setItem('acquire.collapsed', '{"chat":true}');
    localStorage.setItem('acquire.accessibleSlots', 'true');
    localStorage.setItem('acquire.theme', 'dark');
    const prefs = TestBed.inject(PreferencesService);
    const theme = TestBed.inject(ThemeService);
    TestBed.tick();
    expect(prefs.isCollapsed('chat')).toBe(true);
    expect(prefs.accessibleSlots()).toBe(true);
    expect(theme.preference()).toBe('dark');
    expect(localStorage.getItem('collapsed')).toBe(
      '{"chat":true}',
    );
    expect(localStorage.getItem('prompts.accessibleSlots')).toBe(
      'true',
    );
    expect(localStorage.getItem('theme')).toBe('dark');
    for (const key of [
      'acquire.collapsed',
      'acquire.accessibleSlots',
      'acquire.theme',
    ]) {
      expect(localStorage.getItem(key)).toBeNull();
    }
  });
});
