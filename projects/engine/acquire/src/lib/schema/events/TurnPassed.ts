import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */

export const TurnPassedEvent = z.object({
  type: z.literal('turnPassed'),
  playerId: PlayerId,
});
