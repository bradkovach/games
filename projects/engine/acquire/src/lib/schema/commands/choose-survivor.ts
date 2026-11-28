import { z } from 'zod';

import { ChainId } from '../base.schema';

/** @internal */
export const ChooseSurvivorCommand = z.object({
  type: z.literal('chooseSurvivor'),
  chain: ChainId,
});
