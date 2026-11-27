import QRCode from 'qrcode';

import type {
  ActionMessage,
  ChatMessage,
  GameSummary,
  HostStatus,
  InviteInfo,
  LobbyInfo,
  Me,
  SeatGrant,
  ServerMessage,
} from '../../shared/protocol';
import type { SeatRow, TableRow, TableStore } from './store';
import type { GameModule, GameSession } from './types';

import { firstFreeAvatar } from '../../shared/avatars';
import {
  hashToken,
  INVITE_TTL_MS,
  newId,
  newPin,
  normalizePin,
  secureRandom,
  signInvite,
  verifyInvite,
} from '../tokens';

export interface Connection {
  playerId: null | string;
  send(message: ServerMessage): void;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const HISTORY = 200;
const CHAT_HISTORY = 50;
/** Chat token bucket: a short burst, then one per interval. */
const CHAT_BURST = 3;
const CHAT_INTERVAL_MS = 2000;
export const DEFAULT_IDLE_MS = 15 * 60_000;

interface Room {
  /** `''` while the host has no seat. */
  hostPlayerId: string;
  chatBudget: Map<string, { at: number; tokens: number }>;
  connections: Set<Connection>;
  game: GameModule;
  row: TableRow;
  seats: SeatRow[];
  session: GameSession;
  settings: unknown;
}

/**
 * Owns live tables for every registered game: persistence, seating,
 * invites, chat and fan-out. The game itself plays out in a
 * `GameSession` supplied by its `GameModule`.
 */
export class TableHub {
  /** Pending deletions of tables nobody is connected to. */
  private readonly idleTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private readonly modules = new Map<string, GameModule>();
  private readonly rooms = new Map<string, Room>();

  /**
   * Tables are deleted `idleMs` after their last connection closes.
   * Tables already stored get the same grace period, so a restart
   * gives everyone time to reconnect.
   */
  constructor(
    private readonly store: TableStore,
    games: readonly GameModule[],
    private readonly secret: string,
    private readonly publicUrl: string,
    private readonly idleMs = DEFAULT_IDLE_MS,
    /** Screenshot URLs by game slug. */
    private readonly screenshots: ReadonlyMap<
      string,
      readonly string[]
    > = new Map(),
  ) {
    for (const game of games) {
      this.modules.set(game.slug, game);
    }
    for (const tableId of store.listTableIds()) {
      this.scheduleCleanup(tableId);
    }
  }

  /** Throws a 404 unless the table exists and belongs to `slug`. */
  assertSlug(tableId: string, slug: string): TableRow {
    const row = this.store.getTable(tableId);
    if (!row || row.game_slug !== slug) {
      throw new HttpError(404, 'Table not found');
    }
    return row;
  }

  authenticateSeat(
    tableId: string,
    token: string,
  ): null | SeatRow {
    const seat = this.store.findSeatByToken(hashToken(token));
    return seat?.table_id === tableId ? seat : null;
  }

  /** Avatars already chosen at the table an invite points to. */
  avatarsTaken(code: string): string[] {
    const room = this.room(this.resolveInvite(code));
    return room.seats.flatMap((s) =>
      s.avatar ? [s.avatar] : [],
    );
  }

  connect(tableId: string, connection: Connection): () => void {
    const room = this.room(tableId);
    room.connections.add(connection);
    clearTimeout(this.idleTimers.get(tableId));
    this.idleTimers.delete(tableId);
    connection.send({
      type: 'lobby',
      lobby: this.lobby(room),
      you: connection.playerId,
    });
    const chat = this.store.listChat(tableId, CHAT_HISTORY);
    if (chat.length > 0) {
      connection.send({ type: 'chat', messages: chat });
    }
    if (room.session.started) {
      this.sendState(
        room,
        connection,
        room.session.tail(HISTORY),
      );
    }
    return () => {
      if (
        room.connections.delete(connection) &&
        room.connections.size === 0
      ) {
        this.scheduleCleanup(tableId);
      }
    };
  }

  /** Creates a lobby; the host takes a seat separately, if at all. */
  createTable(
    user: Me,
    slug: string,
    body: unknown,
  ): { tableId: string; gameSlug: string } {
    const game = this.module(slug);
    const settings = game.parseSettings(body ?? {});
    const tableId = newId();
    this.store.upsertUser(user);
    this.store.transaction(() => {
      this.store.insertTable({
        id: tableId,
        game_slug: slug,
        created_by: user.id,
      });
      game.insertSettings(this.store.db, tableId, settings);
    });
    this.scheduleCleanup(tableId);
    return { tableId, gameSlug: slug };
  }

