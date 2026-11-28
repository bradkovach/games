import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */
export const TurnOrderSetEvent = z.object({
  type: z.literal('turnOrderSet'),
  order: z.array(PlayerId),
});
