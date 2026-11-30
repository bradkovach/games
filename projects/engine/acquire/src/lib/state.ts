import type {
  ChainCounts,
  ChainId,
  TileAddress,
} from './schemas';

import {
  ALL_TILES,
  CHAINS,
  SHARES_PER_CHAIN,
} from './constants';
import { AcquireState } from './types';

export function activeChains(state: AcquireState): ChainId[] {
  const sizes = chainSizes(state);
  return CHAINS.filter(
    (chain) => sizes[chain] && sizes[chain] > 0,
  );
}

export function chainSize(
  state: AcquireState,
  chain: ChainId,
): number {
  return chainSizes(state)[chain] || 0;
}

export function chainSizes(
  state: Pick<AcquireState, 'board'>,
): ChainCounts {
  const sizes = emptyCounts();
  for (const value of Object.values(state.board)) {
    if (value) {
      sizes[value]++;
    }
  }
  return sizes;
}

export function emptyCounts(value = 0): ChainCounts {
  return Object.fromEntries(
    CHAINS.map((chain) => [chain, value]),
  ) as ChainCounts;
}

export function initialState(): AcquireState {
  return {
    bank: emptyCounts(SHARES_PER_CHAIN),
    board: {},
    cash: {},
    discarded: [],
    endDeclared: false,
    hands: {},
    phase: { kind: 'notStarted' },
    players: [],
    settings: { mode: 'classic', secretHoldings: false },
    stock: {},
  };
}

/** Tiles still in the draw pile (order is never stored). */
export function remainingTiles(
  state: AcquireState,
): TileAddress[] {
  const used = new Set<TileAddress>([
    ...(Object.keys(state.board) as TileAddress[]),
    ...state.discarded,
    ...Object.values(state.hands).flat(),
  ]);
  return ALL_TILES.filter((tile) => !used.has(tile));
}