  /** Cancels pending cleanups (for shutdown). */
  dispose(): void {
    for (const timer of this.idleTimers.values()) {
      clearTimeout(timer);
    }
    this.idleTimers.clear();
  }

  /** Whether the table exists, and belongs to `slug` if given. */
  exists(tableId: string, slug?: string): boolean {
    const row = this.store.getTable(tableId);
    return (
      row !== undefined && (!slug || row.game_slug === slug)
    );
  }

  /** The table an invite PIN or link points to, if still valid. */
  gameForInvite(code: string): null | string {
    const pin = normalizePin(code);
    return (
      (pin
        ? this.store.findPin(pin)
        : verifyInvite(this.secret, code)) ?? null
    );
  }

  /** What the games home shows for each registered game. */
  games(): GameSummary[] {
    return [...this.modules.values()].map((game) =>
      this.summary(game),
    );
  }

  handle(
    tableId: string,
    connection: Connection,
    message: ActionMessage,
  ): void {
    const room = this.room(tableId);
    const { playerId } = connection;
    if (!playerId) {
      return connection.send({
        type: 'error',
        id: message.id,
        message: 'Spectators cannot act',
      });
    }
    if (message.type === 'chat') {
      return this.chat(
        room,
        connection,
        message.id,
        message.text,
      );
    }
    if (message.type === 'patchSeat') {
      return this.patchSeat(room, connection, message);
    }
    if (message.type === 'leave') {
      return this.leave(room, connection, message.id);
    }
    let events: unknown[];
    try {
      if (!room.session.started) {
        throw new Error('The game has not started');
      }
      events = room.session.dispatch(playerId, message.command);
    } catch (error) {
      return connection.send({
        type: 'error',
        id: message.id,
        message: (error as Error).message,
      });
    }
    connection.send({ type: 'ack', id: message.id });
    this.publish(room, events);
  }

  hostStatus(tableId: string, userId?: string): HostStatus {
    const row = this.store.getTable(tableId);
    if (!row) {
      throw new HttpError(404, 'Table not found');
    }
    return { isHost: row.created_by === userId };
  }

  async invite(
    tableId: string,
    userId: string,
  ): Promise<InviteInfo> {
    const row = this.requireHost(
      tableId,
      userId,
      'invite players',
    );
    if (row.status !== 'in_lobby') {
      throw new HttpError(409, 'The game has already started');
    }
    const expiresAt = Date.now() + INVITE_TTL_MS;
    let pin = newPin();
    while (!this.store.setPin(tableId, pin, expiresAt)) {
      pin = newPin();
    }
    const token = signInvite(this.secret, tableId, expiresAt);
    const url = `${this.publicUrl}/join?t=${encodeURIComponent(token)}`;
    const qrSvg = await QRCode.toString(url, {
      type: 'svg',
      margin: 1,
    });
    return { expiresAt, pin, qrSvg, url };
  }

  /** `slug` limits the invite to tables of one game. */
  join(
    code: string,
    name: string,
    avatar?: string,
    slug?: string,
  ): SeatGrant {
    const room = this.room(this.resolveInvite(code));
    if (slug && room.row.game_slug !== slug) {
      throw new HttpError(400, `That invite is not for ${slug}`);
    }
    const grant = this.addSeat(room, name, avatar);
    this.broadcastLobby(room);
    return grant;
  }

  /** Changes the table's game settings while it is a lobby. */
  patchTable(
    tableId: string,
    slug: string,
    userId: string,
    body: unknown,
  ): { settings: unknown } {
    this.assertSlug(tableId, slug);
    this.requireHost(tableId, userId, 'change the settings');
    const room = this.room(tableId);
    if (room.row.status !== 'in_lobby') {
      throw new HttpError(409, 'The game has already started');
    }
    const patch = room.game.parsePatch(body ?? {});
    this.store.transaction(() =>
      room.game.updateSettings(this.store.db, tableId, patch),
    );
    room.settings = room.game.readSettings(
      this.store.db,
      tableId,
    );
    this.broadcastLobby(room);
    return { settings: room.settings };
  }

  /** Seats the signed-in host on the device that asked. */
  seatHost(
    tableId: string,
    userId: string,
    name: string,
    avatar?: string,
  ): SeatGrant {
    this.requireHost(tableId, userId, 'take the host seat');
    const room = this.room(tableId);
    if (room.hostPlayerId) {
      throw new HttpError(409, 'You already have a seat');
    }
    const grant = this.addSeat(room, name, avatar);
    room.hostPlayerId = grant.playerId;
    this.store.setHostPlayer(tableId, grant.playerId);
    this.broadcastLobby(room);
    return grant;
  }

