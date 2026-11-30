import { z } from 'zod';

import { PlayerId, TileAddress } from '../base.schema';

/** @internal */

export const TurnStartedEvent = z.object({
  type: z.literal('turnStarted'),
  playerId: PlayerId,
  tile: TileAddress,
});
