// Headless-Chrome check of the prompts game. Boots the built server
// (npm run build first) on a throwaway data dir, seats the host in
// the browser plus two bots, and plays rounds through the page: one
// by dragging a card into its slot, one with the accessible
// dropdowns and the rest by tapping. Screenshots go to OUT_DIR.
//
//   node tools/prompts-check.mjs
//
// Env: CHROME_PATH (default /usr/bin/google-chrome), PORT (4328),
// OUT_DIR (/tmp/prompts-check).
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

import {
  connect,
  seedGame,
  sleep,
  startFakeOidc,
} from './seed.mjs';

const CHROME =
  process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const PORT = Number(process.env.PORT ?? 4328);
const OUT = process.env.OUT_DIR ?? '/tmp/prompts-check';
const BASE = `http://127.0.0.1:${PORT}`;
const ROUNDS = 4;

const failures = [];
function check(ok, message) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
}

async function waitFor(predicate, timeout = 8000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (await predicate()) return true;
    await sleep(100);
  }
  return false;
}

/** Plays whenever it can; judges the first answer when czar. */
function runBot(grant) {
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
            type: 'command',
            command: { cardIds, type: 'play' },
          }),
        150,
      );
    } else if (view.phase === 'judging' && me.isCzar) {
      setTimeout(
        () =>
          send({
            type: 'command',
            command: { playIndex: 0, type: 'judge' },
          }),
        300,
      );
    }
  });
}

async function drag(page, from, to) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 10, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, {
    steps: 10,
  });
  await page.mouse.up();
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const issuer = await startFakeOidc();
  const dataDir = mkdtempSync(join(tmpdir(), 'prompts-ui-'));
  const server = spawn('node', ['dist/web/server/server.mjs'], {
    env: {
      ...process.env,
      DATA_DIR: dataDir,
      GAME_PROMPTS_TITLE: 'Check Prompts',
      HOST: '127.0.0.1',
      OIDC_CLIENT_ID: 'acquire',
      OIDC_ISSUER: issuer.issuer,
      PORT: String(PORT),
      PUBLIC_URL: BASE,
      SESSION_SECRET: 'prompts-check',
    },
    stdio: 'ignore',
  });
  const browser = await chromium.launch({
    args: ['--no-sandbox'],
    executablePath: CHROME,
  });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(`${BASE}/api/health`)).ok) break;
      } catch {
        // Not listening yet.
      }
      await sleep(200);
    }
    await run(browser, issuer);
  } finally {
    await browser.close();
    server.kill();
    await issuer.close();
    rmSync(dataDir, { force: true, recursive: true });
  }
  if (failures.length) {
    console.error(`${failures.length} check(s) failed`);
    process.exit(1);
  }
}

