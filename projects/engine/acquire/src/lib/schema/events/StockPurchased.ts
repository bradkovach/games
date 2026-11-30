import { z } from 'zod';

import { ChainId, PlayerId } from '../base.schema';

/** @internal */

export const StockPurchasedEvent = z.object({
  type: z.literal('stockPurchased'),
  playerId: PlayerId,
  cost: z.int().min(0).optional(),
  purchases: z
    .partialRecord(ChainId, z.number().int().min(0))
    .optional(),
});
