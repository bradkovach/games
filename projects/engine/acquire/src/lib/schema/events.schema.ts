import { z } from 'zod';

import { ChainFoundedEvent } from './events/ChainFounded';
import { GameEndDeclaredEvent } from './events/GameEndDeclared';
import { GameEndedEvent } from './events/GameEnded';
import { GamePhaseSetEvent } from './events/GamePhaseSet';
import { GameStartedEvent } from './events/GameStarted';
import { MergeBonusesPaidEvent } from './events/MergeBonusesPaid';
import { MergeChainAcquiredEvent } from './events/MergeChainAcquired';
import { MergeChainExpandedEvent } from './events/MergeChainExpanded';
import { MergeCompletedEvent } from './events/MergeCompleted';
import { MergeStartedEvent } from './events/MergeStarted';
import { PlayerOrderSetEvent } from './events/PlayerOrderSet';
import { StockDisposedEvent } from './events/StockDisposed';
import { StockPurchasedEvent } from './events/StockPurchased';
import { TileDrawnEvent } from './events/TileDrawn';
import { TilePlacedEvent } from './events/TilePlaced';
import { TilesDiscardedEvent } from './events/TilesDiscarded';
import { TurnPassedEvent } from './events/TurnPassed';
import { TurnStartedEvent } from './events/TurnStarted';

export const GameStarted = GameStartedEvent;
export type GameStarted = z.infer<typeof GameStarted>;

export const TurnStarted = TurnStartedEvent;
export type TurnStarted = z.infer<typeof TurnStarted>;

export const PlayerOrderSet = PlayerOrderSetEvent;
export type PlayerOrderSet = z.infer<typeof PlayerOrderSet>;

export const TileDrawn = TileDrawnEvent;
export type TileDrawn = z.infer<typeof TileDrawn>;

export const TilePlaced = TilePlacedEvent;
export type TilePlaced = z.infer<typeof TilePlaced>;

export const TurnPassed = TurnPassedEvent;
export type TurnPassed = z.infer<typeof TurnPassed>;

export const ChainFounded = ChainFoundedEvent;
export type ChainFounded = z.infer<typeof ChainFounded>;

export const MergeChainExpanded = MergeChainExpandedEvent;
export type MergeChainExpanded = z.infer<
  typeof MergeChainExpanded
>;

export const MergeStarted = MergeStartedEvent;
export type MergeStarted = z.infer<typeof MergeStarted>;

export const BonusesPaid = MergeBonusesPaidEvent;
export type BonusesPaid = z.infer<typeof BonusesPaid>;

export const StockDisposed = StockDisposedEvent;
export type StockDisposed = z.infer<typeof StockDisposedEvent>;

export const MergeChainAcquired = MergeChainAcquiredEvent;
export type MergeChainAcquired = z.infer<
  typeof MergeChainAcquired
>;

export const MergeCompleted = MergeCompletedEvent;
export type MergeCompleted = z.infer<typeof MergeCompleted>;

export const StockPurchased = StockPurchasedEvent;
export type StockPurchased = z.infer<typeof StockPurchased>;

export const TilesDiscarded = TilesDiscardedEvent;
export type TilesDiscarded = z.infer<typeof TilesDiscarded>;

export const GameEndDeclared = GameEndDeclaredEvent;
export type GameEndDeclared = z.infer<typeof GameEndDeclared>;

export const GamePhaseSet = GamePhaseSetEvent;
export type GamePhaseSet = z.infer<typeof GamePhaseSet>;

export const GameEnded = GameEndedEvent;
export type GameEnded = z.infer<typeof GameEnded>;

/**
 * Facts appended to the game log. Replaying them through `apply`
 * rebuilds state. `redactEvent` strips a drawn tile from other
 * viewers; other optional fields keep older logs parseable.
 */
export const Any = z.discriminatedUnion('type', [
  GameStarted,
  TurnStarted,
  PlayerOrderSet,
  TileDrawn,
  TilePlaced,
  TurnPassed,
  ChainFounded,
  MergeChainExpanded,
  MergeStarted,
  BonusesPaid,
  StockDisposed,
  MergeChainAcquired,
  MergeCompleted,
  StockPurchased,
  TilesDiscarded,
  GameEndDeclared,
  GamePhaseSet,
  GameEnded,
]);
export type Any = z.infer<typeof Any>;
export type AnyType = Any['type'];
