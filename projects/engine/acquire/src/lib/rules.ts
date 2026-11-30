import { z } from 'zod';

import {
  CHAINS,
  END_SIZE,
  SAFE_SIZE,
  TILE_STATUS,
} from './constants';
import { ChainId, PlayerId, TileAddress } from './schemas';
import {
  type AcquireState,
  activeChains,
  chainSize,
  chainSizes,
  remainingTiles,
} from './state';
import { neighbors } from './tiles';

export type Placement =
  | { kind: 'dead' }
  | { kind: 'found'; group: TileAddress[] }
  | { kind: 'grow'; chain: ChainId; group: TileAddress[] }
  | { kind: 'independent' }
  | { kind: 'merge'; chains: ChainId[] }
  | { kind: 'unplayable' };

export const TileStatus = z.enum(TILE_STATUS);
export type TileStatus = z.infer<typeof TileStatus>;

export function adjacentChains(
  state: AcquireState,
  tile: TileAddress,
): ChainId[] {
  const chains = new Set<ChainId>();
  for (const next of neighbors(tile)) {
    const chain = state.board[next];
    if (chain) {
      chains.add(chain);
    }
  }
  return CHAINS.filter((chain) => chains.has(chain));
}

export function availableChains(state: AcquireState): ChainId[] {
  const active = new Set(activeChains(state));
  return CHAINS.filter((chain) => !active.has(chain));
}

export function canDeclareEnd(state: AcquireState): boolean {
  const active = activeChains(state);
  const sizes = chainSizes(state);
  if (active.some((chain) => sizes[chain] >= END_SIZE)) {
    return true;
  }
  if (
    active.length > 0 &&
    active.every((chain) => sizes[chain] >= SAFE_SIZE)
  ) {
    return true;
  }
  // Escape hatch so a game with no tiles left to play can finish.
  return (
    remainingTiles(state).length === 0 &&
    state.players.every((p) => !hasPlayableTile(state, p.id))
  );
}

export function classifyPlacement(
  state: AcquireState,
  tile: TileAddress,
): Placement {
  const chains = adjacentChains(state, tile);
  if (chains.length > 1) {
    const safe = chains.filter((chain) => isSafe(state, chain));
    return safe.length > 1
      ? { kind: 'dead' }
      : { kind: 'merge', chains };
  }

  const group = unincorporatedGroup(state, tile);
  if (chains.length === 1) {
    return { kind: 'grow', chain: chains[0], group };
  }

  if (group.length > 1) {
    return availableChains(state).length > 0
      ? { kind: 'found', group }
      : { kind: 'unplayable' };
  }
  return { kind: 'independent' };
}

export function hasPlayableTile(
  state: AcquireState,
  playerId: PlayerId,
): boolean {
  return (state.hands[playerId] ?? []).some(
    (tile) => tileStatus(state, tile) === 'playable',
  );
}

export function isSafe(
  state: AcquireState,
  chain: ChainId,
): boolean {
  return chainSize(state, chain) >= SAFE_SIZE;
}

/**
 * Size the survivor will reach once the merger in progress is
 * finished: every chain being merged, the placed tile and the
 * loose tiles it connects.
 */
export function mergedSize(
  state: Pick<AcquireState, 'board'>,
  merger: {
    acquired: ChainId;
    remaining: ChainId[];
    survivor: ChainId;
    tile: TileAddress;
  },
): number {
  const sizes = chainSizes(state);
  const chains = new Set([
    merger.acquired,
    merger.survivor,
    ...merger.remaining,
  ]);
  let size = 0;
  for (const chain of chains) {
    size += sizes[chain];
  }
  return size + unincorporatedGroup(state, merger.tile).length;
}

/** Seat order starting at `playerId`. */
export function seatsFrom(
  state: AcquireState,
  firstPlayerId: PlayerId,
): PlayerId[] {
  const ids = state.players.map((p) => p.id);
  const start = ids.indexOf(firstPlayerId);
  return [...ids.slice(start), ...ids.slice(0, start)];
}

export function tileStatus(
  state: AcquireState,
  tile: TileAddress,
): TileStatus {
  const { kind } = classifyPlacement(state, tile);
  return kind === 'dead' || kind === 'unplayable'
    ? kind
    : 'playable';
}

/**
 * Unincorporated tiles connected to `tile` (inclusive), treating
 * `tile` as placed even if it is not on the board yet.
 */
export function unincorporatedGroup(
  state: Pick<AcquireState, 'board'>,
  tile: TileAddress,
): TileAddress[] {
  const seen = new Set<TileAddress>([tile]);
  const stack = [tile];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const next of neighbors(current)) {
      if (!seen.has(next) && state.board[next] === null) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return [...seen];
}
