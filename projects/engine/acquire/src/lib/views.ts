import type {
  AcquireResults,
  AcquireSettings,
  ChainCounts,
  ChainId,
  Events,
  Phases,
  PlayerId,
  TileAddress,
} from './schemas';

import { CHAINS, SAFE_SIZE } from './constants';
import { sharePrice } from './pricing';
import { canDeclareEnd, tileStatus } from './rules';
import { type TileStatus } from './schema/base.schema';
import { chainSizes, remainingTiles } from './state';
import { type AcquireState } from './types';

export interface ChainSummary {
  active: boolean;
  bank: number;
  chain: ChainId;
  price: number;
  safe: boolean;
  size: number;
}

export interface PlayerSummary {
  id: string;
  name: string;
  /** Omitted for other players when holdings are secret. */
  cash?: number;
  handCount: number;
  stock?: ChainCounts;
}

export interface PlayerView extends PublicView {
  me: {
    id: string;
    cash: number;
    hand: { status: TileStatus; tile: TileAddress }[];
    stock: ChainCounts;
  };
}

/** Everything anyone at the table (or a spectator) may see. */
export interface PublicView {
  bagCount: number;
  board: Partial<Record<TileAddress, ChainId | null>>;
  canDeclareEnd: boolean;
  chains: ChainSummary[];
  discarded: TileAddress[];
  endDeclared: boolean;
  phase: Phases.Any;
  players: PlayerSummary[];
  results?: AcquireResults;
  settings: AcquireSettings;
}

export function playerView(
  state: AcquireState,
  playerId: string,
): PlayerView {
  const view = publicView(state);
  return {
    ...view,
    me: {
      id: playerId,
      cash: state.cash[playerId] ?? 0,
      hand: (state.hands[playerId] ?? []).map((tile) => ({
        status: tileStatus(state, tile),
        tile,
      })),
      stock: { ...state.stock[playerId] },
    },
  };
}

export function publicView(state: AcquireState): PublicView {
  const sizes = chainSizes(state);
  const hidden = holdingsHidden(state);
  return {
    bagCount: remainingTiles(state).length,
    board: { ...state.board },
    canDeclareEnd: canDeclareEnd(state),
    chains: CHAINS.map((chain) => ({
      active: sizes[chain] > 0,
      bank: state.bank[chain],
      chain,
      price: sharePrice(chain, sizes[chain]),
      safe: sizes[chain] >= SAFE_SIZE,
      size: sizes[chain],
    })),
    discarded: [...state.discarded],
    endDeclared: state.endDeclared,
    phase: state.phase,
    players: state.players.map(({ id, name }) => ({
      id,
      name,
      handCount: state.hands[id]?.length ?? 0,
      ...(hidden
        ? {}
        : {
            cash: state.cash[id],
            stock: { ...state.stock[id] },
          }),
    })),
    results: state.results,
    settings: state.settings,
  };
}

/**
 * Strips hidden information from an event before it is sent to
 * `viewerId` (`null` for spectators). Only tile draws are private;
 * transactions happen in the open even when holdings are secret,
 * because secrecy covers running totals, not individual trades.
 */
export function redactEvent(
  event: Events.Any,
  viewerId: null | PlayerId,
): Events.Any {
  return event.type === 'tileDrawn' &&
    event.playerId !== viewerId
    ? ({
        type: event.type,
        playerId: event.playerId,
      } as Events.Any)
    : event;
}

function holdingsHidden(state: AcquireState): boolean {
  return (
    state.settings.secretHoldings &&
    state.phase.kind !== 'gameOver'
  );
}
