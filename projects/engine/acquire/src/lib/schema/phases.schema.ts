import { z } from 'zod';

import { BuyStockPhase } from './phases/buy-stock';
import { ChooseAcquiredPhase } from './phases/choose-acquired';
import { ChooseSurvivorPhase } from './phases/choose-survivor';
import { DisposeStockPhase } from './phases/dispose-stock';
import { FoundChainPhase } from './phases/found-chain';
import { GameOverPhase } from './phases/game-over';
import { NotStartedPhase } from './phases/not-started';
import { PlaceTilePhase } from './phases/place-tile';

export const BuyStock = BuyStockPhase;
export type BuyStock = z.infer<typeof BuyStock>;

export const ChooseAcquired = ChooseAcquiredPhase;
export type ChooseAcquired = z.infer<typeof ChooseAcquired>;

export const ChooseSurvivor = ChooseSurvivorPhase;
export type ChooseSurvivor = z.infer<typeof ChooseSurvivor>;

export const DisposeStock = DisposeStockPhase;
export type DisposeStock = z.infer<typeof DisposeStock>;

export const FoundChain = FoundChainPhase;
export type FoundChain = z.infer<typeof FoundChain>;

export const GameOver = GameOverPhase;
export type GameOver = z.infer<typeof GameOver>;

export const NotStarted = NotStartedPhase;
export type NotStarted = z.infer<typeof NotStarted>;

export const PlaceTile = PlaceTilePhase;
export type PlaceTile = z.infer<typeof PlaceTile>;

export const Any = z.discriminatedUnion('kind', [
  NotStarted,
  PlaceTile,
  FoundChain,
  ChooseSurvivor,
  ChooseAcquired,
  DisposeStock,
  BuyStock,
  GameOver,
]);
export type Any = z.infer<typeof Any>;
export type AnyKind = z.infer<typeof Any>['kind'];
