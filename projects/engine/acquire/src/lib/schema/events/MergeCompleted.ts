import { z } from 'zod';

import { ChainId, TileIdx } from '../base.schema';

/** @internal */

export const MergeCompletedEvent = z.object({
  type: z.literal('mergeCompleted'),
  survivor: ChainId,
  tiles: z.array(TileIdx),
});
