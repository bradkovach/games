import type Database from 'better-sqlite3';

import {
  acquireGame,
  AcquireSettings,
  Commands,
  Events,
  redactEvent,
} from '@bradkovach/engines/acquire';
import { z } from 'zod';

import type { GameModule, GameSession } from '../tables/types';

import { ACQUIRE_SLUG } from '../../shared/acquire';
import {
  appendEvents,
  getEventsByTableId,
  insertSettings,
  migrate,
  readSettings,
  updateSettings,
} from './db';
import { registerMcp } from './mcp/route';

type AcquireInstance = ReturnType<typeof acquireGame.create>;

const PatchSchema = z
  .object({
    mode: z.enum(['classic', 'tycoon']),
    secretHoldings: z.boolean(),
  })
  .partial();

class AcquireSession implements GameSession {
  get over(): boolean {
    return this.game?.state.phase.kind === 'gameOver';
  }
  get started(): boolean {
    return this.game !== undefined;
  }

  private game: AcquireInstance | undefined;

  constructor(
    private readonly db: Database.Database,
    private readonly tableId: string,
    private readonly random: () => number,
  ) {
    const events = getEventsByTableId(db, tableId);
    if (events.length > 0) {
      this.game = acquireGame.restore(events, { random });
    }
  }

  dispatch(
    playerId: string,
    command: Commands.AnyInput,
  ): Events.Any[] {
    const game = this.running();
    const result = game.dispatch(playerId, command);
    if (!result.ok) {
      throw new Error(result.error);
    }
    this.persist(game, result.events);
    return result.events;
  }

  start(
    settings: unknown,
    players: { id: string; name: string }[],
  ): Events.Any[] {
    if (this.game) {
      throw new Error('Game already started');
    }
    const game = acquireGame.create(
      [settings as AcquireSettings, players],
      { random: this.random },
    );
    this.game = game;
    this.persist(game, game.events);
    return [...game.events];
  }

  state(playerId: null | string, events: readonly unknown[]) {
    const game = this.running();
    return {
      events: (events as Events.Any[]).map((e) =>
        redactEvent(e, playerId),
      ),
      seq: game.events.length,
      view: playerId
        ? game.view('player', playerId)
        : game.view('public'),
    };
  }

  tail(count: number): readonly Events.Any[] {
    return this.game?.events.slice(-count) ?? [];
  }

  private persist(
    game: AcquireInstance,
    events: readonly Events.Any[],
  ): void {
    appendEvents(
      this.db,
      this.tableId,
      game.events.length - events.length,
      events,
    );
  }

  private running(): AcquireInstance {
    if (!this.game) {
      throw new Error('Game not started');
    }
    return this.game;
  }
}

/** Acquire's registration in the game registry. */
export const acquireModule: GameModule<AcquireSettings> = {
  slug: ACQUIRE_SLUG,
  title: 'Acquire',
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
  parseSettings: (body) => AcquireSettings.parse(body),
  readSettings,
  updateSettings,
};
