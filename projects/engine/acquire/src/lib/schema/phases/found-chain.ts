import { z } from 'zod';

import { PlayerId, TileIdx } from '../base.schema';

/** @internal */
export const FoundChainPhase = z.object({
  kind: z.literal('foundChain'),
  playerId: PlayerId,
  tile: TileIdx,
});
