import { createRouting, segment, string } from 'ts-routes';

/**
 * Every URL the app uses, for the server, the browser and tools.
 * `/:gameSlug` names a registered game; `/:tableId` one table of it.
 */
export const routes = createRouting({
  api: {
    ...segment`/api`,
    children: {
      games: {
        ...segment`/games`,
        children: {
          game: {
            ...segment`/${string('gameSlug')}`,
            children: {
              table: {
                ...segment`/${string('tableId')}`,
                children: {
                  host: segment`/host`,
                  invites: segment`/invites`,
                  seat: segment`/seat`,
                  start: segment`/start`,
                },
              },
            },
          },
        },
      },
      join: {
        ...segment`/join`,
        children: { avatars: segment`/avatars` },
      },
      prompts: {
        ...segment`/prompts`,
        children: {
          card: segment`/cards/${string('id')}`,
          decks: {
            ...segment`/decks`,
            children: {
              deck: {
                ...segment`/${string('id')}`,
                children: { cards: segment`/cards` },
              },
            },
          },
          me: segment`/me`,
        },
      },
      site: segment`/site`,
    },
  },
  mcp: segment`/mcp/${string('gameSlug')}`,
  ws: segment`/ws/${string('gameSlug')}/${string('tableId')}`,
});

/** Browser (SPA) routes. */
export const pages = createRouting({
  game: {
    ...segment`/${string('gameSlug')}`,
    children: {
      admin: segment`/admin`,
      scoreboard: segment`/scoreboard`,
      table: {
        ...segment`/${string('tableId')}`,
        children: {
          play: segment`/play`,
          watch: segment`/watch`,
        },
      },
    },
  },
  join: segment`/join`,
});
