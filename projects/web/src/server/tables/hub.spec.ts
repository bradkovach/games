import {
  PlayerView,
  PublicView,
} from '@bradkovach/engines/acquire';

import type { AcquireServerMessage as ServerMessage } from '../../shared/acquire';

import { acquireModule } from '../acquire';
import { type Connection, TableHub } from './hub';
import { TableStore } from './store';

function listener(playerId: null | string) {
  const messages: ServerMessage[] = [];
  const connection: Connection = {
    playerId,
    send: (m) => messages.push(m as ServerMessage),
  };
  const lastView = () => {
    const states = messages.filter((m) => m.type === 'state');
    return states.at(-1)?.view as PlayerView | PublicView;
  };
  return { connection, lastView, messages };
}

describe('TableHub', () => {
  const host = { id: 'u1', name: 'Host' };
  let store: TableStore;
  let hub: TableHub;

  beforeEach(() => {
    store = new TableStore(':memory:', [acquireModule]);
    hub = new TableHub(
      store,
      [acquireModule],
      'test-secret',
      'http://test',
    );
  });

  async function seatedGame(secretHoldings: boolean) {
    const { tableId: gameId } = hub.createTable(
      host,
      'acquire',
      {
        mode: 'classic',
        secretHoldings,
      },
    );
    const a = hub.seatHost(gameId, host.id, 'Host');
    const invite = await hub.invite(a.tableId, host.id);
    const b = hub.join(invite.pin, 'Guest');
    return { a, b, invite };
  }

  it('seats players via PIN and only lets the host start', async () => {
    const { a, b, invite } = await seatedGame(false);
    expect(invite.pin).toMatch(/^\d{3}-\d{3}-\d{3}$/);
    expect(invite.qrSvg).toContain('<svg');
    await expect(
      hub.invite(a.tableId, 'intruder'),
    ).rejects.toThrow('Only the host');

    expect(b.playerId).not.toBe(a.playerId);
    expect(() => hub.start(a.tableId, 'intruder')).toThrow(
      'Only the host',
    );

    const owner = listener(a.playerId);
    hub.connect(a.tableId, owner.connection);
    hub.start(a.tableId, host.id);
    expect(owner.lastView()).toBeDefined();
    expect(() => hub.start(a.tableId, host.id)).toThrow(
      'already started',
    );
    // Starting retires the PIN.
    expect(() => hub.join(invite.pin, 'Late')).toThrow(
      'invalid or expired',
    );
  });

  describe('tables', () => {
    it('moves through statuses and clears the PIN on start', async () => {
      const { a } = await seatedGame(false);
      expect(store.getTable(a.tableId)?.status).toBe('in_lobby');
      hub.start(a.tableId, host.id);
      expect(store.getTable(a.tableId)?.status).toBe('in_game');
      expect(
        hub.games().find((g) => g.slug === 'acquire'),
      ).toMatchObject({ inGame: 1, inLobby: 0 });
    });

    it('patches settings for the host while in the lobby only', async () => {
      const { a } = await seatedGame(false);
      expect(() =>
        hub.patchTable(a.tableId, 'acquire', 'intruder', {
          mode: 'tycoon',
        }),
      ).toThrow();
      expect(
        hub.patchTable(a.tableId, 'acquire', host.id, {
          mode: 'tycoon',
        }),
      ).toEqual({
        settings: { mode: 'tycoon', secretHoldings: false },
      });
      hub.start(a.tableId, host.id);
      expect(() =>
        hub.patchTable(a.tableId, 'acquire', host.id, {
          mode: 'classic',
        }),
      ).toThrow('already started');
    });

    it('treats a table under the wrong slug as missing', async () => {
      const { a } = await seatedGame(false);
      expect(hub.exists(a.tableId, 'acquire')).toBe(true);
      expect(hub.exists(a.tableId, 'other')).toBe(false);
      expect(() => hub.assertSlug(a.tableId, 'other')).toThrow(
        'not found',
      );
    });
  });

  it('persists events and replays them in a fresh hub', async () => {
    const { a } = await seatedGame(false);
    const owner = listener(a.playerId);
    hub.connect(a.tableId, owner.connection);
    hub.start(a.tableId, host.id);
    const before = owner.lastView() as PlayerView;

    const reloaded = new TableHub(
      store,
      [acquireModule],
      'test-secret',
      'http://t',
    );
    const again = listener(a.playerId);
    reloaded.connect(a.tableId, again.connection);
    expect(again.lastView()).toEqual(before);
  });

  it('keeps hands and holdings private per connection', async () => {
    const { a, b } = await seatedGame(true);
    const owner = listener(a.playerId);
    const guest = listener(b.playerId);
    const spectator = listener(null);
    for (const l of [owner, guest, spectator]) {
      hub.connect(a.tableId, l.connection);
    }
    hub.start(a.tableId, host.id);

    const ownerView = owner.lastView() as PlayerView;
    const guestView = guest.lastView() as PlayerView;
    expect(ownerView.me.hand).toHaveLength(6);
    expect(guestView.me.id).toBe(b.playerId);
    expect(
      guestView.players.every(
        (p) => p.cash === undefined && p.stock === undefined,
      ),
    ).toBe(true);

    const ownerTiles = ownerView.me.hand.map((t) => t.tile);
    const leaked = (l: ReturnType<typeof listener>) =>
      JSON.stringify(
        l.messages.filter((m) => m.type === 'state'),
      );
    const draws = (l: ReturnType<typeof listener>) =>
      l.messages
        .flatMap((m) => (m.type === 'state' ? m.events : []))
        .filter((e) => e.type === 'tileDrawn');
    for (const e of draws(guest)) {
      if (e.playerId === a.playerId) {
        expect(e.tile).toBeUndefined();
      }
    }
    expect(
      draws(spectator).every((e) => e.tile === undefined),
    ).toBe(true);
    expect('me' in spectator.lastView()).toBe(false);
    expect(
      spectator
        .lastView()
        .players.every((p) => p.cash === undefined),
    ).toBe(true);
    for (const tile of ownerTiles) {
      expect(leaked(spectator)).not.toMatch(
        new RegExp(`"tile":${tile}\\b`),
      );
    }
  });

  describe('avatars', () => {
    const lobbyAvatars = (messages: ServerMessage[]) => {
      const lobby = messages
        .filter((m) => m.type === 'lobby')
        .at(-1);
      return lobby?.type === 'lobby'
        ? lobby.lobby.players.map((p) => p.avatar)
        : [];
    };

    it('keeps avatars distinct when joining', async () => {
      const { tableId: gameId } = hub.createTable(
        host,
        'acquire',
        {
          mode: 'classic',
          secretHoldings: false,
        },
      );
      hub.seatHost(gameId, host.id, 'Host', '⚓');
      const { pin } = await hub.invite(gameId, host.id);
      expect(() => hub.join(pin, 'Copycat', '⚓')).toThrow(
        'already taken',
      );
      hub.join(pin, 'Guest', '☕');
      hub.join(pin, 'Auto');
      expect(hub.avatarsTaken(pin)).toEqual(['⚓', '☕', '☀']);
    });

    it('lets players change avatars only in the lobby', async () => {
      const { a, b } = await seatedGame(false);
      const guest = listener(b.playerId);
      hub.connect(a.tableId, guest.connection);
      const [hostAvatar] = lobbyAvatars(guest.messages);

      hub.handle(a.tableId, guest.connection, {
        type: 'patchSeat',
        id: '1',
        avatar: hostAvatar as '☀',
      });
      expect(guest.messages.at(-1)).toMatchObject({
        type: 'error',
        message: 'That avatar is already taken',
      });

      hub.handle(a.tableId, guest.connection, {
        type: 'patchSeat',
        id: '2',
        avatar: '⛵',
      });
      expect(lobbyAvatars(guest.messages)).toEqual([
        hostAvatar,
        '⛵',
      ]);
      expect(store.listSeats(a.tableId)[1].avatar).toBe('⛵');

      const owner = listener(a.playerId);
      hub.connect(a.tableId, owner.connection);
      hub.start(a.tableId, host.id);
      hub.handle(a.tableId, guest.connection, {
        type: 'patchSeat',
        id: '4',
        avatar: '✈',
      });
      expect(guest.messages.at(-1)).toMatchObject({
        type: 'error',
        message: 'Seats are locked once the game starts',
      });
    });
  });

  describe('lobby seats', () => {
    const lastLobby = (messages: ServerMessage[]) => {
      const m = messages
        .filter((x) => x.type === 'lobby')
        .at(-1);
      return m?.type === 'lobby' ? m : undefined;
    };

    it('creates games without a seat and seats the host once', () => {
      const { tableId: gameId } = hub.createTable(
        host,
        'acquire',
        {
          mode: 'classic',
          secretHoldings: false,
        },
      );
      const watcher = listener(null);
      hub.connect(gameId, watcher.connection);
      expect(lastLobby(watcher.messages)?.lobby).toMatchObject({
        hostPlayerId: null,
        players: [],
      });
      expect(hub.hostStatus(gameId, host.id).isHost).toBe(true);
      expect(hub.hostStatus(gameId).isHost).toBe(false);
      expect(() =>
        hub.seatHost(gameId, 'intruder', 'Eve'),
      ).toThrow('Only the host');

      const seat = hub.seatHost(gameId, host.id, 'Captain');
      expect(lastLobby(watcher.messages)?.lobby).toMatchObject({
        hostPlayerId: seat.playerId,
        players: [{ id: seat.playerId, name: 'Captain' }],
      });
      expect(() =>
        hub.seatHost(gameId, host.id, 'Again'),
      ).toThrow('already have a seat');
      expect(() => hub.start(gameId, host.id)).toThrow();
    });

    it('applies a name and avatar patch all or nothing', async () => {
      const { a, b } = await seatedGame(false);
      const guest = listener(b.playerId);
      hub.connect(a.tableId, guest.connection);
      const patch = (patch: {
        name?: string;
        avatar?: '☀' | '⛵';
      }) =>
        hub.handle(a.tableId, guest.connection, {
          type: 'patchSeat',
          id: 'p',
          ...patch,
        });

      patch({});
      expect(guest.messages.at(-1)).toMatchObject({
        type: 'error',
        message: 'Nothing to change',
      });
      // The name is fine but the avatar is the host's: no change.
      patch({ name: 'Ziggy', avatar: '☀' });
      expect(guest.messages.at(-1)).toMatchObject({
        type: 'error',
      });
      expect(store.listSeats(a.tableId)[1].name).not.toBe(
        'Ziggy',
      );

      patch({ name: 'Ziggy', avatar: '⛵' });
      expect(store.listSeats(a.tableId)[1]).toMatchObject({
        name: 'Ziggy',
        avatar: '⛵',
      });
    });

    it('lets players rename themselves before the start', async () => {
      const { a, b } = await seatedGame(false);
      const guest = listener(b.playerId);
      hub.connect(a.tableId, guest.connection);
      expect(lastLobby(guest.messages)?.you).toBe(b.playerId);
      const rename = (id: string, name: string) =>
        hub.handle(a.tableId, guest.connection, {
          type: 'patchSeat',
          id,
          name,
        });

      rename('1', 'HOST');
      expect(guest.messages.at(-1)).toMatchObject({
        type: 'error',
        message: 'Another player already uses that name',
      });
      rename('2', 'Ziggy');
      expect(
        lastLobby(guest.messages)?.lobby.players[1].name,
      ).toBe('Ziggy');
      expect(store.listSeats(a.tableId)[1].name).toBe('Ziggy');

      hub.start(a.tableId, host.id);
      rename('3', 'Late');
      expect(guest.messages.at(-1)).toMatchObject({
        type: 'error',
        message: 'Seats are locked once the game starts',
      });
    });

    it('lets any player leave before the start', async () => {
      const { a, b, invite } = await seatedGame(false);
      const owner = listener(a.playerId);
      const guest = listener(b.playerId);
      hub.connect(a.tableId, owner.connection);
      hub.connect(a.tableId, guest.connection);

      hub.handle(a.tableId, guest.connection, {
        type: 'leave',
        id: '1',
      });
      expect(guest.messages).toContainEqual({
        type: 'ack',
        id: '1',
      });
      expect(guest.connection.playerId).toBeNull();
      expect(lastLobby(guest.messages)?.you).toBeNull();
      expect(
        lastLobby(owner.messages)?.lobby.players.map(
          (p) => p.id,
        ),
      ).toEqual([a.playerId]);
      expect(hub.authenticateSeat(a.tableId, b.seatToken)).toBe(
        null,
      );

      hub.handle(a.tableId, owner.connection, {
        type: 'leave',
        id: '2',
      });
      expect(lastLobby(owner.messages)?.lobby).toMatchObject({
        hostPlayerId: null,
        players: [],
      });

      const back = hub.seatHost(a.tableId, host.id, 'Host');
      const c = hub.join(invite.pin, 'Guest');
      expect(
        store.listSeats(a.tableId).map((s) => s.player_id),
      ).toEqual([back.playerId, c.playerId]);
      hub.start(a.tableId, host.id);
      const late = listener(c.playerId);
      hub.connect(a.tableId, late.connection);
      hub.handle(a.tableId, late.connection, {
        type: 'leave',
        id: '3',
      });
      expect(late.messages.at(-1)).toMatchObject({
        type: 'error',
        message: 'You cannot leave once the game starts',
      });
    });
  });

  describe('idle cleanup', () => {
    const IDLE = 60_000;

    beforeEach(() => {
      vi.useFakeTimers();
      hub = new TableHub(
        store,
        [acquireModule],
        'test-secret',
        'http://t',
        IDLE,
      );
    });
    afterEach(() => {
      hub.dispose();
      vi.useRealTimers();
    });

    it('deletes a game once its last client has been gone a while', async () => {
      const { a, b } = await seatedGame(false);
      const first = hub.connect(
        a.tableId,
        listener(a.playerId).connection,
      );
      const second = hub.connect(
        a.tableId,
        listener(b.playerId).connection,
      );
      first();
      vi.advanceTimersByTime(IDLE * 2);
      expect(hub.exists(a.tableId)).toBe(true);

      second();
      vi.advanceTimersByTime(IDLE - 1);
      expect(hub.exists(a.tableId)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(hub.exists(a.tableId)).toBe(false);
      expect(store.listSeats(a.tableId)).toEqual([]);
      expect(
        hub.authenticateSeat(a.tableId, a.seatToken),
      ).toBeNull();
    });

    it('keeps a game when a client reconnects within the grace period', async () => {
      const { a } = await seatedGame(false);
      hub.connect(a.tableId, listener(a.playerId).connection)();
      vi.advanceTimersByTime(IDLE - 1);
      hub.connect(a.tableId, listener(a.playerId).connection);
      vi.advanceTimersByTime(IDLE * 2);
      expect(hub.exists(a.tableId)).toBe(true);
    });

    it('cleans up games nobody opens, including ones stored before a restart', () => {
      const { tableId: gameId } = hub.createTable(
        host,
        'acquire',
        {
          mode: 'classic',
          secretHoldings: false,
        },
      );
      hub.dispose();
      const restarted = new TableHub(
        store,
        [acquireModule],
        'test-secret',
        'http://t',
        IDLE,
      );
      vi.advanceTimersByTime(IDLE);
      expect(restarted.exists(gameId)).toBe(false);
      restarted.dispose();
    });
  });

  describe('table talk', () => {
    afterEach(() => vi.useRealTimers());

    it('broadcasts seated chat and replays it on connect', async () => {
      const { a, b } = await seatedGame(false);
      const owner = listener(a.playerId);
      const watcher = listener(null);
      hub.connect(a.tableId, owner.connection);
      hub.connect(a.tableId, watcher.connection);
      hub.handle(a.tableId, owner.connection, {
        type: 'chat',
        id: '1',
        text: 'Good luck!',
      });
      expect(owner.messages).toContainEqual({
        type: 'ack',
        id: '1',
      });
      const said = {
        type: 'chat',
        messages: [
          expect.objectContaining({
            playerId: a.playerId,
            text: 'Good luck!',
          }),
        ],
      };
      expect(watcher.messages.at(-1)).toEqual(said);

      hub.handle(a.tableId, watcher.connection, {
        type: 'chat',
        id: '2',
        text: 'heckle',
      });
      expect(watcher.messages.at(-1)).toMatchObject({
        type: 'error',
        message: 'Spectators cannot act',
      });

      const guest = listener(b.playerId);
      hub.connect(a.tableId, guest.connection);
      expect(guest.messages).toContainEqual(said);
    });

    it('rate-limits bursts of chat', async () => {
      vi.useFakeTimers();
      const { a } = await seatedGame(false);
      const owner = listener(a.playerId);
      hub.connect(a.tableId, owner.connection);
      const say = (id: string) =>
        hub.handle(a.tableId, owner.connection, {
          type: 'chat',
          id,
          text: 'spam',
        });
      ['1', '2', '3'].forEach(say);
      say('4');
      expect(owner.messages.at(-1)).toMatchObject({
        type: 'error',
        id: '4',
      });
      vi.advanceTimersByTime(2000);
      say('5');
      expect(owner.messages).toContainEqual({
        type: 'ack',
        id: '5',
      });
    });
  });
});
