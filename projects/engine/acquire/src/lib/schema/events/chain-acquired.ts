import { z } from 'zod';

import { ChainId } from '../base.schema';

/** @internal */
export const ChainAcquiredEvent = z.object({
  type: z.literal('chainAcquired'),
  chain: ChainId,
  survivor: ChainId,
});
