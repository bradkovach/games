import type Database from 'better-sqlite3';
import type {
  FastifyInstance,
  preHandlerAsyncHookHandler,
} from 'fastify';

import type { TableHub } from './hub';

/** What a game contributes to the shared table machinery. */
export interface GameModule<S = unknown> {
  readonly title: string;
  readonly slug: string;
  readonly description: string;
  readonly duration: string;
  /** Writes the extension row for a newly inserted table. */
  insertSettings(
    db: Database.Database,
    tableId: string,
    settings: S,
  ): void;
  readonly maxPlayers: number;

  /** Registers the game's agent (MCP) endpoint, if it has one. */
  mcp?(app: FastifyInstance, context: McpContext): void;
  /** Creates the game's own tables (`<slug>_...`). */
  migrate(db: Database.Database): void;
  readonly minPlayers: number;
  /** Loads the table's live game, replaying its stored events. */
  openSession(
    db: Database.Database,
    tableId: string,
    random: () => number,
  ): GameSession;
  /** Validates a partial settings update. */
  parsePatch(body: unknown): Partial<S>;
  /** Validates the settings a new table is created with. */
  parseSettings(body: unknown): S;
  /** The game's extension row for `tables`. */
  readSettings(db: Database.Database, tableId: string): S;
  /** Registers extra HTTP routes (e.g. deck management). */
  routes?(app: FastifyInstance, context: RouteContext): void;
  updateSettings(
    db: Database.Database,
    tableId: string,
    patch: Partial<S>,
  ): void;
}

/** A table's live game; persists its own events. */
export interface GameSession {
  dispatch(playerId: string, command: unknown): unknown[];
  /** Whether the game has reached its end. */
  readonly over: boolean;

  start(
    settings: unknown,
    players: { id: string; name: string }[],
  ): unknown[];
  /** Whether the game has begun. */
  readonly started: boolean;
  /** What `playerId` (or a spectator) is told after `events`. */
  state(
    playerId: null | string,
    events: readonly unknown[],
  ): { events: unknown[]; seq: number; view: unknown };
  /** The most recent `count` events, oldest first. */
  tail(count: number): readonly unknown[];
}

export interface McpContext {
  /** Where to mount it, e.g. `/mcp/acquire`. */
  path: string;
  allowedHosts: string[];
  hub: () => TableHub;
}

export interface RouteContext {
  db: () => Database.Database;
  /** preHandler requiring a signed-in host. */
  host: preHandlerAsyncHookHandler;
}
