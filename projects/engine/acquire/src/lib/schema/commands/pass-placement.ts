import { z } from 'zod';

/** @internal */
export const PassPlacementCommand = z.object({
  type: z.literal('passPlacement'),
});
