import { z } from 'zod';

import { ChooseAcquiredCommand } from './commands/choose-acquired';
import { ChooseSurvivorCommand } from './commands/choose-survivor';
import { DeclareEndCommand } from './commands/declare-end';
import { DisposeStockCommand } from './commands/dispose-stock';
import { EndTurnCommand } from './commands/end-turn';
import { FoundChainCommand } from './commands/found-chain';
import { PassPlacementCommand } from './commands/pass-placement';
import { PlaceTileCommand } from './commands/place-tile';

/** Player intents. Shape is validated here; legality in the handlers. */
export const ChooseAcquired = ChooseAcquiredCommand;
export type ChooseAcquired = z.infer<typeof ChooseAcquired>;

export const ChooseSurvivor = ChooseSurvivorCommand;
export type ChooseSurvivor = z.infer<typeof ChooseSurvivor>;

export const DeclareEnd = DeclareEndCommand;
export type DeclareEnd = z.infer<typeof DeclareEnd>;

export const DisposeStock = DisposeStockCommand;
export type DisposeStock = z.infer<typeof DisposeStock>;

export const EndTurn = EndTurnCommand;
export type EndTurn = z.infer<typeof EndTurn>;

export const FoundChain = FoundChainCommand;
export type FoundChain = z.infer<typeof FoundChain>;

export const PassPlacement = PassPlacementCommand;
export type PassPlacement = z.infer<typeof PassPlacement>;

export const PlaceTile = PlaceTileCommand;
export type PlaceTile = z.infer<typeof PlaceTile>;

export const Any = z.discriminatedUnion('type', [
  PlaceTile,
  PassPlacement,
  FoundChain,
  ChooseSurvivor,
  ChooseAcquired,
  DisposeStock,
  DeclareEnd,
  EndTurn,
]);

export type Any = z.infer<typeof Any>;
export type AnyInput = z.input<typeof Any>;