  start(tableId: string, userId: string): void {
    this.requireHost(tableId, userId, 'start the game');
    const room = this.room(tableId);
    if (room.row.status !== 'in_lobby') {
      throw new HttpError(409, 'The game has already started');
    }
    let events: unknown[];
    try {
      events = room.session.start(
        room.settings,
        room.seats.map((s) => ({
          id: s.player_id,
          name: s.name,
        })),
      );
    } catch (error) {
      throw new HttpError(409, (error as Error).message);
    }
    this.setStatus(room, 'in_game');
    this.store.clearPin(tableId);
    this.broadcastLobby(room);
    this.publish(room, events);
  }

  private addSeat(
    room: Room,
    name: string,
    avatar?: string,
  ): SeatGrant {
    if (room.row.status !== 'in_lobby') {
      throw new HttpError(409, 'The game has already started');
    }
    if (room.seats.length >= room.game.maxPlayers) {
      throw new HttpError(409, 'The game is full');
    }
    const taken = room.seats.map((s) => s.avatar);
    if (avatar && taken.includes(avatar)) {
      throw new HttpError(409, 'That avatar is already taken');
    }
    if (nameTaken(room, name)) {
      throw new HttpError(409, NAME_TAKEN);
    }
    const seatToken = newId(24);
    const seat: SeatRow = {
      name,
      player_id: newId(6),
      table_id: room.row.id,
      avatar: avatar ?? firstFreeAvatar(taken) ?? '',
      // Leaving frees seats, so counting them could repeat an order.
      seat_order:
        Math.max(-1, ...room.seats.map((s) => s.seat_order)) + 1,
      token_hash: hashToken(seatToken),
    };
    this.store.addSeat(seat);
    room.seats.push(seat);
    return {
      playerId: seat.player_id,
      tableId: room.row.id,
      gameSlug: room.row.game_slug,
      seatToken,
    };
  }

  private broadcastLobby(room: Room): void {
    const lobby = this.lobby(room);
    for (const peer of room.connections) {
      peer.send({ type: 'lobby', lobby, you: peer.playerId });
    }
  }

  private chat(
    room: Room,
    connection: Connection,
    id: string,
    text: string,
  ): void {
    const playerId = connection.playerId!;
    const now = Date.now();
    const budget = room.chatBudget.get(playerId) ?? {
      at: now,
      tokens: CHAT_BURST,
    };
    budget.tokens = Math.min(
      CHAT_BURST,
      budget.tokens + (now - budget.at) / CHAT_INTERVAL_MS,
    );
    budget.at = now;
    room.chatBudget.set(playerId, budget);
    if (budget.tokens < 1) {
      return connection.send({
        type: 'error',
        id,
        message: 'Slow down — you are chatting too fast',
      });
    }
    budget.tokens -= 1;
    const message: ChatMessage = { playerId, at: now, text };
    this.store.addChat(room.row.id, message);
    connection.send({ type: 'ack', id });
    for (const peer of room.connections) {
      peer.send({ type: 'chat', messages: [message] });
    }
  }

  /** Gives up a seat before the game starts. */
  private leave(
    room: Room,
    connection: Connection,
    id: string,
  ): void {
    const seat = room.seats.find(
      (s) => s.player_id === connection.playerId,
    );
    if (!seat) {
      return connection.send({
        type: 'error',
        id,
        message: 'Spectators cannot act',
      });
    }
    if (room.row.status !== 'in_lobby') {
      return connection.send({
        type: 'error',
        id,
        message: 'You cannot leave once the game starts',
      });
    }
    room.seats = room.seats.filter((s) => s !== seat);
    this.store.removeSeat(room.row.id, seat.player_id);
    if (room.hostPlayerId === seat.player_id) {
      room.hostPlayerId = '';
      this.store.clearHostPlayer(room.row.id);
    }
    connection.send({ type: 'ack', id });
    for (const peer of room.connections) {
      if (peer.playerId === seat.player_id) {
        peer.playerId = null;
      }
    }
    this.broadcastLobby(room);
  }

  private lobby(room: Room): LobbyInfo {
    return {
      id: room.row.id,
      hostPlayerId: room.hostPlayerId || null,
      gameSlug: room.row.game_slug,
      players: room.seats.map((s) => ({
        id: s.player_id,
        name: s.name,
        avatar: s.avatar,
      })),
      settings: room.settings,
      status: room.row.status,
    };
  }

