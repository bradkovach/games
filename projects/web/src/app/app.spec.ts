import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  provideRouter,
  Router,
  TitleStrategy,
} from '@angular/router';

import { App } from './app';
import { PreferencesService } from './services/preferences';
import { SiteTitleStrategy } from './services/site-title';

@Component({ template: '' })
class TestPage {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: TestPage },
          {
            path: 'prompts/play',
            title: 'Game',
            component: TestPage,
            data: { promptsNav: true },
          },
          {
            path: 'acquire/play',
            component: TestPage,
            data: { frame: true },
          },
        ]),
        {
          provide: TitleStrategy,
          useExisting: SiteTitleStrategy,
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem('prompts.hideNav');
    localStorage.removeItem('acquire.hideNav');
  });

  it('renders site branding and keeps it in the title after navigation', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/site')
      .flush({ siteTitle: 'Friday Games' });
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const links = [...compiled.querySelectorAll('nav a')].map(
      (a) => a.textContent?.trim(),
    );
    expect(links).toEqual([
      'Join a Game',
      'Acquire',
      'Game of Prompts',
    ]);
    expect(
      compiled.querySelector('.brand')?.textContent?.trim(),
    ).toBe('Friday Games');
    const title = TestBed.inject(Title);
    expect(title.getTitle()).toBe('Friday Games');
    await TestBed.inject(Router).navigateByUrl('/prompts/play');
    expect(title.getTitle()).toBe('Game · Friday Games');
  });

  it('hides navigation only on the opted-in game screens', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/site')
      .flush({ siteTitle: 'Friday Games' });
    const prefs = TestBed.inject(PreferencesService);
    prefs.hideNav.set(false);
    prefs.hidePromptsNav.set(true);
    const router = TestBed.inject(Router);
    const nav = () =>
      (fixture.nativeElement as HTMLElement).querySelector(
        '.topbar',
      );
    await router.navigateByUrl('/prompts/play');
    fixture.detectChanges();
    expect(nav()).toBeNull();
    expect(localStorage.getItem('prompts.hideNav')).toBe('true');
    prefs.hidePromptsNav.set(false);
    fixture.detectChanges();
    expect(nav()).not.toBeNull();
    prefs.hidePromptsNav.set(true);
    await router.navigateByUrl('/acquire/play');
    fixture.detectChanges();
    expect(nav()).not.toBeNull();
    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(nav()).not.toBeNull();
  });
});
