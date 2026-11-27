import { CanMatchFn, Routes } from '@angular/router';

/** Games without a `canMatch` here fall through to `**`. */
const gameSlug =
  (slug: string): CanMatchFn =>
  (_route, segments) =>
    segments[0]?.path === slug;

const loadGames = (
  loaders: Record<string, () => Promise<Routes>>,
) =>
  Object.keys(loaders).map((slug) => ({
    path: ':gameSlug',
    canMatch: [gameSlug(slug)],
    loadChildren: loaders[slug],
  }));

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/home').then((m) => m.HomePage),
  },
  {
    title: 'Signing in',
    path: 'auth/callback',
    loadComponent: () =>
      import('./pages/auth-callback').then(
        (m) => m.AuthCallbackPage,
      ),
  },
  {
    title: 'Join a table',
    path: 'join',
    loadComponent: () =>
      import('./pages/join').then((m) => m.JoinPage),
  },

  // certain components, like Lobby, are used across games
  // in order to get the gameSlug, we use loadGames here
  // to extract the gameSlug for each game and inject
  // it into the route params
  ...loadGames({
    acquire: () =>
      import('./acquire/acquire.routes').then((m) => m.routes),
    prompts: () =>
      import('./prompts/prompts.routes').then((m) => m.routes),
  }),

  { path: '**', redirectTo: '' },
];
