import type { Context } from './decide';
import type { GameEvent } from './schemas';
import type { GameState, Phase } from './state';

import { pileSize } from './state';

export interface PlayerSummary {
  id: string;
  name: string;
  hasPlayed: boolean;
  isCzar: boolean;
  rando: boolean;
  score: number;
}

export interface PlayerView extends PublicView {
  hand: number[];
  me: string;
}

export interface PlayView {
  /** Empty until the czar has judged. */
  playerId: string;
  cardIds: number[];
  index: number;
  /** Your own answer; the czar's list hides authors until judged. */
  mine: boolean;
  winner: boolean;
}

export interface PublicView {
  czarId: string;
  promptId: number;
  phase: Phase;
  pick: number;
  players: PlayerSummary[];
  plays: PlayView[];
  promptsLeft: number;
  responsesLeft: number;
  round: number;
  winnerIds: string[];
  winScore: number;
}

export function playerView(
  state: GameState,
  context: Context,
  playerId: string,
): PlayerView {
  return {
    ...publicView(state, context, playerId),
    hand: [...(state.hands[playerId] ?? [])],
    me: playerId,
  };
}

export function publicView(
  state: GameState,
  context: Context,
  viewer = '',
): PublicView {
  const round = state.round;
  const revealed =
    state.phase === 'roundOver' || state.phase === 'gameOver';
  const showPlays = revealed || state.phase === 'judging';
  return {
    czarId: round?.czarId ?? '',
    promptId: round?.promptId ?? -1,
    phase: state.phase,
    pick: round ? context.pickOf(round.promptId) : 0,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      hasPlayed:
        round?.plays.some((play) => play.playerId === p.id) ??
        false,
      isCzar: round?.czarId === p.id,
      rando: p.rando,
      score: p.score,
    })),
    plays:
      round && showPlays
        ? round.plays.map((play, index) => ({
            playerId: revealed ? play.playerId : '',
            cardIds: play.cardIds,
            index,
            mine: play.playerId === viewer,
            winner: revealed && index === round.winningIndex,
          }))
        : [],
    promptsLeft: pileSize(state, 'prompt'),
    responsesLeft: pileSize(state, 'response'),
    round: round?.number ?? 0,
    winnerIds: state.winnerIds,
    winScore: state.settings.winScore,
  };
}

/** Hides what `viewer` must not learn from the persisted log. */
export function redactEvent(
  event: GameEvent,
  viewer: null | string,
): GameEvent {
  switch (event.type) {
    case 'played':
      return event.playerId === viewer
        ? event
        : { ...event, cardIds: [] };
    case 'started':
      return {
        ...event,
        promptIds: [],
        responseIds: [],
        seed: '',
      };
    default:
      return event;
  }
}
