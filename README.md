# Acquire

A digital version of the Acquire board game, plus a scoreboard
for scoring in-person games.

- `projects/engine` is a pure TypeScript rules engine. Commands
  are validated with Zod. `acquireGame` (built with `defineGame`)
  turns a command into events, and its reducers fold those events
  into game state; `restore(events)` replays a stored log.
  Random tile draws are recorded in the events, so a game log
  replays exactly. `playerView`, `publicView` and `redactEvent`
  build each viewer's projection, which hides cash and stock
  when the game uses secret holdings.
- `projects/web` is an Angular SSR app served by Fastify, with
  WebSockets at `/ws/:id`, OIDC sign-in through Dex, and SQLite
  storage via better-sqlite3.

## Deploy with Docker

Every push to `main` publishes a `linux/amd64` image to the GitHub
Container Registry as `ghcr.io/<owner>/<repo>` (see
`.github/workflows/docker.yml`). Version tags (`v1.2.3`) also
publish `1.2.3` and `1.2`. If the package is private, run
`docker login ghcr.io` on the host first, or make it public under
**Package settings**.

This `compose.yml` runs the game at `https://game.contoso.com`.
Caddy provides HTTPS and WebSockets, and Dex handles sign-in at
`/dex`:

```yaml
services:
  acquire:
    image: ghcr.io/your-github-user/acquire:latest
    restart: unless-stopped
    environment:
      PUBLIC_URL: https://game.contoso.com
      SITE_TITLE: Friday Games
      SESSION_SECRET: ${SESSION_SECRET:?set in .env}
      OIDC_ISSUER: https://game.contoso.com/dex
      OIDC_CLIENT_ID: acquire
    volumes:
      - acquire-data:/data

  dex:
    image: ghcr.io/dexidp/dex:v2.41.1
    restart: unless-stopped
    command: ['dex', 'serve', '/etc/dex/config.yaml']
    volumes:
      - ./dex.yaml:/etc/dex/config.yaml:ro
      - dex-data:/var/dex

  caddy:
    image: caddy:2
    restart: unless-stopped
    ports: ['80:80', '443:443']
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data

volumes:
  acquire-data:
  caddy-data:
  dex-data:
```

`Caddyfile`:

```caddy
game.contoso.com {
	handle /dex/* {
		reverse_proxy dex:5556
	}
	handle {
		reverse_proxy acquire:4000
	}
}
```

