// `npm start`: runs `ng serve web` with the game WebSocket listener
// the dev proxy forwards /ws to (see projects/web/src/server.ts).
// Refuses to start if that port is already taken, then waits for the
// listener to answer a health check and reports when it is online.
//
// Env: ACQUIRE_DEV_WS_PORT (4001), DEV_PORT (4200), DATA_DIR
// (data/acquire).
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const WS_PORT = Number(process.env.ACQUIRE_DEV_WS_PORT ?? 4001);
const DEV_PORT = Number(process.env.DEV_PORT ?? 4200);
const TIMEOUT_MS = 120_000;

function portFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, '127.0.0.1', () =>
      probe.close(() => resolve(true)),
    );
  });
}

async function healthy(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

if (!(await portFree(WS_PORT))) {
  console.error(
    `Port ${WS_PORT} (game WebSockets) is already in use, likely by an earlier dev server. Stop it or set ACQUIRE_DEV_WS_PORT.`,
  );
  process.exit(1);
}

const ng = spawn(
  'npx',
  ['ng', 'serve', 'web', ...process.argv.slice(2)],
  {
    env: {
      ...process.env,
      ACQUIRE_DEV_WS_PORT: String(WS_PORT),
      DATA_DIR: process.env.DATA_DIR ?? 'data/acquire',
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
