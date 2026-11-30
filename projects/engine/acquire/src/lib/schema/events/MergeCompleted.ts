import { z } from 'zod';

import { ChainId, TileAddress } from '../base.schema';

/** @internal */

export const MergeCompletedEvent = z.object({
  type: z.literal('mergeCompleted'),
  survivor: ChainId,
  tiles: z.array(TileAddress),
});
