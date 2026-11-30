import { draft, type EventReducers } from '@bradkovach/engines';

import type { ChainId, Events, TileAddress } from '../schemas';
import type { AcquireState } from '../types';

import { STARTING_CASH } from '../constants';
import { emptyCounts } from '../state';

/** One pure reducer per event; `draft` edits a copy of state. */
export const reducers: EventReducers<AcquireState, Events.Any> =
  {
    bonusesPaid: draft((state, event) => {
      for (const [player, amount] of Object.entries(
        event.payouts,
      )) {
        state.cash[player] = (state.cash[player] ?? 0) + amount;
      }
    }),
    chainFounded: draft((state, event) => {
      const {
        playerId,
        chain,
        founderCash,
        founderShare,
        tiles,
      } = event;
      for (const tile of tiles) {
        state.board[tile] = chain;
      }
      if (founderShare) {
        state.bank[chain]--;
        state.stock[playerId][chain]++;
      }
      state.cash[playerId] += founderCash;
    }),
    gameEndDeclared: draft((state) => {
      state.endDeclared = true;
    }),
    gameEnded: draft((state, event) => {
      state.results = event.results;
      state.cash = { ...event.results.finalCash };
    }),
    gamePhaseSet: draft((state, event) => {
      state.phase = event.phase;
    }),
    gamePlayerOrderSet: draft((state, event) => {
      const byId = new Map(state.players.map((p) => [p.id, p]));
      state.players = event.order.map((id) => byId.get(id)!);
    }),
    gameStarted: draft((state, event) => {
      state.settings = event.settings;
      state.players = event.players;
      for (const { id } of event.players) {
        state.cash[id] = STARTING_CASH;
        state.stock[id] = emptyCounts();
        state.hands[id] = [];
      }
    }),
    mergeChainAcquired: draft((state, event) => {
      for (const [tile, chain] of Object.entries(
        state.board,
      ) as [TileAddress, ChainId | null][]) {
        if (chain === event.chain) {
          state.board[tile] = event.survivor;
        }
      }
    }),
    mergeChainExpanded: draft((state, event) => {
      for (const tile of event.tiles) {
        state.board[tile] = event.chain;
      }
    }),
    mergeCompleted: draft((state, event) => {
      for (const tile of event.tiles) {
        state.board[tile] = event.survivor;
      }
    }),
    mergeStarted: (state) => state,
    stockDisposed: draft((state, event) => {
      const { playerId, cash, chain, survivor } = event;
      const sell = event.sell ?? 0;
      const trade = event.trade ?? 0;
      const holdings = state.stock[playerId];
      holdings[chain] -= sell + trade;
      state.bank[chain] += sell + trade;
      holdings[survivor] += trade / 2;
      state.bank[survivor] -= trade / 2;
      state.cash[playerId] += cash ?? 0;
    }),
    stockPurchased: draft((state, event) => {
      for (const [chain, count] of Object.entries(
        event.purchases ?? {},
      ) as [ChainId, number][]) {
        state.bank[chain] -= count;
        state.stock[event.playerId][chain] += count;
      }
      state.cash[event.playerId] -= event.cost ?? 0;
    }),
    tileDrawn: draft((state, event) => {
      if (event.tile) {
        state.hands[event.playerId].push(event.tile);
      }
    }),
    tilePlaced: draft((state, event) => {
      state.hands[event.playerId] = state.hands[
        event.playerId
      ].filter((tile) => tile !== event.tile);
      state.board[event.tile] = null;
    }),
    tilesDiscarded: draft((state, event) => {
      state.hands[event.playerId] = state.hands[
        event.playerId
      ].filter((tile) => !event.tiles.includes(tile));
      state.discarded.push(...event.tiles);
    }),
    turnPassed: (state) => state,
    turnStarted: draft((state, event) => {
      state.board[event.tile] = null;
    }),
  };
