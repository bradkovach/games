import {
  type CommandContext,
  type CommandHandlers,
  type EmitContext,
  ensure,
  inPhase,
} from '@bradkovach/engines';

import type {
  ChainCounts,
  ChainId,
  Commands,
  Events,
  Phases,
} from '../schemas';

import { MAX_PURCHASE } from '../constants';
import { sharePrice } from '../pricing';
import {
  adjacentChains,
  availableChains,
  canDeclareEnd,
  classifyPlacement,
  hasPlayableTile,
  tileStatus,
  unincorporatedGroup,
} from '../rules';
import { activeChains, chainSize, chainSizes } from '../state';
import { type AcquireState } from '../types';
import {
  continueMerge,
  draw,
  endGame,
  nextHolder,
  setPhase,
  startAcquisition,
} from './helpers';

export type Ctx = CommandContext<AcquireState, Events.Any>;
export type MergeContext = Omit<
  Phases.DisposeStock,
  'kind' | 'playerId' | 'queue'
>;

export type Out = EmitContext<AcquireState, Events.Any>;

export const handlers: CommandHandlers<
  AcquireState,
  Commands.Any,
  Events.Any
> = {
  chooseAcquired(ctx, command) {
    const phase = inPhase(ctx.state.phase, 'chooseAcquired');
    ensure(
      phase.candidates.includes(command.chain),
      'That chain cannot be acquired next',
    );
    startAcquisition(
      ctx,
      phase.playerId,
      phase.tile,
      phase.survivor,
      command.chain,
      phase.remaining.filter((c) => c !== command.chain),
    );
  },
  chooseSurvivor(ctx, command) {
    const phase = inPhase(ctx.state.phase, 'chooseSurvivor');
    ensure(
      phase.candidates.includes(command.chain),
      'That chain cannot survive this merger',
    );
    continueMerge(
      ctx,
      phase.playerId,
      phase.tile,
      command.chain,
      adjacentChains(ctx.state, phase.tile).filter(
        (c) => c !== command.chain,
      ),
    );
  },
  declareEnd(ctx) {
    inPhase(
      ctx.state.phase,
      ['placeTile', 'buyStock'],
      'You can only declare the end during your turn',
    );
    ensure(
      !ctx.state.endDeclared,
      'The end is already declared',
    );
    ensure(
      canDeclareEnd(ctx.state),
      'The game end conditions are not met',
    );

    ctx.emit({
      type: 'gameEndDeclared',
      playerId: ctx.playerId,
    });
  },
  disposeStock(ctx, command) {
    const phase = inPhase(ctx.state.phase, 'disposeStock');
    // disposeStock(ctx, phase, command.sell, command.trade);
    const out = ctx;
    const { sell, trade } = command;
    const { playerId, acquired, queue, survivor } = phase;
    const owned = out.state.stock[playerId][acquired];
    ensure(
      sell + trade <= owned,
      'You do not own that many shares',
    );
    ensure(
      trade / 2 <= out.state.bank[survivor],
      'Not enough surviving-chain shares to trade for',
    );
    if (sell > 0 || trade > 0) {
      const price = sharePrice(
        acquired,
        chainSize(out.state, acquired),
      );
      out.emit({
        type: 'stockDisposed',
        playerId,
        cash: sell * price,
        chain: acquired,
        sell,
        survivor,
        trade,
      });
    }
    const { mergemaker, remaining, tile } = phase;
    nextHolder(
      out,
      { acquired, mergemaker, remaining, survivor, tile },
      queue,
    );
  },
  endTurn(ctx, command) {
    inPhase(ctx.state.phase, 'buyStock', 'Place a tile first');
    // endTurn(ctx, ctx.playerId, command);
    const out = ctx;
    const playerId = ctx.playerId;

    const purchases = Object.entries({
      ...command.purchases,
    }).filter(([, count]) => count && count > 0) as [
      ChainId,
      number,
    ][];
    const total = purchases.reduce(
      (sum, [, count]) => sum + count,
      0,
    );
    ensure(
      total <= MAX_PURCHASE,
      'You may buy at most 3 shares',
    );
    const active = activeChains(out.state);
    let cost = 0;
    for (const [chain, count] of purchases) {
      ensure(active.includes(chain), 'That chain is not active');
      ensure(
        out.state.bank[chain] >= count,
        'Not enough shares left in the bank',
      );
      cost +=
        count * sharePrice(chain, chainSize(out.state, chain));
    }
    ensure(cost <= out.state.cash[playerId], 'Not enough cash');
    if (purchases.length > 0) {
      out.emit({
        type: 'stockPurchased',
        playerId,
        cost,
        purchases: Object.fromEntries(purchases) as ChainCounts,
      });
    }

    if (out.state.endDeclared) {
      return endGame(out);
    }

    draw(out, playerId);
    if (command.discardDead) {
      const dead = out.state.hands[playerId].filter(
        (tile) => tileStatus(out.state, tile) === 'dead',
      );
      if (dead.length > 0) {
        out.emit({
          type: 'tilesDiscarded',
          playerId,
          tiles: dead,
        });
        dead.forEach(() => draw(out, playerId));
      }
    }

    const ids = out.state.players.map((p) => p.id);
    const next = ids[(ids.indexOf(playerId) + 1) % ids.length];
    setPhase(out, { kind: 'placeTile', playerId: next });
  },
  foundChain(ctx, command) {
    const phase = inPhase(ctx.state.phase, 'foundChain');
    ensure(
      availableChains(ctx.state).includes(command.chain),
      'That chain is already on the board',
    );
    const tiles = unincorporatedGroup(ctx.state, phase.tile);
    const founderShare = ctx.state.bank[command.chain] > 0;
    ctx.emit({
      type: 'chainFounded',
      playerId: ctx.playerId,
      chain: command.chain,
      founderCash: founderShare
        ? 0
        : sharePrice(command.chain, tiles.length),
      founderShare,
      tiles,
    });
    setPhase(ctx, { kind: 'buyStock', playerId: ctx.playerId });
  },
  passPlacement(ctx) {
    inPhase(ctx.state.phase, 'placeTile');
    ensure(
      !hasPlayableTile(ctx.state, ctx.playerId),
      'You have a playable tile',
    );
    ctx.emit({
      type: 'turnPassed',
      playerId: ctx.playerId,
    });
    setPhase(ctx, { kind: 'buyStock', playerId: ctx.playerId });
  },
  placeTile: function (ctx, { tile }: Commands.PlaceTile) {
    const playerId = ctx.playerId;
    inPhase(ctx.state.phase, 'placeTile');

    ensure(
      ctx.state.hands[playerId].includes(tile),
      'That tile is not in your hand',
    );
    const placement = classifyPlacement(ctx.state, tile);
    ensure(
      placement.kind !== 'dead',
      'That tile would merge two safe chains',
    );
    ensure(
      placement.kind !== 'unplayable',
      'No chains are available to found',
    );

    ctx.emit({ type: 'tilePlaced', playerId, tile });

    switch (placement.kind) {
      case 'found':
        return setPhase(ctx, {
          kind: 'foundChain',
          playerId,
          tile,
        });
      case 'grow':
        ctx.emit({
          type: 'mergeChainExpanded',
          chain: placement.chain,
          tiles: placement.group,
        });
        return setPhase(ctx, { kind: 'buyStock', playerId });
      case 'independent':
        return setPhase(ctx, { kind: 'buyStock', playerId });
      case 'merge': {
        ctx.emit({
          type: 'mergeStarted',
          playerId,
          chains: placement.chains,
          tile,
        });
        const sizes = chainSizes(ctx.state);
        const largest = Math.max(
          ...placement.chains.map((c) => sizes[c]),
        );
        const candidates = placement.chains.filter(
          (c) => sizes[c] === largest,
        );
        if (candidates.length > 1) {
          return setPhase(ctx, {
            kind: 'chooseSurvivor',
            playerId,
            candidates,
            tile,
          });
        }
        return continueMerge(
          ctx,
          playerId,
          tile,
          candidates[0],
          placement.chains.filter((c) => c !== candidates[0]),
        );
      }
    }
  },
};
