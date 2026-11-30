import { z } from 'zod';

import { AcquireResults } from '../base.schema';

/** @internal */

export const GameEndedEvent = z.object({
  type: z.literal('gameEnded'),
  results: AcquireResults,
});