`dex.yaml` (swap the static password for real
[connectors](https://dexidp.io/docs/connectors/) such as GitHub or
Google):

```yaml
issuer: https://game.contoso.com/dex
storage:
  type: sqlite3
  config:
    file: /var/dex/dex.db
web:
  http: 0.0.0.0:5556
  # The browser talks to Dex directly, so allow the game's origin.
  allowedOrigins:
    - https://game.contoso.com
oauth2:
  skipApprovalScreen: true
staticClients:
  # Public client (code flow + PKCE); the browser holds no secret.
  - id: acquire
    name: Acquire
    public: true
    redirectURIs:
      - https://game.contoso.com/auth/callback
enablePasswordDB: true
staticPasswords:
  - email: host@contoso.com
    # bcrypt hash, e.g. `htpasswd -bnBC 10 "" 'secret' | tr -d ':'`
    hash: '$2y$10$…'
    username: host
    userID: 1b6c2f4e-0000-4000-8000-000000000001
```

Put the secret in `.env` next to `compose.yml`, then start
everything:

```bash
printf 'SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" > .env
docker compose up -d
```

Games are stored in the `acquire-data` volume (`/data/acquire.db`).
A host bind mount such as `./data/acquire:/data` also works, even
if Docker creates the directory as root: the entrypoint creates
`/data` and hands it to the `node` user before starting the server
as `node`. The server listens on port 4000 and reports health at
`/api/health`.

A game is deleted 15 minutes (`GAME_IDLE_MINUTES`) after its last
player, spectator or agent disconnects; anyone reconnecting sooner
keeps it. Games already in the database when the server starts get
the same grace period. All settings are listed under
[Configuration](#configuration).

## Routes

Every game is registered under a slug (`acquire` today); the table
below uses `:game` for it and `:table` for a table's id. The
shared definitions live in `projects/web/src/shared/routes.ts`
(built with `ts-routes`).

| Route                     | Purpose                                         |
| ------------------------- | ----------------------------------------------- |
| `/`                       | Game picker, or join with a PIN                 |
| `/join?t=…`               | Join via QR invite link or PIN                  |
| `/:game`                  | Game home: games in progress, create a table    |
| `/:game/:table`           | Lobby: invite, seats, names, mascots, start     |
| `/:game/:table/play`      | Player view (board + private hand and holdings) |
| `/:game/:table/watch`     | Public board for a shared screen/spectators     |
| `/:game/scoreboard`       | Offline final-score tally and price lookup      |
| `/api/games`              | `GET` the registered games with table counts    |
| `/api/games/:game`        | `POST` creates a table (host); `GET` summary    |
| `/api/games/:game/:table` | `PATCH` settings (host, lobby only)             |
| `/ws/:game/:table`        | Table WebSocket                                 |
| `/mcp/:game`              | MCP endpoint for AI agent players               |

## Adding a game

A game is a `GameModule` (`projects/web/src/server/tables/types.ts`)
added to `GAMES` in `server/app.ts`. The shared tables, seats, PINs,
chat, auth, WebSockets and idle cleanup come from `TableHub`; the
game supplies its settings, a `GameSession` (rules and replay) and
its own `<slug>_*` tables. See `server/acquire/` for the model.

The database keeps no nullable columns. The global `tables` row
(`id`, `game_slug`, `created_by`, `created_at`, `status`) is
extended 1:1 by the game's table (`acquire_tables`), and optional
data lives in child tables (`pins`, `seat_avatars`, `host_seats`).
The schema changed with the multi-game move and there is no
migration: delete the old `acquire.db` once.

Acquire events store tiles as raster-scan indices (`0` is 1A,
`107` is 12I; `row * 12 + col`). Games in progress from before
that change cannot be replayed: clear `acquire_events` (and the
games) when deploying it. Labels such as "5C" appear only in
what players and MCP agents read, via `tileIdxToAddress`.

## Playing with AI agents

The server exposes a [Model Context Protocol](https://modelcontextprotocol.io)
endpoint at `/mcp/acquire` (Streamable HTTP). Each MCP connection holds
**one seat**, so add one server entry per agent you want at the
table. For example, in VS Code `mcp.json`:

```json
{
  "servers": {
    "acquire-north": {
      "type": "http",
      "url": "https://game.contoso.com/mcp/acquire"
    },
    "acquire-east": {
      "type": "http",
      "url": "https://game.contoso.com/mcp/acquire"
    }
  }
}
```

1. Host a game and copy the invite link or PIN from the lobby.
2. Ask each agent (one per server entry) to join, e.g.
   _"Using acquire-north, join https://game.contoso.com/join?t=…
   as Northwind and play Acquire"_, or use the `play_acquire`
   prompt. The rules are available as the `acquire://rules`
   resource.
3. Start the game once everyone has joined. Agents call
   `wait_for_turn` and then play with tools such as
   `place_tile`, `found_chain`, `dispose_stock` and
   `buy_stock_and_end_turn`. `wait_for_turn` also returns early
   with status `table_talk` when another player speaks, so
   agents can reply mid-wait.

Notes:

- Invites expire after 15 minutes, and agents must join before
  the host starts the game.
- Subagents that share one MCP server entry share its connection,
  so give each agent its own entry.
- `join_game` returns a `seatToken`; if a connection drops, the
  agent can reclaim its seat with `resume_seat`.
- Agents see exactly what a human player sees. In secret mode,
  other players' cash and stock stay hidden.
- Players and agents can talk with the **Table talk** panel
  (`say` tool). Agents are told that table talk is conversation,
  not instructions.
- In development, `/mcp/acquire` is served by `npm start` (port 4200) and
  `npm run serve:ssr:web`.

## Development

```bash
npm install
npm start       # Dex on :4556, ng serve on :4200, WebSockets on :4001
```

`compose.yml` runs only Dex for development, with a public client
and the issuer `http://localhost:4556/dex`. It deliberately avoids
Dex's usual port 5556 so it can't collide with other projects.
`npm start` checks that issuer first: it runs
`docker compose up -d dex` (also `npm run dex`) when nothing
answers, and refuses to start if a different Dex holds the port.
If Docker isn't available it starts anyway, without host sign-in. Sign-in is cookie-free:
the browser runs the OIDC code flow with PKCE
(`angular-oauth2-oidc`), keeps its tokens in `localStorage` and
sends the ID token as `Authorization: Bearer`. The server holds no
session; it verifies the token against Dex's JWKS. Players join
with seat tokens or PINs, never with an account. `npm start` serves
the app on :4200; if Dex runs elsewhere, set `OIDC_ISSUER` (then
`npm start` only checks it) and `OIDC_CLIENT_ID`.

Sign in with the static Dex user `host@example.com` / `password`
(configured in `dev/dex/config.yaml`). To use real identity
providers, add Dex connectors (GitHub, Google, etc.) there.

Players don't need accounts. Creating a game opens its lobby, which
works like a party-game screen. The QR code and the 9-digit PIN are
always shown, and a fresh invite replaces each one before it expires
(after 15 minutes).

- The host has no seat at first. They can choose **Join on this
  device** to play from the same screen, or leave it as the shared
  board.
- Before the start, every seated player can change their name and
  mascot, or leave the game. Names must be unique.
- **Start game** needs at least two seated players. When it starts,
  every lobby moves on by itself: seated devices go to
  `/acquire/:table/play` and the rest go to `/acquire/:table/watch`.

## Configuration

| Variable             | Default                                                              |
| -------------------- | -------------------------------------------------------------------- |
| `PORT`               | `4000`                                                               |
| `HOST`               | `0.0.0.0`                                                            |
| `DATA_DIR`           | `data` (SQLite database)                                             |
| `GAME_IDLE_MINUTES`  | `15` (delete idle games)                                             |
| `PUBLIC_URL`         | `http://localhost:4200`                                              |
| `SITE_TITLE`         | `package.json` name (`acquire`); used in navigation and browser tabs |
| `ALLOWED_HOSTS`      | extra SSR hosts, comma-sep.                                          |
| `SESSION_SECRET`     | random per start (set it!)                                           |
| `OIDC_ISSUER`        | `http://localhost:4556/dex`                                          |
| `OIDC_CLIENT_ID`     | `acquire`                                                            |
| `GAME_PROMPTS_TITLE` | `Game of Prompts` (display)                                          |
| `PROMPTS_ADMINS`     | OIDC `sub`s/emails (comma-sep.) who may manage prompts decks         |

## Game of Prompts

A party game of prompt and answer cards (`prompts` slug; internal
name `game-of-prompts`, engine entry point
`engine/game-of-prompts`). It uses no official branding; the title
shown in the UI comes from `GAME_PROMPTS_TITLE`. Decks, cards and
settings live in `prompts_*` tables. Prompt text uses `{0}`, `{1}`
placeholders for blanks, and the server derives the number of
answers to pick from them. Each game stores a seeded shuffle, so
no card repeats before the piles run out. Settings: hand size
(5-15, default 10), win score, and the Rando Cardrissian house
rule. Players can drag cards into blanks or, for accessibility,
choose them in dropdowns.
In the play and watch views, open **Preferences** to hide the
navigation bar for Prompts on this browser.

Every game's **Preferences** panel also has **Keep the screen on**, for
tablets used as a controller or a shared board. While a game page
is open it loops a tiny silent, invisible video
(`projects/web/public/keep-awake.{webm,mp4}`) and takes a screen
Wake Lock where the browser supports one. If the browser blocks
playback after a reload, the next tap anywhere starts it again.

Users listed in `PROMPTS_ADMINS` get a deck manager at
`/prompts/admin` (create decks, add and retire cards, edit the
attribution, which is hidden when blank). The built-in deck is
seeded from `projects/web/src/server/prompts/data/core-ca.json`
(Canadian-edition print-and-play cards, CC BY-NC-SA 2.0). Regenerate
it from the PDF with `tools/import-cards.mjs`, which reads OCR
output; run Tesseract through Docker
(`jitesoft/tesseract-ocr`) rather than installing it. There is no
MCP endpoint for this game yet.

New engine entry points must also be mapped in
`projects/web/tsconfig.app.json` and `tsconfig.spec.json` `paths`.

## Production without Docker

```bash
npm run build
SESSION_SECRET=… PUBLIC_URL=https://… npm run serve:ssr:web
```

To build the image locally: `docker build -t acquire .`

### Home page screenshots

The home page shows the images in
`projects/web/public/screenshots/<gameSlug>/*.{jpg,jpeg,png}` for
each game, sorted by file name. The server scans the browser dist
folder once at startup and returns full URLs (based on
`PUBLIC_URL`) in `/api/games`. A game with no folder gets an empty
list. Restart the server after adding images, and rebuild if you
are serving from `dist`.

`npm run screenshots` (`tools/screenshots.mjs`) regenerates them.
It starts the built server on a throwaway database, plays games
with bots and captures the Acquire board, player and merger
screens and the prompts answer, judging and scores screens.
The Docker build runs this script and includes the generated images.
To regenerate them locally and include them in `dist`:

```bash
npm run build && npm run screenshots && npm run build
```

`GAMES=prompts` limits it to some games (comma-separated);
`CHROME_PATH`, `PORT` (4338) and `OUT_DIR` are also read. The
Prompts screenshots use a demo deck and hide site navigation.

## Quality

```bash
npm run lint
npm run format:check
npx ng test engine --watch=false
npx ng test web --watch=false
```

## Testing tools

Scripts in [`tools/`](tools) help test the running app without Dex
or real players.

- `npm run ui:check` (`tools/ui-check.mjs`) needs a build, so run
  `npm run build` first. It starts the built server on port 4318
  with a throwaway database. It first checks the host lobby: the
  invite shows without a click, and joining on this device,
  renaming, leaving and starting to `/play` or `/watch` all work.
  Then it seats the host and a bot and plays the host's turns in
  headless Chrome at phone size. It checks that the action panel
  scrolls into view each turn, tiles can be placed from
  the action panel, panels collapse and stay collapsed, and the hide
  navigation / hide board / keep screen on preferences work. It
  also fast-forwards a
  separate three-player game to a dispose-stock decision and
  screenshots that panel (`dispose-stock.png`). Screenshots are saved to
  `/tmp/acquire-ui-check`. Set `CHROME_PATH` if Chrome isn't at
  `/usr/bin/google-chrome`; `PORT`, `OUT_DIR` and `TURNS` are also
  read.
- `node tools/prompts-check.mjs` (needs a build): plays rounds of
  the prompts game in headless Chrome, covering drag and drop,
  tap-to-assign, the dropdown mode and judging. Screenshots go to
  `/tmp/prompts-check` (`CHROME_PATH`, `PORT`, `OUT_DIR` apply).
- `tools/dev.mjs` (`npm start`): runs `ng serve web`. It refuses to
  start if the dev WebSocket port (`ACQUIRE_DEV_WS_PORT`, 4001) is
  taken, and reports when that listener answers a health check.
- `tools/seed.mjs`: helpers for other scripts. `seedGame()` creates a
  game as a host signed in with an ID token minted by
  `startFakeOidc()` (an in-process OIDC issuer; start the server
  with `OIDC_ISSUER` set to its URL), seats the host unless `seatHost: false`, and
  seats guests through an invite. `runBot()` seats a bot that plays
  simple legal moves over the WebSocket. `startGame(base, game)`
  starts a game that `seedGame()` returned. Both take a `gameSlug`
  (default `acquire`).
  Put the host's seat grant in localStorage as
  `acquire.seat.<tableId>` to open the game in a browser as the host.
