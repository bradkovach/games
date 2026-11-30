import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */

export const PlayerOrderSetEvent = z.object({
  type: z.literal('gamePlayerOrderSet'),
  order: z.array(PlayerId),
});
