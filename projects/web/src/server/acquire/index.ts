import type Database from 'better-sqlite3';

import {
  type AcquireSettings,
  Game,
  type GameEvent,
  GameSettingsSchema,
  redactEvent,
} from 'engine/acquire';
import { z } from 'zod';

import type { GameModule, GameSession } from '../tables/types';

import { ACQUIRE_SLUG } from '../../shared/acquire';
import {
  appendEvents,
  insertSettings,
  listEvents,
  migrate,
  readSettings,
  updateSettings,
} from './db';
import { registerMcp } from './mcp/route';

const PatchSchema = z
  .object({
    mode: z.enum(['classic', 'tycoon']),
    secretHoldings: z.boolean(),
  })
  .partial();

class AcquireSession implements GameSession {
  get over(): boolean {
    return this.game.state.phase.kind === 'gameOver';
  }
  get started(): boolean {
    return this.game.events.length > 0;
  }

  private readonly game: Game;

  constructor(
    private readonly db: Database.Database,
    private readonly tableId: string,
    random: () => number,
  ) {
    this.game = new Game(listEvents(db, tableId), random);
  }

  dispatch(playerId: string, command: unknown): GameEvent[] {
    return this.persist(() =>
      this.game.dispatch(playerId, command),
    );
  }

  start(
    settings: unknown,
    players: { id: string; name: string }[],
  ): GameEvent[] {
    return this.persist(() =>
      this.game.start(settings as AcquireSettings, players),
    );
  }

  state(playerId: null | string, events: readonly unknown[]) {
    return {
      events: (events as GameEvent[]).map((e) =>
        redactEvent(e, playerId),
      ),
      seq: this.game.events.length,
      view: playerId
        ? this.game.playerView(playerId)
        : this.game.publicView(),
    };
  }

  tail(count: number): readonly GameEvent[] {
    return this.game.events.slice(-count);
  }

  private persist(run: () => GameEvent[]): GameEvent[] {
    const events = run();
    appendEvents(
      this.db,
      this.tableId,
      this.game.events.length - events.length,
      events,
    );
    return events;
  }
}

/** Acquire's registration in the game registry. */
export const acquireModule: GameModule<AcquireSettings> = {
  title: 'Acquire',
  slug: ACQUIRE_SLUG,
  //
  description:
    'Strategically develop, merge and invest in hotel chains to rev share prices to boost your portfolio.',
  duration: '45m-60m',
  insertSettings,
  maxPlayers: 6,
  mcp: (app, context) =>
    registerMcp(app, {
      path: context.path,
      allowedHosts: context.allowedHosts,
      hub: context.hub,
    }),
  migrate,
  minPlayers: 3,
  openSession: (db, tableId, random) =>
    new AcquireSession(db, tableId, random),
  parsePatch: (body) => PatchSchema.parse(body),
  parseSettings: (body) => GameSettingsSchema.parse(body),
  readSettings,
  updateSettings,
};
