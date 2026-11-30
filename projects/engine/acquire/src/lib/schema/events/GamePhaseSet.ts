import { z } from 'zod';

import { Any } from '../phases.schema';

/** @internal */

export const GamePhaseSetEvent = z.object({
  type: z.literal('gamePhaseSet'),
  phase: Any,
});
