import { z } from 'zod';

import { ChainId, PlayerId, TileIdx } from '../base.schema';

/** @internal */
export const DisposeStockPhase = z.object({
  kind: z.literal('disposeStock'),
  playerId: PlayerId,
  acquired: ChainId,
  mergemaker: PlayerId,
  queue: z.array(PlayerId),
  remaining: z.array(ChainId),
  survivor: ChainId,
  tile: TileIdx,
});