  private module(slug: string): GameModule {
    const game = this.modules.get(slug);
    if (!game) {
      throw new HttpError(404, 'Unknown game');
    }
    return game;
  }

  /** Validates the whole patch before applying any of it. */
  private patchSeat(
    room: Room,
    connection: Connection,
    {
      id,
      name,
      avatar,
    }: Extract<ActionMessage, { type: 'patchSeat' }>,
  ): void {
    const seat = room.seats.find(
      (s) => s.player_id === connection.playerId,
    );
    const error = (message: string) =>
      connection.send({ type: 'error', id, message });
    if (!seat) {
      return error('Spectators cannot act');
    }
    if (avatar === undefined && name === undefined) {
      return error('Nothing to change');
    }
    if (room.row.status !== 'in_lobby') {
      return error('Seats are locked once the game starts');
    }
    if (
      avatar !== undefined &&
      room.seats.some((s) => s !== seat && s.avatar === avatar)
    ) {
      return error('That avatar is already taken');
    }
    if (name !== undefined && nameTaken(room, name, seat)) {
      return error(NAME_TAKEN);
    }
    if (avatar !== undefined) {
      seat.avatar = avatar;
    }
    if (name !== undefined) {
      seat.name = name;
    }
    this.store.patchSeat(room.row.id, seat.player_id, {
      name,
      avatar,
    });
    connection.send({ type: 'ack', id });
    this.broadcastLobby(room);
  }

  private publish(room: Room, events: unknown[]): void {
    for (const peer of room.connections) {
      this.sendState(room, peer, events);
    }
    if (room.session.over && room.row.status === 'in_game') {
      this.setStatus(room, 'finished');
      this.broadcastLobby(room);
    }
  }

  private requireHost(
    tableId: string,
    userId: string,
    action: string,
  ): TableRow {
    const row = this.store.getTable(tableId);
    if (!row) {
      throw new HttpError(404, 'Table not found');
    }
    if (row.created_by !== userId) {
      throw new HttpError(403, `Only the host can ${action}`);
    }
    return row;
  }

  private resolveInvite(code: string): string {
    const tableId = this.gameForInvite(code);
    if (!tableId) {
      throw new HttpError(400, 'Invite is invalid or expired');
    }
    return tableId;
  }

  private room(tableId: string): Room {
    let room = this.rooms.get(tableId);
    if (room) {
      return room;
    }
    const row = this.store.getTable(tableId);
    if (!row) {
      throw new HttpError(404, 'Table not found');
    }
    const game = this.module(row.game_slug);
    room = {
      hostPlayerId: this.store.getHostPlayer(tableId) ?? '',
      chatBudget: new Map(),
      connections: new Set(),
      game,
      row,
      seats: this.store.listSeats(tableId),
      session: game.openSession(
        this.store.db,
        tableId,
        secureRandom,
      ),
      settings: game.readSettings(this.store.db, tableId),
    };
    this.rooms.set(tableId, room);
    return room;
  }

  private scheduleCleanup(tableId: string): void {
    clearTimeout(this.idleTimers.get(tableId));
    const timer = setTimeout(() => {
      this.idleTimers.delete(tableId);
      if (this.rooms.get(tableId)?.connections.size) {
        return;
      }
      this.rooms.delete(tableId);
      this.store.deleteTable(tableId);
    }, this.idleMs);
    timer.unref?.();
    this.idleTimers.set(tableId, timer);
  }

  private sendState(
    room: Room,
    connection: Connection,
    events: readonly unknown[],
  ): void {
    const { playerId } = connection;
    connection.send({
      type: 'state',
      ...room.session.state(playerId, events),
      you: playerId,
    });
  }

  private setStatus(
    room: Room,
    status: TableRow['status'],
  ): void {
    room.row.status = status;
    this.store.setStatus(room.row.id, status);
  }

  private summary(game: GameModule): GameSummary {
    const counts = this.store.countByStatus(game.slug);
    return {
      slug: game.slug,
      title: game.title,
      description: game.description ?? '',
      duration: game.duration,
      inGame: counts.in_game,
      inLobby: counts.in_lobby,
      maxPlayers: game.maxPlayers,
      minPlayers: game.minPlayers,
      screenshots: [...(this.screenshots.get(game.slug) ?? [])],
    };
  }
}

const NAME_TAKEN = 'Another player already uses that name';

function nameTaken(
  room: Room,
  name: string,
  except?: SeatRow,
): boolean {
  const key = name.toLowerCase();
  return room.seats.some(
    (s) => s !== except && s.name.toLowerCase() === key,
  );
}
