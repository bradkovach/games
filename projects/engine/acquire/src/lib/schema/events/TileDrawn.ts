import { z } from 'zod';

import { PlayerId, TileIdx } from '../base.schema';

/** @internal */

export const TileDrawnEvent = z.object({
  type: z.literal('tileDrawn'),
  playerId: PlayerId,
  tile: TileIdx.optional(),
});
