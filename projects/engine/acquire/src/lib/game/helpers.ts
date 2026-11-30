import { ensure, fail } from '@bradkovach/engines';

import type { ChainId, Phases, TileAddress } from '../schemas';

import { HAND_SIZE } from '../constants';
import { computeBonuses } from '../pricing';
import { seatsFrom, unincorporatedGroup } from '../rules';
import { finalScore } from '../scoring';
import { chainSize, chainSizes, remainingTiles } from '../state';
import { Ctx, MergeContext, Out } from './handlers';

export function continueMerge(
  out: Out,
  mergemaker: string,
  tile: TileAddress,
  survivor: ChainId,
  remaining: ChainId[],
) {
  if (remaining.length === 0) {
    out.emit({
      type: 'mergeCompleted',
      survivor,
      tiles: unincorporatedGroup(out.state, tile),
    });
    return setPhase(out, {
      kind: 'buyStock',
      playerId: mergemaker,
    });
  }
  const sizes = chainSizes(out.state);
  const largest = Math.max(...remaining.map((c) => sizes[c]));
  const candidates = remaining.filter(
    (c) => sizes[c] === largest,
  );
  if (candidates.length > 1) {
    return setPhase(out, {
      kind: 'chooseAcquired',
      playerId: mergemaker,
      candidates,
      remaining,
      survivor,
      tile,
    });
  }
  startAcquisition(
    out,
    mergemaker,
    tile,
    survivor,
    candidates[0],
    remaining.filter((c) => c !== candidates[0]),
  );
}
/** Draws a random tile from the pile; false when it is empty. */

export function dealHands(out: Out, order: readonly string[]) {
  for (const id of order) {
    for (let i = 0; i < HAND_SIZE; i++) {
      draw(out, id);
    }
  }
}

export function draw(out: Out, playerId: string): boolean {
  const pile = remainingTiles(out.state);
  if (pile.length === 0) {
    return false;
  }
  const tile = pile[Math.floor(out.random() * pile.length)];
  out.emit({ type: 'tileDrawn', playerId, tile });
  return true;
}
export function endGame(out: Out) {
  const { state } = out;
  const results = finalScore({
    chainSizes: chainSizes(state),
    mode: state.settings.mode,
    players: state.players.map((p) => ({
      id: p.id,
      cash: state.cash[p.id],
      holdings: state.stock[p.id],
    })),
  });
  for (const [chain, payouts] of Object.entries(
    results.bonuses,
  )) {
    out.emit({
      type: 'bonusesPaid',
      chain: chain as ChainId,
      final: true,
      payouts,
    });
  }
  out.emit({ type: 'gameEnded', results });
  setPhase(out, { kind: 'gameOver' });
}
export function nextHolder(
  out: Out,
  context: MergeContext,
  holders: string[],
) {
  const [playerId, ...queue] = holders;
  if (playerId) {
    return setPhase(out, {
      ...context,
      kind: 'disposeStock',
      playerId,
      queue,
    });
  }
  out.emit({
    type: 'mergeChainAcquired',
    chain: context.acquired,
    survivor: context.survivor,
  });
  continueMerge(
    out,
    context.mergemaker,
    context.tile,
    context.survivor,
    context.remaining,
  );
}

export function requireTurn(ctx: Ctx): void {
  const { phase } = ctx.state;
  if (phase.kind === 'notStarted' || phase.kind === 'gameOver') {
    fail('The game is not in progress');
  }
  ensure(phase.playerId === ctx.playerId, 'It is not your turn');
}

export function setPhase(out: Out, phase: Phases.Any): void {
  out.emit({ type: 'gamePhaseSet', phase });
}

export function startAcquisition(
  out: Out,
  mergemaker: string,
  tile: TileAddress,
  survivor: ChainId,
  acquired: ChainId,
  remaining: ChainId[],
) {
  const { state } = out;
  const holdings = Object.fromEntries(
    state.players.map((p) => [
      p.id,
      state.stock[p.id][acquired],
    ]),
  );
  out.emit({
    type: 'bonusesPaid',
    chain: acquired,
    final: false,
    payouts: computeBonuses(
      holdings,
      acquired,
      chainSize(state, acquired),
      state.settings.mode,
    ),
  });
  const holders = seatsFrom(state, mergemaker).filter(
    (id) => state.stock[id][acquired] > 0,
  );
  nextHolder(
    out,
    { acquired, mergemaker, remaining, survivor, tile },
    holders,
  );
}
