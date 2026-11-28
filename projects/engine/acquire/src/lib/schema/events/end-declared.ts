import { z } from 'zod';

import { PlayerId } from '../base.schema';

/** @internal */
export const EndDeclaredEvent = z.object({
  type: z.literal('endDeclared'),
  playerId: PlayerId,
});
