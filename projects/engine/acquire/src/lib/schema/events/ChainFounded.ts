import { z } from 'zod';

import { ChainId, PlayerId, TileAddress } from '../base.schema';

/** @internal */

export const ChainFoundedEvent = z.object({
  type: z.literal('chainFounded'),
  playerId: PlayerId,
  chain: ChainId,
  founderCash: z.int().min(0),
  founderShare: z.boolean(),
  tiles: z.array(TileAddress),
});
