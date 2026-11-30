import { z } from 'zod';

import { PlayerId, TileAddress } from '../base.schema';

/** @internal */

export const TileDrawnEvent = z.object({
  type: z.literal('tileDrawn'),
  playerId: PlayerId,
  tile: TileAddress.optional(),
});
