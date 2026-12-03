// `npm start`: runs `ng serve web` with the game WebSocket listener
// the dev proxy forwards /ws to (see projects/web/src/server.ts).
// Refuses to start if that port is already taken, then waits for the
// listener to answer a health check and reports when it is online.
// Also makes sure the dev Dex (compose.yml, port 4556) is up and is
// the issuer the server expects, starting it with docker compose.
//
// Env: ACQUIRE_DEV_WS_PORT (4001), DEV_PORT (4200), DATA_DIR
// (data/acquire), OIDC_ISSUER (http://localhost:4556/dex; when
// set, Dex is checked but not started).
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const WS_PORT = Number(process.env.ACQUIRE_DEV_WS_PORT ?? 4001);
const DEV_PORT = Number(process.env.DEV_PORT ?? 4200);
const DEFAULT_ISSUER = 'http://localhost:4556/dex';
const ISSUER = process.env.OIDC_ISSUER?.trim() || DEFAULT_ISSUER;
const TIMEOUT_MS = 120_000;
const DEX_TIMEOUT_MS = 30_000;

/** The issuer the server at `ISSUER` reports, or null if down. */
async function discoveredIssuer() {
  try {
    const response = await fetch(
      `${ISSUER}/.well-known/openid-configuration`,
      { signal: AbortSignal.timeout(2000) },
    );
    return response.ok ? (await response.json()).issuer : null;
  } catch {
    return null;
  }
}

/** Starts the compose Dex if needed; false if sign-in won't work. */
async function ensureDex() {
  let found = await discoveredIssuer();
  if (found === null && ISSUER === DEFAULT_ISSUER) {
    console.log('Starting Dex (docker compose up -d dex)…');
    const up = spawnSync(
      'docker',
      ['compose', 'up', '-d', 'dex'],
      {
        stdio: 'inherit',
      },
    );
    if (up.status !== 0) {
      console.warn(
        `Could not start Dex (${up.error?.message ?? `exit ${up.status}`}); host sign-in won't work. Is Docker running?`,
      );
      return false;
    }
    const until = Date.now() + DEX_TIMEOUT_MS;
    while (found === null && Date.now() < until) {
      await sleep(500);
      found = await discoveredIssuer();
    }
  }
  if (found === null) {
    console.warn(
      `Dex is not answering at ${ISSUER}; host sign-in won't work.`,
    );
    return false;
  }
  if (found !== ISSUER) {
    console.error(
      `${ISSUER} is served by a different OIDC issuer (${found}), likely another project's Dex. Stop it, or set OIDC_ISSUER.`,
    );
    process.exit(1);
  }
  console.log(`Dex online at ${ISSUER}`);
  return true;
}

async function healthy(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

function portFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, '127.0.0.1', () =>
      probe.close(() => resolve(true)),
    );
  });
}

if (!(await portFree(WS_PORT))) {
  console.error(
    `Port ${WS_PORT} (game WebSockets) is already in use, likely by an earlier dev server. Stop it or set ACQUIRE_DEV_WS_PORT.`,
  );
  process.exit(1);
}

await ensureDex();

const ng = spawn(
  'npx',
  ['ng', 'serve', 'web', ...process.argv.slice(2)],
  {
    env: {
      ...process.env,
      ACQUIRE_DEV_WS_PORT: String(WS_PORT),
      DATA_DIR: process.env.DATA_DIR ?? 'data/acquire',
      OIDC_ISSUER: ISSUER,
    },
    stdio: 'inherit',
  },
);
ng.on('exit', (code) => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => ng.kill(signal));
}

// The server module loads on the first request, which is what
// opens the WebSocket listener, so poke the dev server as well.
const until = Date.now() + TIMEOUT_MS;
while (Date.now() < until) {
  await healthy(`http://127.0.0.1:${DEV_PORT}/api/health`);
  if (await healthy(`http://127.0.0.1:${WS_PORT}/api/health`)) {
    console.log(
      `\nGame WebSocket listener online on :${WS_PORT} (proxied at /ws)`,
    );
    break;
  }
  await sleep(1000);
}
if (Date.now() >= until) {
  console.error(
    `\nGame WebSocket listener did not come online on :${WS_PORT}; /ws will fail.`,
  );
}
