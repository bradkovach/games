// Renders home-page screenshots for every game into
// projects/web/public/screenshots/<slug>/, where the server finds
// them (GameSummary.screenshots). Boots the built server on a
// throwaway database with a fake OIDC issuer, fabricates scenarios
// with bots, then captures them in headless Chrome. Run it before
// building the Docker image (which runs its own `npm run build`)
// so the images ship in the bundle:
//
//   npm run build && npm run screenshots && docker build .
//
// Rebuild locally to serve fresh images from dist without Docker.
//
// Env: CHROME_PATH (default /usr/bin/google-chrome), PORT (4338),
// OUT_DIR (projects/web/public/screenshots), GAMES (comma-separated
// slugs, default all).
import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

import {
  connect,
  mergerMove,
  seedGame,
  sleep,
  startFakeOidc,
  startGame,
} from './seed.mjs';

const CHROME =
  process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const PORT = Number(process.env.PORT ?? 4338);
const OUT =
  process.env.OUT_DIR ?? 'projects/web/public/screenshots';
const BASE = `http://127.0.0.1:${PORT}`;
const SERVER = 'dist/web/server/server.mjs';
const VIEWPORT = { height: 900, width: 1600 };
const GUESTS = ['Alice', 'Bob', 'Cy'];

let issuer;

async function bootServer() {
  if (!existsSync(SERVER)) {
    throw new Error(`${SERVER} is missing; run npm run build`);
  }
  const dataDir = mkdtempSync(join(tmpdir(), 'acquire-shots-'));
  const server = spawn('node', [SERVER], {
    env: {
      ...process.env,
      DATA_DIR: dataDir,
      HOST: '127.0.0.1',
      OIDC_CLIENT_ID: 'acquire',
      OIDC_ISSUER: issuer.issuer,
      PORT: String(PORT),
      PROMPTS_ADMINS: 'screenshot-deck-author',
      PUBLIC_URL: BASE,
      SESSION_SECRET: 'screenshots',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) break;
    } catch {
      // Not listening yet.
    }
    await sleep(200);
  }
  return () => {
    server.kill();
    rmSync(dataDir, { force: true, recursive: true });
  };
}

/**
 * A browser context signed in as the host, holding `seat` (if any)
 * the way the app stores it.
 */
async function hostContext(browser, game, seat = game.host) {
  const context = await browser.newContext({
    colorScheme: 'dark',
    viewport: VIEWPORT,
  });
  const claims = JSON.parse(
    Buffer.from(
      game.token.split('.')[1],
      'base64url',
    ).toString(),
  );
  const expires = String(claims.exp * 1000);
  const items = {
    access_token: game.token,
    // The site's own nav bar would repeat inside the home banner.
    'acquire.hideNav': 'true',
    expires_at: expires,
    id_token: game.token,
    id_token_claims_obj: JSON.stringify(claims),
    id_token_expires_at: expires,
    'prompts.hideNav': 'true',
  };
  if (seat) {
    items[`acquire.seat.${game.tableId}`] = JSON.stringify(seat);
  }
  await context.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries))
      localStorage.setItem(k, v);
  }, items);
  return context;
}

/** Clears a game's old images and returns a saver for new ones. */
function output(slug) {
  const dir = join(OUT, slug);
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) {
    if (/\.(jpe?g|png)$/i.test(f)) rmSync(join(dir, f));
  }
  let n = 0;
  return async (page, name) => {
    await sleep(600);
    if (await page.locator('header.topbar').count()) {
      throw new Error(
        `Navigation should be hidden in ${slug}/${name}`,
      );
    }
    const path = join(dir, `${++n}-${name}.jpg`);
    await page.screenshot({ path, quality: 80, type: 'jpeg' });
    console.log(`wrote ${path}`);
  };
}

/**
 * Plays acquire with bots in every seat (the host's included) until
 * `stopWhen(view)` holds on the host's turn, then leaves the game
 * paused there. Returns the game, or null after `tries`.
 */
async function fastForward(stopWhen, tries = 10) {
  for (let i = 0; i < tries; i++) {
    const game = await seedGame({
      base: BASE,
      guests: GUESTS,
      issuer,
    });
    const seats = [game.host, ...game.guests];
    const sockets = [];
    let stopped = false;
    const reached = new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 60000);
      seats.forEach((grant, index) => {
        let lastSeq = -1;
        sockets.push(
          connect(BASE, grant, ({ seq, view }, send) => {
            if (stopped) return;
            const { phase } = view;
            if (phase.kind === 'gameOver') {
              clearTimeout(timer);
              resolve(false);
              return;
            }
            if (phase.playerId !== grant.playerId) return;
            if (seq === lastSeq) return;
            lastSeq = seq;
            if (index === 0 && stopWhen(view)) {
              stopped = true;
              clearTimeout(timer);
              resolve(true);
              return;
            }
            const command = mergerMove(view);
            if (command) send({ type: 'command', command });
          }),
        );
      });
    });
    await startGame(BASE, game);
    const found = await reached;
    stopped = true;
    for (const socket of await Promise.all(sockets)) {
      socket.close();
    }
    if (found) return game;
  }
  return null;
}

