import { TestBed } from '@angular/core/testing';
import { OAuthService } from 'angular-oauth2-oidc';

import { AuthService } from './auth';

describe('AuthService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('still resolves when the issuer fails discovery', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({
        clientId: 'acquire',
        issuer: 'http://localhost:4556/dex',
      }),
    );
    vi.spyOn(console, 'error').mockImplementation(
      () => undefined,
    );
    TestBed.configureTestingModule({
      providers: [
        {
          provide: OAuthService,
          useValue: {
            configure: vi.fn(),
            events: { subscribe: vi.fn() },
            hasValidIdToken: () => false,
            loadDiscoveryDocumentAndTryLogin: () =>
              Promise.reject(
                'discovery_document_validation_error',
              ),
            setStorage: vi.fn(),
            setupAutomaticSilentRefresh: vi.fn(),
          },
        },
      ],
    });
    const auth = TestBed.inject(AuthService);
    await expect(auth.init()).resolves.toBeUndefined();
    expect(auth.me()).toBeNull();
    expect(auth.idToken()).toBeNull();
  });
});
