import { z } from 'zod';

import { Any } from '../phases.schema';

/** @internal */
export const PhaseSetEvent = z.object({
  type: z.literal('phaseSet'),
  phase: Any,
});
