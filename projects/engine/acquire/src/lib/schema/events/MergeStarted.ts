import { z } from 'zod';

import { ChainId, PlayerId, TileAddress } from '../base.schema';

/** @internal */
export const MergeStartedEvent = z.object({
  type: z.literal('mergeStarted'),
  playerId: PlayerId,
  chains: z.array(ChainId),
  tile: TileAddress,
});
