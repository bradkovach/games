import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */

export const GameEndDeclaredEvent = z.object({
  type: z.literal('gameEndDeclared'),
  playerId: PlayerId,
});
