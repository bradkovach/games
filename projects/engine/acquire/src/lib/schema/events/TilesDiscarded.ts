import { z } from 'zod';

import { PlayerId, TileAddress } from '../base.schema';

/** @internal */

export const TilesDiscardedEvent = z.object({
  type: z.literal('tilesDiscarded'),
  playerId: PlayerId,
  tiles: z.array(TileAddress),
});
