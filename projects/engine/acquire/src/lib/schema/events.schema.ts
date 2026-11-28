import { z } from 'zod';

import { BonusesPaidEvent } from './events/bonuses-paid';
import { ChainAcquiredEvent } from './events/chain-acquired';
import { ChainFoundedEvent } from './events/chain-founded';
import { ChainGrownEvent } from './events/chain-grown';
import { EndDeclaredEvent } from './events/end-declared';
import { GameEndedEvent } from './events/game-ended';
import { GameStartedEvent } from './events/game-started';
import { MergeCompletedEvent } from './events/merge-completed';
import { MergeStartedEvent } from './events/merge-started';
import { PhaseSetEvent } from './events/phase-set';
import { PlacementPassedEvent } from './events/placement-passed';
import { StartTileDrawnEvent } from './events/start-tile-drawn';
import { StockDisposedEvent } from './events/stock-disposed';
import { StockPurchasedEvent } from './events/stock-purchased';
import { TileDrawnEvent } from './events/tile-drawn';
import { TilePlacedEvent } from './events/tile-placed';
import { TilesDiscardedEvent } from './events/tiles-discarded';
import { TurnOrderSetEvent } from './events/turn-order-set';

export const GameStarted = GameStartedEvent;
export type GameStarted = z.infer<typeof GameStarted>;

export const StartTileDrawn = StartTileDrawnEvent;
export type StartTileDrawn = z.infer<typeof StartTileDrawn>;

export const TurnOrderSet = TurnOrderSetEvent;
export type TurnOrderSet = z.infer<typeof TurnOrderSet>;

export const TileDrawn = TileDrawnEvent;
export type TileDrawn = z.infer<typeof TileDrawn>;

export const TilePlaced = TilePlacedEvent;
export type TilePlaced = z.infer<typeof TilePlaced>;

export const PlacementPassed = PlacementPassedEvent;
export type PlacementPassed = z.infer<typeof PlacementPassed>;

export const ChainFounded = ChainFoundedEvent;
export type ChainFounded = z.infer<typeof ChainFounded>;

export const ChainGrown = ChainGrownEvent;
export type ChainGrown = z.infer<typeof ChainGrown>;

export const MergeStarted = MergeStartedEvent;
export type MergeStarted = z.infer<typeof MergeStarted>;

export const BonusesPaid = BonusesPaidEvent;
export type BonusesPaid = z.infer<typeof BonusesPaid>;

export const StockDisposed = StockDisposedEvent;
export type StockDisposed = z.infer<typeof StockDisposed>;

export const ChainAcquired = ChainAcquiredEvent;
export type ChainAcquired = z.infer<typeof ChainAcquired>;

export const MergeCompleted = MergeCompletedEvent;
export type MergeCompleted = z.infer<typeof MergeCompleted>;

export const StockPurchased = StockPurchasedEvent;
export type StockPurchased = z.infer<typeof StockPurchased>;

export const TilesDiscarded = TilesDiscardedEvent;
export type TilesDiscarded = z.infer<typeof TilesDiscarded>;

export const EndDeclared = EndDeclaredEvent;
export type EndDeclared = z.infer<typeof EndDeclared>;

export const PhaseSet = PhaseSetEvent;
export type PhaseSet = z.infer<typeof PhaseSet>;

export const GameEnded = GameEndedEvent;
export type GameEnded = z.infer<typeof GameEnded>;

/**
 * Facts appended to the game log. Replaying them through `apply`
 * rebuilds state. `redactEvent` strips a drawn tile from other
 * viewers; other optional fields keep older logs parseable.
 */
export const Any = z.discriminatedUnion('type', [
  GameStarted,
  StartTileDrawn,
  TurnOrderSet,
  TileDrawn,
  TilePlaced,
  PlacementPassed,
  ChainFounded,
  ChainGrown,
  MergeStarted,
  BonusesPaid,
  StockDisposed,
  ChainAcquired,
  MergeCompleted,
  StockPurchased,
  TilesDiscarded,
  EndDeclared,
  PhaseSet,
  GameEnded,
]);
export type Any = z.infer<typeof Any>;
export type AnyType = Any['type'];
