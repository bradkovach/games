import { z } from 'zod';

import { ChainId, PlayerId } from '../base.schema';

/** @internal */

export const StockDisposedEvent = z.object({
  type: z.literal('stockDisposed'),
  playerId: PlayerId,
  cash: z.int().min(0).optional(),
  chain: ChainId,
  sell: z.int().min(0).optional(),
  survivor: ChainId,
  trade: z.int().min(0).optional(),
});
