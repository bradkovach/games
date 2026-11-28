import { z } from 'zod';

import { PlayerId, TileAddress } from '../base.schema';

/** @internal */
export const FoundChainPhase = z.object({
  kind: z.literal('foundChain'),
  playerId: PlayerId,
  tile: TileAddress,
});
