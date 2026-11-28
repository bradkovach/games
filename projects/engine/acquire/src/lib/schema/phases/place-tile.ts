import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */
export const PlaceTilePhase = z.object({
  kind: z.literal('placeTile'),
  playerId: PlayerId,
});
