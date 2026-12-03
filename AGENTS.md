# Agent notes

Angular 22 workspace for a digital Acquire board game. See
[README.md](README.md) for running, configuration and deployment.

## Layout

- `projects/engine/src` (`engine`): framework-free `defineGame`
  builder (typed reducers, handlers, views). `acquireGame` in
  `engine/acquire` is the first user; specs resolve `engine` from
  `dist/engine`, so run `npx ng build engine` after core changes.
- `projects/engine/acquire` (`engine/acquire`): event-sourced game engine (Zod commands, pure
  reducer, per-player redacted views).
- `projects/web`: Angular SSR app served by Fastify, with game
  WebSockets, Dex OIDC sign-in, SQLite storage and an MCP server at
  `/mcp/<slug>` for AI players. Games register as `GameModule`s
  (`server/tables`, `server/acquire`); URLs are in
  `src/shared/routes.ts`. The DB has no nullable columns.
- `projects/engine/game-of-prompts`: engine for the `prompts` game
  (server in `server/prompts`; see README "Game of Prompts").
- `tools`: scripts for testing the running app (see below).

## Commands

```bash
npx ng test engine --watch=false
npx ng test web --watch=false     # one file: --include='**/x.spec.ts'
npx ng build engine               # after engine changes
npm run build                     # web app (SSR server in dist/web)
npm run lint && npm run format:check
npm run ui:check                  # after npm run build
```

## Conventions

- Prettier: 2-space indent, 65-column print width. ESLint uses
  perfectionist `recommended-natural`, which sorts class members and
  object keys. Class field initializers therefore run in sorted
  order, not the order you wrote them: never make one field's
  initializer depend on another field.
- Component CSS can't contain `//` comments.
- Preferences are per browser via `PreferencesService`; they
  are never sent to the server. Keys live in `PREFERENCE_KEYS`:
  shared ones (`collapsed`, `theme`, `keepAwake`) have no prefix,
  game-specific ones use the slug (`acquire.hideNav`,
  `prompts.hideNav`). When moving a key, add the old one to
  `LEGACY_KEYS` so it migrates on first read.
- Game pages call `keepScreenAwake()` (`services/screen-wake.ts`)
  so the **Keep the screen on** preference applies only while they
  are open.
- Zod schema and extracted types can share the same name. There is no need to use `-Schema` or similar suffix.

  ```typescript
  const StartCommand = z.string();
  type StartCommand = z.infer<typeof StartCommand>;
  ```

## Testing tools

- `tools/ui-check.mjs` (`npm run ui:check`): starts the built server
  on a throwaway database and checks the player screen in headless
  Chrome (system Chrome via `playwright-core`; set `CHROME_PATH` if
  needed). `tools/prompts-check.mjs` does the same for prompts.
  Extend it when changing frame layout, preferences or the
  action panel. It also fast-forwards a game to a dispose-stock
  decision and screenshots it. Screenshots go to `/tmp/acquire-ui-check`.
- `tools/screenshots.mjs` (`npm run screenshots`, after a build):
  plays bot games and writes the home page images to
  `projects/web/public/screenshots/<slug>/`, which the server
  scans at startup (`server/screenshots.ts`).
- `tools/dev.mjs` (`npm start`): `ng serve web` plus a preflight
  check and health check of the dev WebSocket listener (port 4001).
  It also starts the compose Dex (`localhost:4556`, not 5556, to
  avoid other projects' Dex) and fails if another issuer holds it.
- `tools/seed.mjs`: `seedGame`, `runBot`, `startGame`, `connect` for
  scripting games against a server whose `OIDC_ISSUER` is a
  `startFakeOidc()` issuer (also exported from `seed.mjs`; it
  mints host ID tokens, so no Dex is needed).

## Auth

Host sign-in is cookie-free: the browser runs the OIDC code flow
with PKCE (`angular-oauth2-oidc`, `AuthService`), keeps tokens in
`localStorage` and sends the ID token as a Bearer header. The server
has no session; `authenticate(...strategies)` in
`server/auth.ts` (`host`, `pin`, `token`, `anonymous`) verifies it
against Dex's JWKS. Seat tokens and invites still use
`SESSION_SECRET`. Dev proxy overrides live in
`projects/web/proxy.config.mjs`.

When you build a testing helper that proves useful, put it in
`tools/` and document it here and in the README.
