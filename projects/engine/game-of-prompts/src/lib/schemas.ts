import { z } from 'zod';

export const HAND_SIZE_MIN = 5;
export const HAND_SIZE_MAX = 15;
export const HAND_SIZE_DEFAULT = 10;
export const WIN_SCORE_DEFAULT = 7;
export const RANDO_ID = 'rando';
export const RANDO_NAME = 'Rando Cardrissian';

export const PlayerIdSchema = z.string().min(1).max(64);
const CardIdSchema = z.int().min(0);

export const GameSettingsSchema = z.object({
  /** Empty means every deck. */
  deckIds: z.array(z.int().min(0)).max(200).default([]),
  handSize: z
    .int()
    .min(HAND_SIZE_MIN)
    .max(HAND_SIZE_MAX)
    .default(HAND_SIZE_DEFAULT),
  rando: z.boolean().default(false),
  winScore: z.int().min(1).max(50).default(WIN_SCORE_DEFAULT),
});
export type GameSettings = z.infer<typeof GameSettingsSchema>;

export const PlayerInfoSchema = z.object({
  id: PlayerIdSchema,
  name: z.string().min(1).max(40),
});
export type PlayerInfo = z.infer<typeof PlayerInfoSchema>;

/** Player intents. Shape is checked here; legality in `decide`. */
export const CommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    cardIds: z.array(CardIdSchema).min(1).max(10),
  }),
  z.object({
    type: z.literal('judge'),
    playIndex: z.int().min(0).max(20),
  }),
  z.object({ type: z.literal('nextRound') }),
]);
export type Command = z.infer<typeof CommandSchema>;
export type CommandInput = z.input<typeof CommandSchema>;

/** Persisted facts. Dealt cards are derived from the seeded piles. */
export type GameEvent =
  | {
      type: 'dealt';
      playerId: string;
      /** The cards come off the top of the response pile. */
      count: number;
    }
  | {
      type: 'judged';
      winnerId: string;
      /** Owners are revealed here. */
      playIndex: number;
    }
  | {
      type: 'played';
      playerId: string;
      cardIds: number[];
    }
  | {
      type: 'randoPlayed';
      /** Rando's cards come off the shared pile. */
      count: number;
    }
  | {
      type: 'roundStarted';
      czarId: string;
    }
  | {
      type: 'started';
      players: PlayerInfo[];
      promptIds: number[];
      responseIds: number[];
      seed: string;
      settings: GameSettings;
    };
