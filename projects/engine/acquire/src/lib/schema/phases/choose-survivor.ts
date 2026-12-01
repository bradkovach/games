import { z } from 'zod';

import { ChainId, PlayerId, TileIdx } from '../base.schema';

/** @internal */
export const ChooseSurvivorPhase = z.object({
  kind: z.literal('chooseSurvivor'),
  playerId: PlayerId,
  candidates: z.array(ChainId),
  tile: TileIdx,
});
