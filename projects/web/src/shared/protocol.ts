import { z } from 'zod';

import { isAvatar } from './avatars';

const AvatarSchema = z
  .string()
  .refine(isAvatar, { message: 'Unknown avatar' });

const NameSchema = z.string().trim().min(1).max(40);

/** Fields a seated player can change; at least one is required. */
const SeatPatchShape = {
  name: NameSchema.optional(),
  avatar: AvatarSchema.optional(),
};
export const CHAT_MAX = 200;

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('chat'),
    id: z.string().max(64),
    text: z.string().trim().min(1).max(CHAT_MAX),
  }),
  z.object({
    type: z.literal('command'),
    id: z.string().max(64),
    command: z.unknown(),
  }),
  z.object({
    type: z.literal('hello'),
    seatToken: z.string().max(128).optional(),
  }),
  z.object({ type: z.literal('leave'), id: z.string().max(64) }),
  z.object({
    type: z.literal('patchSeat'),
    id: z.string().max(64),
    ...SeatPatchShape,
  }),
]);
export type ActionMessage = Exclude<
  ClientMessage,
  { type: 'hello' }
>;
/** Table talk; kept apart from the game's event log. */
export interface ChatMessage {
  playerId: string;
  at: number;
  text: string;
}

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

/** A table's lobby; `S` is the game's own settings. */
export interface LobbyInfo<S = unknown> {
  id: string;
  /** Null while the host has no seat. */
  hostPlayerId: null | string;
  gameSlug: string;
  players: { id: string; name: string; avatar: string }[];
  settings: S;
  status: TableStatus;
}

/** `E` and `V` are the game's event and view types. */
export type ServerMessage<
  E = unknown,
  V = unknown,
  S = unknown,
> =
  | { type: 'ack'; id: string }
  | { type: 'chat'; messages: ChatMessage[] }
  | { type: 'error'; id: string; message: string }
  | { type: 'lobby'; lobby: LobbyInfo<S>; you: null | string }
  | {
      type: 'state';
      /** Redacted for the recipient. */
      events: E[];
      seq: number;
      view: V;
      you: null | string;
    };

/** Where a table is in its life; owned by the table hub. */
export type TableStatus = 'finished' | 'in_game' | 'in_lobby';

export const JoinRequestSchema = z.object({
  name: NameSchema,
  avatar: AvatarSchema.optional(),
  code: z.string().min(1).max(512),
});

export const HostSeatSchema = z.object({
  name: NameSchema,
  avatar: AvatarSchema.optional(),
});

export interface HostStatus {
  isHost: boolean;
}

export const AvatarsQuerySchema = z.object({
  code: z.string().min(1).max(512),
});

export interface GameSummary {
  title: string;
  slug: string;
  description: string;
  duration: string;

  inGame: number;
  inLobby: number;

  maxPlayers: number;
  minPlayers: number;

  /** Absolute URLs of `screenshots/<slug>/*` images, maybe []. */
  screenshots: string[];
}

export interface InviteInfo {
  expiresAt: number;
  pin: string;
  qrSvg: string;
  url: string;
}

export interface Me {
  id: string;
  name: string;
  email?: string;
}

export interface SeatGrant {
  playerId: string;
  tableId: string;
  gameSlug: string;
  seatToken: string;
}
