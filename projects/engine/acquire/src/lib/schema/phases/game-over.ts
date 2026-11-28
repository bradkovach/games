import { z } from 'zod';

/** @internal */
export const GameOverPhase = z.object({
  kind: z.literal('gameOver'),
});
