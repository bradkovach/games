import { z } from 'zod';

/** @internal */
export const NotStartedPhase = z.object({
  kind: z.literal('notStarted'),
});
