import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type {
  ChatMessage,
  TableStatus,
} from '../../shared/protocol';
import type { GameModule } from './types';

export interface SeatRow {
  name: string;
  player_id: string;
  table_id: string;
  /** `''` when the seat has no avatar. */
  avatar: string;
  seat_order: number;
  token_hash: string;
}

export interface TableRow {
  id: string;
  game_slug: string;
  created_at: number;
  created_by: string;
  status: TableStatus;
}

/**
 * Columns are never nullable. Optional facts (an email, an avatar,
 * a join PIN, a seated host) live in child tables whose row exists
 * only while the fact does, and each game extends `tables` with its
 * own `<slug>_tables`.
 */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_emails (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tables (
    id TEXT PRIMARY KEY,
    game_slug TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    status TEXT NOT NULL
      CHECK (status IN ('in_lobby', 'in_game', 'finished'))
  );
  CREATE INDEX IF NOT EXISTS tables_slug ON tables (game_slug, status);
  CREATE TABLE IF NOT EXISTS pins (
    table_id TEXT PRIMARY KEY REFERENCES tables(id) ON DELETE CASCADE,
    pin TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS seats (
    table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    name TEXT NOT NULL,
    seat_order INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    PRIMARY KEY (table_id, player_id)
  );
  CREATE TABLE IF NOT EXISTS seat_avatars (
    table_id TEXT NOT NULL,
    player_id TEXT NOT NULL,
    avatar TEXT NOT NULL,
    PRIMARY KEY (table_id, player_id),
    FOREIGN KEY (table_id, player_id)
      REFERENCES seats(table_id, player_id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS host_seats (
    table_id TEXT PRIMARY KEY REFERENCES tables(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS chat (
    table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id TEXT NOT NULL,
    text TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS chat_table ON chat (table_id, seq);
`;

const SEAT_SELECT = `
  SELECT s.table_id, s.player_id, s.name, s.seat_order, s.token_hash,
    COALESCE(a.avatar, '') AS avatar
  FROM seats s
  LEFT JOIN seat_avatars a
    ON a.table_id = s.table_id AND a.player_id = s.player_id`;

/** Synchronous repository for the tables every game shares. */
export class TableStore {
  readonly db: Database.Database;

  /** Each game's own tables are created by `game.migrate`. */
  constructor(
    dataDir: string,
    games: readonly Pick<GameModule, 'migrate'>[] = [],
  ) {
    const file =
      dataDir === ':memory:'
        ? ':memory:'
        : join(dataDir, 'acquire.db');
    try {
      if (dataDir !== ':memory:') {
        mkdirSync(dataDir, { recursive: true });
      }
      this.db = new Database(file);
    } catch (error) {
      throw new Error(
        `Cannot open the database at ${file}; check that the ` +
          `directory exists and is writable by uid ` +
          `${process.getuid?.() ?? '?'}.`,
        { cause: error },
      );
    }
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    const legacy = this.db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE name = 'games'",
      )
      .get();
    if (legacy) {
      this.db.close();
      throw new Error(
        `${file} uses the pre-multi-game schema; delete it to start fresh.`,
      );
    }
    this.db.exec(SCHEMA);
    for (const game of games) {
      game.migrate(this.db);
    }
  }

  addChat(tableId: string, message: ChatMessage): void {
    this.db
      .prepare(
        `INSERT INTO chat (table_id, player_id, text, at)
          VALUES (?, ?, ?, ?)`,
      )
      .run(tableId, message.playerId, message.text, message.at);
  }

  addSeat(seat: SeatRow): void {
    this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO seats (table_id, player_id, name,
            seat_order, token_hash) VALUES (@table_id, @player_id,
            @name, @seat_order, @token_hash)`,
        )
        .run({
          name: seat.name,
          player_id: seat.player_id,
          table_id: seat.table_id,
          seat_order: seat.seat_order,
          token_hash: seat.token_hash,
        });
      if (seat.avatar) {
        this.setAvatar(
          seat.table_id,
          seat.player_id,
          seat.avatar,
        );
      }
    })();
  }

  clearHostPlayer(tableId: string): void {
    this.db
      .prepare('DELETE FROM host_seats WHERE table_id = ?')
      .run(tableId);
  }

  clearPin(tableId: string): void {
    this.db
      .prepare('DELETE FROM pins WHERE table_id = ?')
      .run(tableId);
  }

  countByStatus(slug: string): Record<TableStatus, number> {
    const counts: Record<TableStatus, number> = {
      finished: 0,
      in_game: 0,
      in_lobby: 0,
    };
    const rows = this.db
      .prepare(
        `SELECT status, COUNT(*) AS n FROM tables
          WHERE game_slug = ? GROUP BY status`,
      )
      .all(slug) as { n: number; status: TableStatus }[];
    for (const row of rows) {
      counts[row.status] = row.n;
    }
    return counts;
  }

  /** Removes a table and, by cascade, everything that belongs to it. */
  deleteTable(tableId: string): void {
    this.db
      .prepare('DELETE FROM tables WHERE id = ?')
      .run(tableId);
  }

  /** The table an unexpired PIN opens, while it is still a lobby. */
  findPin(pin: string): string | undefined {
    const row = this.db
      .prepare(
        `SELECT p.table_id FROM pins p
          JOIN tables t ON t.id = p.table_id
          WHERE p.pin = ? AND p.expires_at >= ?
            AND t.status = 'in_lobby'`,
      )
      .get(pin, Date.now()) as undefined | { table_id: string };
    return row?.table_id;
  }

  findSeatByToken(tokenHash: string): SeatRow | undefined {
    return this.db
      .prepare(`${SEAT_SELECT} WHERE s.token_hash = ?`)
      .get(tokenHash) as SeatRow | undefined;
  }

  getHostPlayer(tableId: string): string | undefined {
    const row = this.db
      .prepare(
        'SELECT player_id FROM host_seats WHERE table_id = ?',
      )
      .get(tableId) as undefined | { player_id: string };
    return row?.player_id;
  }

  getTable(id: string): TableRow | undefined {
    return this.db
      .prepare('SELECT * FROM tables WHERE id = ?')
      .get(id) as TableRow | undefined;
  }

  insertTable(
    table: Omit<TableRow, 'created_at' | 'status'>,
  ): TableRow {
    const row: TableRow = {
      ...table,
      created_at: Date.now(),
      status: 'in_lobby',
    };
    this.db
      .prepare(
        `INSERT INTO tables (id, game_slug, created_by, created_at,
          status) VALUES (@id, @game_slug, @created_by,
          @created_at, @status)`,
      )
      .run(row);
    return row;
  }

  /** The most recent `limit` messages, oldest first. */
  listChat(tableId: string, limit: number): ChatMessage[] {
    const rows = this.db
      .prepare(
        `SELECT player_id AS playerId, text, at FROM chat
          WHERE table_id = ? ORDER BY seq DESC LIMIT ?`,
      )
      .all(tableId, limit) as ChatMessage[];
    return rows.reverse();
  }

  listSeats(tableId: string): SeatRow[] {
    return this.db
      .prepare(
        `${SEAT_SELECT} WHERE s.table_id = ? ORDER BY s.seat_order`,
      )
      .all(tableId) as SeatRow[];
  }

  listTableIds(): string[] {
    return (
      this.db.prepare('SELECT id FROM tables').all() as {
        id: string;
      }[]
    ).map((row) => row.id);
  }

  patchSeat(
    tableId: string,
    playerId: string,
    patch: { name?: string; avatar?: string },
  ): void {
    this.db.transaction(() => {
      if (patch.name !== undefined) {
        this.db
          .prepare(
            `UPDATE seats SET name = ?
              WHERE table_id = ? AND player_id = ?`,
          )
          .run(patch.name, tableId, playerId);
      }
      if (patch.avatar !== undefined) {
        this.setAvatar(tableId, playerId, patch.avatar);
      }
    })();
  }

  /** Cheap liveness check for the health endpoint. */
  ping(): void {
    this.db.prepare('SELECT 1').get();
  }

  removeSeat(tableId: string, playerId: string): void {
    this.db
      .prepare(
        'DELETE FROM seats WHERE table_id = ? AND player_id = ?',
      )
      .run(tableId, playerId);
  }

  setHostPlayer(tableId: string, playerId: string): void {
    this.db
      .prepare(
        `INSERT INTO host_seats (table_id, player_id) VALUES (?, ?)
          ON CONFLICT(table_id) DO UPDATE SET
            player_id = excluded.player_id`,
      )
      .run(tableId, playerId);
  }

  /**
   * Gives a table one active PIN, replacing any earlier one.
   * Returns false when another table already holds `pin`.
   */
  setPin(
    tableId: string,
    pin: string,
    expiresAt: number,
  ): boolean {
    return this.db.transaction(() => {
      this.db
        .prepare('DELETE FROM pins WHERE expires_at < ?')
        .run(Date.now());
      this.clearPin(tableId);
      return (
        this.db
          .prepare(
            `INSERT OR IGNORE INTO pins (table_id, pin, expires_at)
              VALUES (?, ?, ?)`,
          )
          .run(tableId, pin, expiresAt).changes === 1
      );
    })();
  }

  setStatus(tableId: string, status: TableStatus): void {
    this.db
      .prepare('UPDATE tables SET status = ? WHERE id = ?')
      .run(status, tableId);
  }

  transaction<T>(work: () => T): T {
    return this.db.transaction(work)();
  }

  upsertUser(user: {
    id: string;
    name: string;
    email?: string;
  }): void {
    this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO users (id, name, created_at) VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET name = excluded.name`,
        )
        .run(user.id, user.name, Date.now());
      if (user.email) {
        this.db
          .prepare(
            `INSERT INTO user_emails (user_id, email) VALUES (?, ?)
              ON CONFLICT(user_id) DO UPDATE SET
                email = excluded.email`,
          )
          .run(user.id, user.email);
      } else {
        this.db
          .prepare('DELETE FROM user_emails WHERE user_id = ?')
          .run(user.id);
      }
    })();
  }

  private setAvatar(
    tableId: string,
    playerId: string,
    avatar: string,
  ): void {
    this.db
      .prepare(
        `INSERT INTO seat_avatars (table_id, player_id, avatar)
          VALUES (?, ?, ?)
          ON CONFLICT(table_id, player_id) DO UPDATE SET
            avatar = excluded.avatar`,
      )
      .run(tableId, playerId, avatar);
  }
}