async function acquire(browser) {
  const save = output('acquire');
  const midgame = await fastForward((view) => {
    const active = view.chains.filter((c) => c.active);
    return (
      view.phase.kind === 'placeTile' &&
      active.length >= 4 &&
      Object.keys(view.board).length >= 40
    );
  });
  if (!midgame) throw new Error('acquire: no midgame reached');
  const context = await hostContext(browser, midgame, null);
  const page = await context.newPage();
  await page.goto(`${BASE}/acquire/${midgame.tableId}/watch`);
  await page.waitForSelector('.frame');
  await save(page, 'board');
  await context.close();

  const seated = await hostContext(browser, midgame);
  const play = await seated.newPage();
  await play.goto(`${BASE}/acquire/${midgame.tableId}/play`);
  await play.waitForSelector('.actions.attention');
  await save(play, 'player');
  await seated.close();

  const merger = await fastForward(
    (view) => view.phase.kind === 'disposeStock',
  );
  if (merger) {
    const ctx = await hostContext(browser, merger);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/acquire/${merger.tableId}/play`);
    await p.waitForSelector('table.dispose');
    await save(p, 'merger');
    await ctx.close();
  } else {
    console.warn('acquire: no merger decision reached; skipped');
  }
}

/** Plays when able; judges a random answer when czar. */
function promptsBot(grant) {
  return connect(BASE, grant, ({ view }, send) => {
    const me = view.players?.find(
      (p) => p.id === grant.playerId,
    );
    if (!me) return;
    if (
      view.phase === 'playing' &&
      !me.isCzar &&
      !me.hasPlayed
    ) {
      const cardIds = view.hand.slice(0, view.pick);
      setTimeout(
        () =>
          send({
            command: { cardIds, type: 'play' },
            type: 'command',
          }),
        200,
      );
    } else if (view.phase === 'judging' && me.isCzar) {
      const playIndex = Math.floor(
        Math.random() * view.plays.length,
      );
      setTimeout(
        () =>
          send({
            command: { playIndex, type: 'judge' },
            type: 'command',
          }),
        400,
      );
    }
  });
}

async function createDemoDeck() {
  const token = await issuer.mint({
    id: 'screenshot-deck-author',
  });
  const response = await fetch(`${BASE}/api/prompts/decks`, {
    body: JSON.stringify({
      prompts: [
        'Tonight’s surprise guest: {0}.',
        'Every road trip needs {0}.',
        'The museum just opened a whole wing dedicated to {0}.',
        'The secret ingredient in my award-winning soup is {0}.',
        'Coming soon to a theater near you: {0}.',
        'My five-year plan begins with {0}.',
      ],
      responses: [
        'a tiny parade of',
        'a suspicious number of',
        'a book club for',
        'a museum full of',
        'a talent show starring',
        'a strongly worded letter about',
      ].flatMap((start) =>
        [
          'moon rocks',
          'sleepy penguins',
          'old socks',
          'garden gnomes',
          'invisible robots',
          'runaway pancakes',
          'dancing potatoes',
          'retired superheroes',
          'cardboard castles',
          'rubber ducks',
        ].map((end) => `${start} ${end}`),
      ),
      title: 'Screenshot demo',
    }),
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error(
      `Could not create demo deck: ${await response.text()}`,
    );
  }
  return (await response.json()).id;
}

async function prompts(browser) {
  const deckId = await createDemoDeck();
  const save = output('prompts');
  const game = await seedGame({
    base: BASE,
    gameSlug: 'prompts',
    guests: GUESTS,
    issuer,
    settings: {
      deckIds: [deckId],
      handSize: 10,
      rando: true,
      winScore: 10,
    },
  });
  const bots = await Promise.all(game.guests.map(promptsBot));
  await startGame(BASE, game);
  const context = await hostContext(browser, game);
  const page = await context.newPage();
  await page.goto(`${BASE}/prompts/${game.tableId}/play`);
  await page.waitForSelector('.prompt');

  const shot = new Set();
  let rounds = 0;
  const until = Date.now() + 120_000;
  while (shot.size < 3 && Date.now() < until) {
    if (await page.$('app-answer-builder .slot')) {
      const blanks = await page.locator('.slot').count();
      for (let i = 0; i < blanks; i++) {
        await page.locator('.tray .card').first().click();
        await sleep(150);
      }
      if (!shot.has('answer')) {
        shot.add('answer');
        await save(page, 'answer');
      }
      await page.click(
        'app-answer-builder button:has-text("Play")',
      );
    } else if (
      await page.$('button:has-text("Pick this one")')
    ) {
      if (!shot.has('judging')) {
        shot.add('judging');
        await save(page, 'judging');
      }
      await page.click('button:has-text("Pick this one")');
    } else if (await page.$('button:has-text("Next round")')) {
      rounds++;
      if (rounds >= 3 && !shot.has('scores')) {
        shot.add('scores');
        await save(page, 'scores');
      }
      await page.click('button:has-text("Next round")');
    }
    await sleep(300);
  }
  for (const bot of bots) bot.close();
  await context.close();
  if (shot.size < 3) {
    throw new Error(`prompts: only captured ${[...shot]}`);
  }
}

const SCENARIOS = { acquire, prompts };

async function main() {
  const only =
    process.env.GAMES?.split(',') ?? Object.keys(SCENARIOS);
  issuer = await startFakeOidc();
  const stop = await bootServer();
  const browser = await chromium.launch({
    args: ['--no-sandbox'],
    executablePath: CHROME,
  });
  try {
    for (const slug of only) {
      if (!SCENARIOS[slug])
        throw new Error(`unknown game ${slug}`);
      await SCENARIOS[slug](browser);
    }
  } finally {
    await browser.close();
    stop();
    await issuer.close();
  }
}

await main();