async function run(browser, issuer) {
  const game = await seedGame({
    base: BASE,
    gameSlug: 'prompts',
    guests: ['Gus', 'Ivy'],
    issuer,
    seatHost: false,
    settings: { handSize: 5, rando: true, winScore: 3 },
  });
  const title = await (
    await fetch(`${BASE}/api/games/prompts`)
  ).json();
  check(
    title.title === 'Check Prompts',
    'title is configurable',
  );

  const context = await browser.newContext({
    viewport: { height: 900, width: 1100 },
  });
  const claims = JSON.parse(
    Buffer.from(
      game.token.split('.')[1],
      'base64url',
    ).toString(),
  );
  const expires = String(claims.exp * 1000);
  await context.addInitScript(
    (items) => {
      for (const [k, v] of Object.entries(items))
        localStorage.setItem(k, v);
    },
    {
      access_token: game.token,
      expires_at: expires,
      id_token: game.token,
      id_token_claims_obj: JSON.stringify(claims),
      id_token_expires_at: expires,
    },
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/prompts/${game.tableId}`);
  await page.waitForSelector('.players');
  await page.fill('.seat input[name=name]', 'Hana');
  await page.click('.seat button[type=submit]');
  await page.waitForSelector('.you');
  const bots = [];
  for (const grant of game.guests)
    bots.push(await runBot(grant));
  await page.click('button.start');
  check(
    await waitFor(() => page.url().endsWith('/play')),
    'host starts into the play screen',
  );
  await page.waitForSelector('.prompt');
  const nav = page.locator('header.topbar');
  await nav.waitFor({ state: 'visible' });
  await page.getByText('Preferences', { exact: true }).click();
  await page.getByLabel('Hide the navigation bar').check();
  await nav.waitFor({ state: 'detached' });
  await page.reload();
  await page.waitForSelector('.prompt');
  await page.getByText('Preferences', { exact: true }).click();
  check(
    (await page
      .getByLabel('Hide the navigation bar')
      .isChecked()) && (await nav.count()) === 0,
    'hidden navigation persists across reloads',
  );
  await page.getByLabel('Hide the navigation bar').uncheck();
  await nav.waitFor({ state: 'visible' });
  await page.getByText('Preferences', { exact: true }).click();
  await page.screenshot({ path: `${OUT}/first-round.png` });
  check(
    (await page.textContent('aside')).includes('Rando'),
    'Rando is shown as a scored player',
  );

  let played = 0;
  const until = Date.now() + 90_000;
  while (played < ROUNDS && Date.now() < until) {
    if (await page.$('app-answer-builder')) {
      const slots = page.locator('.slot');
      if (played === 0 && (await slots.count()) > 0) {
        await drag(
          page,
          page.locator('.tray .card').first(),
          slots.first(),
        );
        check(
          await waitFor(
            async () =>
              (await page.locator('.slot .card').count()) === 1,
          ),
          'dragging a card fills a slot',
        );
        await page.screenshot({ path: `${OUT}/dragged.png` });
        await page.locator('.slot .card').first().click();
        check(
          await waitFor(
            async () =>
              (await page.locator('.slot .card').count()) === 0,
          ),
          'tapping a slotted card returns it',
        );
      }
      if (played === 1) {
        await page.getByLabel('Choose with dropdowns').check();
        await page.waitForSelector('app-answer-builder select');
        const selects = page.locator(
          'app-answer-builder select',
        );
        const n = await selects.count();
        if (n > 1) {
          await selects.nth(0).selectOption({ index: 1 });
          const taken = await selects
            .nth(1)
            .locator('option:disabled')
            .count();
          check(
            taken === 1,
            'a chosen card is disabled elsewhere',
          );
        }
        for (let i = 0; i < n; i++)
          await selects.nth(i).selectOption({ index: i + 1 });
        await page.screenshot({ path: `${OUT}/dropdowns.png` });
        await page.click('button:has-text("Play")');
      } else {
        const toggle = page.getByLabel('Choose with dropdowns');
        if (await toggle.isChecked()) await toggle.click();
        await page.waitForSelector('.slot');
        const blanks = await page.locator('.slot').count();
        for (let i = 0; i < blanks; i++) {
          await page.locator('.tray .card').first().click();
          await sleep(150);
        }
        await page.click('button:has-text("Play")');
      }
      played++;
      await sleep(300);
    } else if (
      await page.$('button:has-text("Pick this one")')
    ) {
      await page.screenshot({ path: `${OUT}/judging.png` });
      await page.click('button:has-text("Pick this one")');
    } else if (await page.$('button:has-text("Next round")')) {
      await page.screenshot({ path: `${OUT}/round-over.png` });
      await page.click('button:has-text("Next round")');
    } else if (await page.$('text=Game over')) {
      break;
    }
    await sleep(300);
  }
  check(
    played >= 2,
    `host played ${played} round(s) through the UI`,
  );
  const scores = await page.$$eval('.players strong', (els) =>
    els.map((e) => Number(e.textContent)),
  );
  check(
    scores.some((s) => s > 0),
    `scores update (${scores.join(', ')})`,
  );
  check(
    errors.length === 0,
    `no page errors ${errors.join('; ')}`,
  );
  for (const bot of bots) bot.close();
  await context.close();
}

await main();
