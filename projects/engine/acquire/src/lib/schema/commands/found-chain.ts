import { z } from 'zod';

import { ChainId } from '../base.schema';

/** @internal */
export const FoundChainCommand = z.object({
  type: z.literal('foundChain'),
  chain: ChainId,
});
