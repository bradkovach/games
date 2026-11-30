import type Database from 'better-sqlite3';

import {
  countPlaceholders,
  Game,
  type GameEvent,
  type GameSettings,
  GameSettingsSchema,
  type PlayerView,
  redactEvent,
} from '@bradkovach/engines/game-of-prompts';

import type { ServerConfig } from '../config';
import type { GameModule, GameSession } from '../tables/types';

import { PROMPTS_SLUG } from '../../shared/prompts';
import {
  appendEvents,
  cardTexts,
  insertSettings,
  listEvents,
  migrate,
  readPiles,
  readSettings,
  updateSettings,
} from './db';
import { registerPromptsRoutes } from './routes';

const PatchSchema = GameSettingsSchema.partial();

class PromptsSession implements GameSession {
  get over(): boolean {
    return this.game.state.phase === 'gameOver';
  }
  get started(): boolean {
    return this.game.events.length > 0;
  }

  private readonly game: Game;
  private readonly picks = new Map<number, number>();

  constructor(
    private readonly db: Database.Database,
    private readonly tableId: string,
    private readonly random: () => number,
  ) {
    this.game = new Game(listEvents(db, tableId), {
      pickOf: (id) => this.pickOf(id),
    });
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
    const chosen = GameSettingsSchema.parse(settings);
    const piles = readPiles(this.db, chosen.deckIds);
    const seed = Math.floor(this.random() * 2 ** 32).toString(
      36,
    );
    return this.persist(() =>
      this.game.start({
        ...piles,
        players,
        seed,
        settings: chosen,
      }),
    );
  }

  state(playerId: null | string, events: readonly unknown[]) {
    const view = playerId
      ? this.game.playerView(playerId)
      : this.game.publicView();
    const ids = [
      view.promptId,
      ...view.plays.flatMap((p) => p.cardIds),
      ...((view as Partial<PlayerView>).hand ?? []),
    ];
    return {
      events: (events as GameEvent[]).map((e) =>
        redactEvent(e, playerId),
      ),
      seq: this.game.events.length,
      view: { ...view, texts: cardTexts(this.db, ids) },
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

  /** Cards are immutable once drawn, so picks can be cached. */
  private pickOf(id: number): number {
    let pick = this.picks.get(id);
    if (pick === undefined) {
      const text = cardTexts(this.db, [id])[id] ?? '';
      pick = countPlaceholders(text);
      this.picks.set(id, pick);
    }
    return pick;
  }
}

/** Builds the prompts game's registration; its title is configurable. */
export function createPromptsModule(
  config: Pick<ServerConfig, 'promptsAdmins' | 'promptsTitle'>,
): GameModule<GameSettings> {
  const admins = new Set(config.promptsAdmins ?? []);
  return {
    slug: PROMPTS_SLUG,
    title: config.promptsTitle ?? 'Game of Prompts',
    description:
      'Cards Against Humanity, online, with expansion packs, fan decks, etc.',
    duration: '~30m',
    insertSettings,
    maxPlayers: 10,
    migrate,
    minPlayers: 3,
    openSession: (db, tableId, random) =>
      new PromptsSession(db, tableId, random),
    parsePatch: (body) => PatchSchema.parse(body),
    parseSettings: (body) => {
      const settings = GameSettingsSchema.parse(body ?? {});
      return settings;
    },
    readSettings,
    routes: (app, context) =>
      registerPromptsRoutes(
        app,
        context,
        (user) =>
          admins.has(user.id) || admins.has(user.email ?? '\0'),
      ),
    updateSettings,
  };
}
