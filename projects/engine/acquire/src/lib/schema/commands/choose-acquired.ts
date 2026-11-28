import { z } from 'zod';

import { ChainId } from '../base.schema';

/** @internal */
export const ChooseAcquiredCommand = z.object({
  type: z.literal('chooseAcquired'),
  chain: ChainId,
});
