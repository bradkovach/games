import { z } from 'zod';

import { ChainId, Payouts } from '../../schemas';

/** @internal */

export const MergeBonusesPaidEvent = z.object({
  type: z.literal('bonusesPaid'),
  chain: ChainId,
  final: z.boolean(),
  payouts: Payouts,
});
