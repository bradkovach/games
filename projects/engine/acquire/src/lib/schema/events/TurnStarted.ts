import { z } from 'zod';

import { PlayerId, TileIdx } from '../base.schema';

/** @internal */

export const TurnStartedEvent = z.object({
  type: z.literal('turnStarted'),
  playerId: PlayerId,
  tile: TileIdx,
});
