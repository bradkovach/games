import { z } from 'zod';

/** @internal */
export const DeclareEndCommand = z.object({
  type: z.literal('declareEnd'),
});
