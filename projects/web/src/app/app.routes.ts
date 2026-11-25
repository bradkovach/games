import { CanMatchFn, Routes } from '@angular/router';

/** Games this build has screens for; others fall through to `**`. */
export const GAME_SLUGS = ['acquire'];

const knownGame: CanMatchFn = (_route, segments) =>
  GAME_SLUGS.includes(segments[0]?.path ?? '');

export const routes: Routes = [
  {
    loadComponent: () =>
      import('./pages/home').then((m) => m.HomePage),
    path: '',
    title: 'Games',
  },
  {
    loadComponent: () =>
      import('./pages/auth-callback').then(
        (m) => m.AuthCallbackPage,
      ),
    path: 'auth/callback',
    title: 'Signing in',
  },
  {
    loadComponent: () =>
      import('./pages/join').then((m) => m.JoinPage),
    path: 'join',
    title: 'Join a table',
  },
  {
    canMatch: [knownGame],
    children: [
      {
        loadComponent: () =>
          import('./pages/game-home').then(
            (m) => m.GameHomePage,
          ),
        path: '',
        title: 'Acquire',
      },
      {
        loadComponent: () =>
          import('./pages/scoreboard').then(
            (m) => m.ScoreboardPage,
          ),
        path: 'scoreboard',
        title: 'Scoreboard · Acquire',
      },
      {
        children: [
          {
            loadComponent: () =>
              import('./pages/lobby').then((m) => m.LobbyPage),
            path: '',
            title: 'Lobby · Acquire',
          },
          {
            data: { frame: true },
            loadComponent: () =>
              import('./pages/spectator').then(
                (m) => m.SpectatorPage,
              ),
            path: 'watch',
            title: 'Board · Acquire',
          },
          {
            data: { frame: true },
            loadComponent: () =>
              import('./pages/game').then((m) => m.GamePage),
            path: 'play',
            title: 'Game · Acquire',
          },
        ],
        path: ':tableId',
      },
    ],
    path: ':gameSlug',
  },
  { path: '**', redirectTo: '' },
];
