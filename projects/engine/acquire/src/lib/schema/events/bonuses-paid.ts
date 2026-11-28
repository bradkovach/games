import { z } from 'zod';

import { ChainId, Payouts } from '../base.schema';

/** @internal */
export const BonusesPaidEvent = z.object({
  type: z.literal('bonusesPaid'),
  chain: ChainId,
  final: z.boolean(),
  payouts: Payouts,
});
