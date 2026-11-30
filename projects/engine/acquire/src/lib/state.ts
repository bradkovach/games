import type {
  AcquireResults,
  AcquireSettings,
  ChainCounts,
  ChainId,
  Events,
  Phases,
  PlayerId,
  PlayerInfo,
  TileAddress,
} from './schemas';

import {
  ALL_TILES,
  CHAINS,
  SHARES_PER_CHAIN,
  STARTING_CASH,
} from './constants';

export interface AcquireState {
  bank: ChainCounts;
  /** Placed tiles; `null` marks an unincorporated tile. */
  board: Partial<Record<TileAddress, ChainId | null>>;
  cash: Record<PlayerId, number>;
  discarded: TileAddress[];
  endDeclared: boolean;
  hands: Record<PlayerId, TileAddress[]>;
  phase: Phases.Any;
  /** Players in turn order. */
  players: PlayerInfo[];
  results?: AcquireResults;
  settings: AcquireSettings;
  stock: Record<PlayerId, ChainCounts>;
}

export function activeChains(state: AcquireState): ChainId[] {
  const sizes = chainSizes(state);
  return CHAINS.filter(
    (chain) => sizes[chain] && sizes[chain] > 0,
  );
}

/** Pure reducer. Events are trusted; legality lives in `decide`. */
export function apply(
  state: AcquireState,
  event: Events.Any,
): AcquireState {
  const next = structuredClone(state);
  switch (event.type) {
    case 'bonusesPaid':
      addPayouts(next.cash, event.payouts);
      break;
    case 'chainFounded': {
      const {
        playerId,
        chain,
        founderCash,
        founderShare,
        tiles,
      } = event;
      for (const tile of tiles) {
        next.board[tile] = chain;
      }
      if (founderShare) {
        next.bank[chain]--;
        next.stock[playerId][chain]++;
      }
      next.cash[playerId] += founderCash;
      break;
    }
    case 'gameEndDeclared':
      next.endDeclared = true;
      break;
    case 'gameEnded':
      next.results = event.results;
      next.cash = { ...event.results.finalCash };
      break;
    case 'gamePhaseSet':
      next.phase = event.phase;
      break;
    case 'gamePlayerOrderSet': {
      const byId = new Map(next.players.map((p) => [p.id, p]));
      next.players = event.order.map((id) => byId.get(id)!);
      break;
    }
    case 'gameStarted':
      next.settings = event.settings;
      next.players = event.players;
      for (const { id } of event.players) {
        next.cash[id] = STARTING_CASH;
        next.stock[id] = emptyCounts();
        next.hands[id] = [];
      }
      break;
    case 'mergeChainAcquired':
      for (const [tile, chain] of Object.entries(next.board) as [
        TileAddress,
        ChainId | null,
      ][]) {
        if (chain === event.chain) {
          next.board[tile] = event.survivor;
        }
      }
      break;
    case 'mergeChainExpanded':
      for (const tile of event.tiles) {
        next.board[tile] = event.chain;
      }
      break;
    case 'mergeCompleted':
      for (const tile of event.tiles) {
        next.board[tile] = event.survivor;
      }
      break;
    case 'mergeStarted':
    case 'turnPassed':
      break;
    case 'stockDisposed': {
      const { playerId, cash, chain, survivor } = event;
      const sell = event.sell ?? 0;
      const trade = event.trade ?? 0;
      const holdings = next.stock[playerId];
      holdings[chain] -= sell + trade;
      next.bank[chain] += sell + trade;
      holdings[survivor] += trade / 2;
      next.bank[survivor] -= trade / 2;
      next.cash[playerId] += cash ?? 0;
      break;
    }
    case 'stockPurchased':
      for (const [chain, count] of Object.entries(
        event.purchases ?? {},
      ) as [ChainId, number][]) {
        next.bank[chain] -= count;
        next.stock[event.playerId][chain] += count;
      }
      next.cash[event.playerId] -= event.cost ?? 0;
      break;
    case 'tileDrawn':
      if (event.tile) {
        next.hands[event.playerId].push(event.tile);
      }
      break;
    case 'tilePlaced':
      next.hands[event.playerId] = next.hands[
        event.playerId
      ].filter((tile) => tile !== event.tile);
      next.board[event.tile] = null;
      break;
    case 'tilesDiscarded':
      next.hands[event.playerId] = next.hands[
        event.playerId
      ].filter((tile) => !event.tiles.includes(tile));
      next.discarded.push(...event.tiles);
      break;
    case 'turnStarted':
      next.board[event.tile] = null;
      break;
  }
  return next;
}

export function chainSize(
  state: AcquireState,
  chain: ChainId,
): number {
  let size = 0;
  for (const value of Object.values(state.board)) {
    if (value === chain) {
      size++;
    }
  }
  return size;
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

export function replay(
  events: readonly Events.Any[],
): AcquireState {
  return events.reduce(apply, initialState());
}

function addPayouts(
  cash: Record<string, number>,
  payouts: Record<string, number>,
): void {
  for (const [player, amount] of Object.entries(payouts)) {
    cash[player] = (cash[player] ?? 0) + amount;
  }
}
