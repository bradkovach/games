export const routes = [
  {
    title: 'Acquire',
    path: '',
    loadComponent: () =>
      import('./pages/game-home').then((m) => m.GameHomePage),
  },
  {
    title: 'Scoreboard · Acquire',
    path: 'scoreboard',
    loadComponent: () =>
      import('./pages/scoreboard').then((m) => m.ScoreboardPage),
  },
  {
    path: ':tableId',
    children: [
      {
        title: 'Lobby · Acquire',
        path: '',
        loadComponent: () =>
          import('../pages/lobby').then((m) => m.LobbyPage),
      },
      {
        title: 'Board · Acquire',
        path: 'watch',
        data: { frame: true },
        loadComponent: () =>
          import('./pages/spectator').then(
            (m) => m.SpectatorPage,
          ),
      },
      {
        title: 'Game · Acquire',
        path: 'play',
        data: { frame: true },
        loadComponent: () =>
          import('./pages/game').then((m) => m.GamePage),
      },
    ],
  },
];
