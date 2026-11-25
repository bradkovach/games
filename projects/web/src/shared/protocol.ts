import { z } from 'zod';

import { isAvatar } from './avatars';

const AvatarSchema = z
  .string()
  .refine(isAvatar, { message: 'Unknown avatar' });

const NameSchema = z.string().trim().min(1).max(40);

/** Fields a seated player can change; at least one is required. */
const SeatPatchShape = {
  avatar: AvatarSchema.optional(),
  name: NameSchema.optional(),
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
    command: z.unknown(),
    id: z.string().max(64),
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
  at: number;
  playerId: string;
  text: string;
}

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

/** A table's lobby; `S` is the game's own settings. */
export interface LobbyInfo<S = unknown> {
  gameSlug: string;
  /** Null while the host has no seat. */
  hostPlayerId: null | string;
  id: string;
  players: { avatar: string; id: string; name: string }[];
  settings: S;
  status: TableStatus;
}

/** `E` and `V` are the game's event and view types. */
export type ServerMessage<
  E = unknown,
  V = unknown,
  S = unknown,
> =
  | {
      /** Redacted for the recipient. */
      events: E[];
      seq: number;
      type: 'state';
      view: V;
      you: null | string;
    }
  | { id: string; message: string; type: 'error' }
  | { id: string; type: 'ack' }
  | { lobby: LobbyInfo<S>; type: 'lobby'; you: null | string }
  | { messages: ChatMessage[]; type: 'chat' };

/** Where a table is in its life; owned by the table hub. */
export type TableStatus = 'finished' | 'in_game' | 'in_lobby';

export const JoinRequestSchema = z.object({
  avatar: AvatarSchema.optional(),
  code: z.string().min(1).max(512),
  name: NameSchema,
});

export const HostSeatSchema = z.object({
  avatar: AvatarSchema.optional(),
  name: NameSchema,
});

export interface HostStatus {
  isHost: boolean;
}

export const AvatarsQuerySchema = z.object({
  code: z.string().min(1).max(512),
});

export interface GameSummary {
  inGame: number;
  inLobby: number;
  slug: string;
  title: string;
}

export interface InviteInfo {
  expiresAt: number;
  pin: string;
  qrSvg: string;
  url: string;
}

export interface Me {
  email?: string;
  id: string;
  name: string;
}

export interface SeatGrant {
  gameSlug: string;
  playerId: string;
  seatToken: string;
  tableId: string;
}
