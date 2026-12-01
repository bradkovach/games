import { z } from 'zod';

import { ChainId, PlayerId, TileIdx } from '../base.schema';

/** @internal */
export const MergeStartedEvent = z.object({
  type: z.literal('mergeStarted'),
  playerId: PlayerId,
  chains: z.array(ChainId),
  tile: TileIdx,
});
