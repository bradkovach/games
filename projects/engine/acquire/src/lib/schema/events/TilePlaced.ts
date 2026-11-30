import { z } from 'zod';

import { PlayerId, TileAddress } from '../base.schema';

/** @internal */

export const TilePlacedEvent = z.object({
  type: z.literal('tilePlaced'),
  playerId: PlayerId,
  tile: TileAddress,
});
