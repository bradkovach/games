import type { PlayerView } from './views';

import { CHAINS, MAX_PURCHASE } from './constants';
import { ChainId, TileAddress } from './schemas';
import { neighbors } from './tiles';
import { LegalMoves, TilePlay } from './types';

export function legalMoves(view: PlayerView): LegalMoves {
  const { me, phase } = view;
  const myTurn = 'playerId' in phase && phase.playerId === me.id;
  const moves: LegalMoves = {
    declareEnd:
      myTurn &&
      (phase.kind === 'placeTile' ||
        phase.kind === 'buyStock') &&
      view.canDeclareEnd &&
      !view.endDeclared,
    myTurn,
    phase: phase.kind,
  };
  if (!myTurn) {
    return moves;
  }
  const chain = (id: ChainId) =>
    view.chains.find((c) => c.chain === id)!;

  switch (phase.kind) {
    case 'buyStock': {
      const options = view.chains
        .filter((c) => c.active && c.bank > 0)
        .map((c) => ({
          bank: c.bank,
          chain: c.chain,
          max: Math.min(
            MAX_PURCHASE,
            c.bank,
            Math.floor(me.cash / c.price),
          ),
          price: c.price,
        }))
        .filter((c) => c.max > 0);
      moves.buy = {
        anyActive: view.chains.some((c) => c.active),
        cash: me.cash,
        chains: options,
        max: options.length > 0 ? MAX_PURCHASE : 0,
      };
      break;
    }
    case 'chooseAcquired':
      moves.pickAcquired = [...phase.candidates];
      break;
    case 'chooseSurvivor':
      moves.pickSurvivor = [...phase.candidates];
      break;
    case 'disposeStock': {
      const owned = me.stock[phase.acquired] ?? 0;
      const bank = chain(phase.survivor).bank;
      moves.dispose = {
        acquired: phase.acquired,
        owned,
        price: chain(phase.acquired).price,
        survivor: phase.survivor,
        tradeMax: Math.floor(Math.min(owned, bank * 2) / 2) * 2,
      };
      break;
    }
    case 'foundChain':
      moves.found = view.chains
        .filter((c) => !c.active)
        .map((c) => c.chain);
      break;
    case 'placeTile':
      moves.place = me.hand
        .filter((h) => h.status === 'playable')
        .map((h) => describePlay(view, h.tile));
      moves.pass = moves.place.length === 0;
      break;
  }
  return moves;
}

function describePlay(
  view: PlayerView,
  tile: TileAddress,
): TilePlay {
  const touched = new Set<ChainId>();
  let loose = false;
  for (const next of neighbors(tile)) {
    const chainId = view.board[next];
    if (chainId) {
      touched.add(chainId);
    } else if (chainId === null) {
      loose = true;
    }
  }
  const chains = CHAINS.filter((c) => touched.has(c));
  const effect =
    chains.length > 1
      ? 'merge'
      : chains.length === 1
        ? 'grow'
        : loose
          ? 'found'
          : 'independent';
  return { chains, effect, tile };
}
