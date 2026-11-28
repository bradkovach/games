import { z } from 'zod';

import { PlayerId, TileAddress } from '../base.schema';

/** @internal */
export const StartTileDrawnEvent = z.object({
  type: z.literal('startTileDrawn'),
  playerId: PlayerId,
  tile: TileAddress,
});
