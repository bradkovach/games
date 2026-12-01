import {
  type LegalMoves,
  type PlayerView,
  type TileAddress,
  tileIdxToAddress,
  type TilePlay,
} from '@bradkovach/engines/acquire';

export type AgentMoves = Omit<LegalMoves, 'place'> & {
  place?: (Omit<TilePlay, 'tile'> & { tile: TileAddress })[];
};

/**
 * Agents name tiles by label ("5C"), so the structured views and
 * moves sent to them swap every tile index for its label.
 */
export function agentMoves(moves: LegalMoves): AgentMoves {
  return {
    ...moves,
    place: moves.place?.map((play) => ({
      ...play,
      tile: tileIdxToAddress(play.tile),
    })),
  };
}

export function agentView(
  view: PlayerView,
): Record<string, unknown> {
  const { phase } = view;
  return {
    ...view,
    board: Object.fromEntries(
      Object.entries(view.board).map(([tile, chain]) => [
        tileIdxToAddress(Number(tile)),
        chain,
      ]),
    ),
    discarded: view.discarded.map(tileIdxToAddress),
    me: {
      ...view.me,
      hand: view.me.hand.map((h) => ({
        ...h,
        tile: tileIdxToAddress(h.tile),
      })),
    },
    phase:
      'tile' in phase
        ? { ...phase, tile: tileIdxToAddress(phase.tile) }
        : phase,
  };
}
