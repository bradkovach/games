import type { GameEvent, GameSettings } from './schemas';

import { RANDO_ID } from './schemas';
import { seededShuffle } from './shuffle';

export interface GameState {
  discards: { prompt: number[]; response: number[] };
  epochs: { prompt: number; response: number };
  hands: Record<string, number[]>;
  phase: Phase;
  piles: { prompt: number[]; response: number[] };
  players: PlayerState[];
  round: null | RoundState;
  seed: string;
  settings: GameSettings;
  winnerIds: string[];
}

export type Phase =
  'gameOver' | 'judging' | 'lobby' | 'playing' | 'roundOver';

export interface Play {
  playerId: string;
  cardIds: number[];
}

export interface PlayerState {
  id: string;
  name: string;
  rando: boolean;
  score: number;
}

export interface RoundState {
  czarId: string;
  promptId: number;
  number: number;
  plays: Play[];
  /** The play the czar picked, or -1 until then. */
  winningIndex: number;
}

type Kind = 'prompt' | 'response';

/** Applies one event; the only way state changes. */
export function apply(
  state: GameState,
  event: GameEvent,
): GameState {
  switch (event.type) {
    case 'dealt': {
      const next = clone(state);
      const cards = take(next, 'response', event.count);
      next.hands[event.playerId] = [
        ...(next.hands[event.playerId] ?? []),
        ...cards,
      ];
      return next;
    }
    case 'judged': {
      const next = clone(state);
      const round = next.round!;
      round.winningIndex = event.playIndex;
      const winner = next.players.find(
        (p) => p.id === event.winnerId,
      );
      if (winner) {
        winner.score += 1;
      }
      for (const play of round.plays) {
        next.discards.response.push(...play.cardIds);
      }
      next.discards.prompt.push(round.promptId);
      if (winner && winner.score >= next.settings.winScore) {
        next.phase = 'gameOver';
        next.winnerIds = [winner.id];
      } else {
        next.phase = 'roundOver';
      }
      return next;
    }
    case 'played': {
      const next = clone(state);
      const hand = next.hands[event.playerId] ?? [];
      next.hands[event.playerId] = hand.filter(
        (id) => !event.cardIds.includes(id),
      );
      next.round!.plays.push({
        playerId: event.playerId,
        cardIds: event.cardIds,
      });
      return settle(next);
    }
    case 'randoPlayed': {
      const next = clone(state);
      const cardIds = take(next, 'response', event.count);
      next.round!.plays.push({ playerId: RANDO_ID, cardIds });
      return settle(next);
    }
    case 'roundStarted': {
      const next = clone(state);
      const [promptId = -1] = take(next, 'prompt', 1);
      next.round = {
        czarId: event.czarId,
        promptId,
        number: (state.round?.number ?? 0) + 1,
        plays: [],
        winningIndex: -1,
      };
      next.phase = 'playing';
      return next;
    }
    case 'started': {
      const next = initialState();
      next.seed = event.seed;
      next.settings = event.settings;
      next.players = event.players.map((p) => ({
        ...p,
        rando: false,
        score: 0,
      }));
      if (event.settings.rando) {
        next.players.push({
          id: RANDO_ID,
          name: 'Rando Cardrissian',
          rando: true,
          score: 0,
        });
      }
      next.piles.prompt = seededShuffle(
        sorted(event.promptIds),
        `${event.seed}:prompt:0`,
      );
      next.piles.response = seededShuffle(
        sorted(event.responseIds),
        `${event.seed}:response:0`,
      );
      next.epochs = { prompt: 1, response: 1 };
      for (const p of event.players) {
        next.hands[p.id] = [];
      }
      next.phase = 'playing';
      return next;
    }
  }
}

export function initialState(): GameState {
  return {
    discards: { prompt: [], response: [] },
    epochs: { prompt: 0, response: 0 },
    hands: {},
    phase: 'lobby',
    piles: { prompt: [], response: [] },
    players: [],
    round: null,
    seed: '',
    settings: {
      deckIds: [],
      handSize: 10,
      rando: false,
      winScore: 7,
    },
    winnerIds: [],
  };
}

/** Cards still to be drawn before a reshuffle. */
export function pileSize(state: GameState, kind: Kind): number {
  return state.piles[kind].length;
}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

/** Moves to judging once every non-czar has played. */
function settle(state: GameState): GameState {
  const round = state.round!;
  if (round.plays.length >= state.players.length - 1) {
    round.plays = seededShuffle(
      round.plays,
      `${state.seed}:judge:${round.number}`,
    );
    state.phase = 'judging';
  }
  return state;
}

function sorted(ids: readonly number[]): number[] {
  return [...ids].sort((a, b) => a - b);
}

/**
 * Draws from the top of a pile. An empty pile is rebuilt from the
 * discards alone, so no card repeats before all have been played.
 */
function take(
  state: GameState,
  kind: Kind,
  count: number,
): number[] {
  const out: number[] = [];
  while (out.length < count) {
    if (state.piles[kind].length === 0) {
      if (state.discards[kind].length === 0) {
        break;
      }
      state.piles[kind] = seededShuffle(
        sorted(state.discards[kind]),
        `${state.seed}:${kind}:${state.epochs[kind]}`,
      );
      state.epochs[kind] += 1;
      state.discards[kind] = [];
    }
    out.push(state.piles[kind].shift()!);
  }
  return out;
}
