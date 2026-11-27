export const routes = [
  {
    title: 'Game of Prompts',
    path: '',
    loadComponent: () =>
      import('./pages/prompts-home').then(
        (m) => m.PromptsHomePage,
      ),
  },
  {
    title: 'Decks',
    path: 'admin',
    loadComponent: () =>
      import('./pages/prompts-admin').then(
        (m) => m.PromptsAdminPage,
      ),
  },
  {
    path: ':tableId',
    children: [
      {
        title: 'Lobby',
        path: '',
        loadComponent: () =>
          import('../pages/lobby').then((m) => m.LobbyPage),
      },
      {
        title: 'Table',
        path: 'watch',
        data: { promptsNav: true, watch: true },
        loadComponent: () =>
          import('./pages/prompts-play').then(
            (m) => m.PromptsPlayPage,
          ),
      },
      {
        title: 'Game',
        path: 'play',
        data: { promptsNav: true },
        loadComponent: () =>
          import('./pages/prompts-play').then(
            (m) => m.PromptsPlayPage,
          ),
      },
    ],
  },
];
