import { z } from 'zod';

import { ChainId, TileIdx } from '../base.schema';

/** @internal */
export const MergeChainExpandedEvent = z.object({
  type: z.literal('mergeChainExpanded'),
  chain: ChainId,
  tiles: z.array(TileIdx),
});
