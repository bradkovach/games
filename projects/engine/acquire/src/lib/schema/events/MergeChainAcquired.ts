import { z } from 'zod';

import { ChainId } from '../base.schema';

/** @internal */
export const MergeChainAcquiredEvent = z.object({
  type: z.literal('mergeChainAcquired'),
  chain: ChainId,
  survivor: ChainId,
});
