import type {
  GameEvent,
  GameSettings,
  PlayerView,
  PublicView,
} from 'engine/acquire';

import type { LobbyInfo, ServerMessage } from './protocol';

export const ACQUIRE_SLUG = 'acquire';

export type AcquireLobby = LobbyInfo<GameSettings>;
export type AcquireServerMessage = ServerMessage<
  GameEvent,
  PlayerView | PublicView,
  GameSettings
>;
