import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { PreferencesService } from './preferences';
import {
  keepScreenAwake,
  ScreenWakeService,
} from './screen-wake';

@Component({ selector: 'app-holder', template: '' })
class HolderComponent {
  constructor() {
    keepScreenAwake();
  }
}

describe('ScreenWakeService', () => {
  let play: ReturnType<typeof vi.spyOn>;
  let pause: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document
      .querySelectorAll('video')
      .forEach((v) => v.remove());
  });

  it('plays hidden media only while a page holds it and the preference is on', () => {
    const wake = TestBed.inject(ScreenWakeService);
    wake.toggle();
    TestBed.tick();
    expect(play).not.toHaveBeenCalled();
    expect(localStorage.getItem('keepAwake')).toBe('true');

    const fixture = TestBed.createComponent(HolderComponent);
    TestBed.tick();
    expect(wake.active()).toBe(true);
    expect(play).toHaveBeenCalled();
    const video = document.querySelector('video');
    expect(video?.muted).toBe(true);
    expect(video?.loop).toBe(true);

    fixture.destroy();
    TestBed.tick();
    expect(wake.active()).toBe(false);
    expect(pause).toHaveBeenCalled();
  });

  it('starts inside the click that turns it on', () => {
    const wake = TestBed.inject(ScreenWakeService);
    TestBed.createComponent(HolderComponent);
    TestBed.tick();
    expect(play).not.toHaveBeenCalled();
    wake.toggle();
    expect(play).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(PreferencesService).keepAwake()).toBe(
      true,
    );
  });
});
