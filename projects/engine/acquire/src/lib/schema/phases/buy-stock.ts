import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */
export const BuyStockPhase = z.object({
  kind: z.literal('buyStock'),
  playerId: PlayerId,
});
