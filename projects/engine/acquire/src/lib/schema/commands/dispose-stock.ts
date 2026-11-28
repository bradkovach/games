import { z } from 'zod';

/** @internal */
export const DisposeStockCommand = z.object({
  type: z.literal('disposeStock'),
  sell: z.int().min(0).max(25),
  trade: z
    .int()
    .min(0)
    .max(25)
    .refine((n) => n % 2 === 0, 'Trades must be 2-for-1'),
});
