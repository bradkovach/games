import { RenderMode, ServerRoute } from '@angular/ssr';

import { GAME_SLUGS } from './app.routes';

export const serverRoutes: ServerRoute[] = [
  {
    getPrerenderParams: async () =>
      GAME_SLUGS.map((gameSlug) => ({ gameSlug })),
    path: ':gameSlug/scoreboard',
    renderMode: RenderMode.Prerender,
  },
  // Everything else depends on the session or a live socket.
  { path: '**', renderMode: RenderMode.Client },
];
