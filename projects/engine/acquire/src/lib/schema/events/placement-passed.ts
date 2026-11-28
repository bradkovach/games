import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */
export const PlacementPassedEvent = z.object({
  type: z.literal('placementPassed'),
  playerId: PlayerId,
});
