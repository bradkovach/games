import { z } from 'zod';

import { TileAddress } from '../base.schema';

/** @internal */
export const PlaceTileCommand = z.object({
  type: z.literal('placeTile'),
  tile: TileAddress,
});
