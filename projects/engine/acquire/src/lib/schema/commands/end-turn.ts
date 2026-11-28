import { z } from 'zod';

import { ChainId } from '../base.schema';

/** @internal */
export const EndTurnCommand = z.object({
  type: z.literal('endTurn'),
  discardDead: z.boolean().default(true),
  purchases: z
    .partialRecord(ChainId, z.number().int().min(0))
    .optional(),
});
