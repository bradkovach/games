import { z } from 'zod';

import { ChainId, PlayerId, TileAddress } from '../base.schema';

/** @internal */
export const ChooseAcquiredPhase = z.object({
  kind: z.literal('chooseAcquired'),
  playerId: PlayerId,
  candidates: z.array(ChainId),
  remaining: z.array(ChainId),
  survivor: ChainId,
  tile: TileAddress,
});
