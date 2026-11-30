import type {
  GameEvent,
  GameSettings,
  PlayerView,
  PublicView,
} from '@bradkovach/engines/game-of-prompts';

import type { LobbyInfo, ServerMessage } from './protocol';

export const PROMPTS_SLUG = 'prompts';

export interface DeckCard {
  type: 'prompt' | 'response';
  id: number;
  retired: boolean;
  text: string;
}

export interface DeckSummary {
  id: number;
  title: string;
  attribution: string;
  prompts: number;
  responses: number;
}
export type PromptsLobby = LobbyInfo<GameSettings>;

export type PromptsServerMessage = ServerMessage<
  GameEvent,
  (PlayerView | PublicView) & PromptsTexts,
  GameSettings
>;

/** Card text by id, for every card the viewer may see. */
export interface PromptsTexts {
  texts: Record<number, string>;
}
