// Seeds games on a running Acquire server without Dex (fake OIDC issuer), and drives
// bot players over the WebSocket protocol. Shared by the tools in
// this directory (see "Testing tools" in the README).
import { startFakeOidc } from '../projects/web/src/server/fake-oidc.ts';

export { startFakeOidc };

async function post(base, url, body, headers = {}) {
  const res = await fetch(base + url, {
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
    method: 'POST',
  });
  const json = await res.json();
  if (!res.ok)
    throw new Error(`${url}: ${JSON.stringify(json)}`);
  return json;
}

/**
 * Creates a game as the host and seats `guests` through an invite.
 * With `seatHost` the host also takes a seat, as "Join on this
 * device" does. Seat grants look like { gameSlug, playerId, seatToken, tableId }
 * and can be put in localStorage as `acquire.seat.<tableId>`; `host`
 * is null when the host has no seat. `token` is the host's ID token (mint it with an `issuer` from
 * `startFakeOidc`, which the server must use as `OIDC_ISSUER`).
 */
export async function seedGame({
  base,
  guests = ['Bob'],
  seatHost = true,
  gameSlug = 'acquire',
  issuer,
  settings = {},
}) {
  const token = await issuer.mint({ id: 'host1', name: 'Hana' });
  const auth = { authorization: `Bearer ${token}` };
  const { tableId } = await post(
    base,
    `/api/games/${gameSlug}`,
    settings,
    auth,
  );
  const host = seatHost
    ? await post(
        base,
        `/api/games/${gameSlug}/${tableId}/seat`,
        { name: 'Hana' },
        auth,
      )
    : null;
  const invite = await post(
    base,
    `/api/games/${gameSlug}/${tableId}/invites`,
    {},
    auth,
  );
  const seats = [];
  for (const name of guests) {
    seats.push(
      await post(base, '/api/join', { code: invite.pin, name }),
    );
  }
  return {
    gameSlug,
    guests: seats,
    host,
    invite,
    tableId,
    token,
  };
}

/** Opens a seated WebSocket; `onState` gets every state message. */
export function connect(base, grant, onState = () => {}) {
  const ws = new WebSocket(
    `${base.replace(/^http/, 'ws')}/ws/${grant.gameSlug}/${grant.tableId}`,
  );
  let n = 0;
  const send = (message) =>
    ws.send(JSON.stringify({ id: `m${n++}`, ...message }));
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    if (message.type === 'state') onState(message, send);
  });
  return new Promise((resolve, reject) => {
    ws.addEventListener('error', reject);
    ws.addEventListener('open', () => {
      ws.send(
        JSON.stringify({
          type: 'hello',
          seatToken: grant.seatToken,
        }),
      );
      resolve({ close: () => ws.close(), send });
    });
  });
}

/** Starts a game as its host; pass what `seedGame` returned. */
export async function startGame(
  base,
  { gameSlug = 'acquire', tableId, token },
) {
  await post(
    base,
    `/api/games/${gameSlug}/${tableId}/start`,
    {},
    {
      authorization: `Bearer ${token}`,
    },
  );
}

/** A simple legal move: first playable tile, no purchases. */
export function simpleMove(view) {
  const { phase } = view;
  switch (phase.kind) {
    case 'buyStock':
      return {
        type: 'endTurn',
        discardDead: true,
        purchases: {},
      };
    case 'chooseAcquired':
      return {
        type: 'chooseAcquired',
        chain: phase.candidates[0],
      };
    case 'chooseSurvivor':
      return {
        type: 'chooseSurvivor',
        chain: phase.candidates[0],
      };
    case 'disposeStock':
      return { type: 'disposeStock', sell: 0, trade: 0 };
    case 'foundChain':
      return {
        type: 'foundChain',
        chain: view.chains.find((c) => !c.active).chain,
      };
    case 'placeTile': {
      const tile = view.me.hand.find(
        (t) => t.status === 'playable',
      );
      return tile
        ? { type: 'placeTile', tile: tile.tile }
        : { type: 'passPlacement' };
    }
    default:
      return null;
  }
}

/** Like simpleMove, but varies tiles and buys stock so mergers happen. */
export function mergerMove(view) {
  const { phase } = view;
  if (phase.kind === 'placeTile') {
    const playable = view.me.hand.filter(
      (t) => t.status === 'playable',
    );
    if (playable.length === 0) return { type: 'passPlacement' };
    const pick =
      playable[Math.floor(Math.random() * playable.length)];
    return { type: 'placeTile', tile: pick.tile };
  }
  if (phase.kind === 'buyStock') {
    const purchases = {};
    let left = 3;
    let cash = view.me.cash;
    for (const c of view.chains) {
      if (!c.active || left === 0) continue;
      const n = Math.min(
        left,
        c.bank,
        Math.floor(cash / c.price),
      );
      if (n > 0) {
        purchases[c.chain] = n;
        left -= n;
        cash -= n * c.price;
      }
    }
    return { type: 'endTurn', discardDead: true, purchases };
  }
  return simpleMove(view);
}

/** Seats a bot that answers its own turns after `delayMs`. */
export function runBot(
  base,
  grant,
  { delayMs = 300, move = simpleMove } = {},
) {
  let lastSeq = -1;
  return connect(base, grant, ({ seq, view }, send) => {
    if (view.phase?.playerId !== grant.playerId) return;
    if (seq === lastSeq) return;
    lastSeq = seq;
    const command = move(view);
    if (command) {
      setTimeout(
        () => send({ type: 'command', command }),
        delayMs,
      );
    }
  });
}

export const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));
