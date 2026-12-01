import { z } from 'zod';

import { TileIdx } from '../base.schema';

/** @internal */
export const PlaceTileCommand = z.object({
  type: z.literal('placeTile'),
  tile: TileIdx,
});
