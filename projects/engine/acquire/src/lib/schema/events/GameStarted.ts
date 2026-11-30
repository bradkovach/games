import { z } from 'zod';

import { AcquireSettings, PlayerInfo } from '../base.schema';

/**
 * @internal
 */
export const GameStartedEvent = z.object({
  type: z.literal('gameStarted'),
  players: z.array(PlayerInfo),
  settings: AcquireSettings,
});
