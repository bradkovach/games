import type {
  AcquireSettings,
  Events,
  PlayerView,
  PublicView,
} from '@bradkovach/engines/acquire';

import type { LobbyInfo, ServerMessage } from './protocol';

export const ACQUIRE_SLUG = 'acquire';

export type AcquireLobby = LobbyInfo<AcquireSettings>;
export type AcquireServerMessage = ServerMessage<
  Events.Any,
  PlayerView | PublicView,
  AcquireSettings
>;
