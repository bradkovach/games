import {
  type Command,
  CommandSchema,
  type GameEvent,
  type GameSettings,
  GameSettingsSchema,
  type PlayerInfo,
} from './schemas';
import { apply, type GameState, initialState } from './state';

/** What the engine asks the host: how many cards a prompt takes. */
export interface Context {
  pickOf(promptId: number): number;
}

export type Decision =
  | { error: string; ok: false }
  | { events: GameEvent[]; ok: true };

export interface StartInput {
  players: PlayerInfo[];
  promptIds: number[];
  responseIds: number[];
  seed: string;
  settings: GameSettings;
}

export function decide(
  state: GameState,
  playerId: string,
  input: unknown,
  context: Context,
): Decision {
  const parsed = CommandSchema.safeParse(input);
  if (!parsed.success) {
    return fail('Invalid command');
  }
  const command: Command = parsed.data;
  const me = state.players.find((p) => p.id === playerId);
  if (!me || me.rando) {
    return fail('You are not in this game');
  }
  switch (command.type) {
    case 'judge': {
      const round = state.round;
      if (state.phase !== 'judging' || !round) {
        return fail('Nothing to judge yet');
      }
      if (round.czarId !== playerId) {
        return fail('Only the czar can pick a winner');
      }
      const play = round.plays[command.playIndex];
      if (!play) {
        return fail('No such answer');
      }
      return ok([
        {
          type: 'judged',
          winnerId: play.playerId,
          playIndex: command.playIndex,
        },
      ]);
    }
    case 'nextRound': {
      if (state.phase !== 'roundOver') {
        return fail('The round is not over');
      }
      return ok(startRound(state, context));
    }
    case 'play': {
      const round = state.round;
      if (state.phase !== 'playing' || !round) {
        return fail('Not accepting answers');
      }
      if (round.czarId === playerId) {
        return fail('The czar does not play a card');
      }
      if (round.plays.some((p) => p.playerId === playerId)) {
        return fail('You already played');
      }
      const pick = context.pickOf(round.promptId);
      const ids = command.cardIds;
      if (ids.length !== pick) {
        return fail(`Play exactly ${pick} card(s)`);
      }
      if (new Set(ids).size !== ids.length) {
        return fail('Each card can only be used once');
      }
      const hand = state.hands[playerId] ?? [];
      if (!ids.every((id) => hand.includes(id))) {
        return fail('You do not hold that card');
      }
      return ok([
        { type: 'played', playerId, cardIds: ids },
        { type: 'dealt', playerId, count: ids.length },
      ]);
    }
  }
}

export function startGame(
  input: StartInput,
  context: Context,
): GameEvent[] {
  const settings = GameSettingsSchema.parse(input.settings);
  const humans = input.players.length;
  if (humans < 3) {
    throw new Error('Needs at least 3 players');
  }
  if (input.promptIds.length === 0) {
    throw new Error('The chosen decks have no prompt cards');
  }
  const needed = humans * settings.handSize + 6;
  if (input.responseIds.length < needed) {
    throw new Error(
      `The chosen decks need at least ${needed} response cards`,
    );
  }
  const started: GameEvent = {
    type: 'started',
    players: input.players,
    promptIds: input.promptIds,
    responseIds: input.responseIds,
    seed: input.seed,
    settings,
  };
  let state = apply(initialState(), started);
  const events: GameEvent[] = [started];
  for (const p of input.players) {
    const dealt: GameEvent = {
      type: 'dealt',
      playerId: p.id,
      count: settings.handSize,
    };
    events.push(dealt);
    state = apply(state, dealt);
  }
  return [...events, ...startRound(state, context)];
}

function fail(error: string): Decision {
  return { error, ok: false };
}

function ok(events: GameEvent[]): Decision {
  return { events, ok: true };
}

/** The next czar's `roundStarted`, plus Rando's answer if enabled. */
function startRound(
  state: GameState,
  context: Context,
): GameEvent[] {
  const humans = state.players.filter((p) => !p.rando);
  const last = humans.findIndex(
    (p) => p.id === state.round?.czarId,
  );
  const czar = humans[(last + 1) % humans.length];
  const started: GameEvent = {
    type: 'roundStarted',
    czarId: czar.id,
  };
  const events: GameEvent[] = [started];
  if (state.settings.rando) {
    const next = apply(state, started);
    events.push({
      type: 'randoPlayed',
      count: context.pickOf(next.round!.promptId),
    });
  }
  return events;
}
