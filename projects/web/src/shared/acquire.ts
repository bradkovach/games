import type {
  AcquireSettings,
  GameEvent,
  PlayerView,
  PublicView,
} from 'engine/acquire';

import type { LobbyInfo, ServerMessage } from './protocol';

export const ACQUIRE_SLUG = 'acquire';

export type AcquireLobby = LobbyInfo<AcquireSettings>;
export type AcquireServerMessage = ServerMessage<
  GameEvent,
  PlayerView | PublicView,
  AcquireSettings
>;
