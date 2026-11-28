import { z } from 'zod';

import { ChainId, TileAddress } from '../base.schema';

/** @internal */
export const ChainGrownEvent = z.object({
  type: z.literal('chainGrown'),
  chain: ChainId,
  tiles: z.array(TileAddress),
});
