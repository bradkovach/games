import type Database from 'better-sqlite3';

import {
  AcquireSettings,
  Commands,
  Events,
  Game,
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
    this.game = new Game(
      getEventsByTableId(db, tableId),
      random,
    );
  }

  dispatch(
    playerId: string,
    command: Commands.AnyInput,
  ): Events.Any[] {
    return this.persist(() =>
      this.game.dispatch(playerId, command),
    );
  }

  start(
    settings: unknown,
    players: { id: string; name: string }[],
  ): Events.Any[] {
    return this.persist(() =>
      this.game.start(settings as AcquireSettings, players),
    );
  }

  state(playerId: null | string, events: readonly unknown[]) {
    return {
      events: (events as Events.Any[]).map((e) =>
        redactEvent(e, playerId),
      ),
      seq: this.game.events.length,
      view: playerId
        ? this.game.playerView(playerId)
        : this.game.publicView(),
    };
  }

  tail(count: number): readonly Events.Any[] {
    return this.game.events.slice(-count);
  }

  private persist(run: () => Events.Any[]): Events.Any[] {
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
