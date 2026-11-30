import { z } from 'zod';

import {
  ADDRESS_COLS,
  ADDRESS_ROWS,
  CHAINS,
  GAME_MODES,
  TIERS,
  TILE_STATUS,
} from '../constants';

export const AcquireGameMode = z.enum(
  GAME_MODES,
  'mode: Invalid Game Mode',
);
export type AcquireGameMode = z.infer<typeof AcquireGameMode>;

export const Tier = z.enum(TIERS, 'tier: Invalid Tier');
export type Tier = z.infer<typeof Tier>;

export const TileColumn = z.enum(
  ADDRESS_COLS,
  'tile-col: Invalid Tile Column',
);
export type TileColumn = z.infer<typeof TileColumn>;

export const TileRow = z.enum(
  ADDRESS_ROWS,
  'tile-row: Invalid Tile Row',
);
export type TileRow = z.infer<typeof TileRow>;

export const TileAddress = z.templateLiteral(
  [TileColumn, TileRow],
  'Invalid Tile Address',
);
export type TileAddress = z.infer<typeof TileAddress>;

export const ChainId = z.enum(CHAINS, 'chain: Invalid Chain');
export type ChainId = z.infer<typeof ChainId>;

export const PlayerId = z.string().min(1).max(64);
export type PlayerId = z.infer<typeof PlayerId>;

export const AcquireSettings = z.object({
  mode: AcquireGameMode.default('classic'),
  secretHoldings: z.boolean().default(false),
});
export type AcquireSettings = z.infer<typeof AcquireSettings>;

export const PlayerInfo = z.object({
  id: PlayerId,
  name: z.string().min(1).max(40),
});
export type PlayerInfo = z.infer<typeof PlayerInfo>;

const countRecord = <T extends z.core.$ZodRecordKey>(
  keySchema: T,
) => z.record(keySchema, z.int().min(0));

export const ChainCounts = countRecord(ChainId);
export type ChainCounts = z.infer<typeof ChainCounts>;

export const Payouts = countRecord(PlayerId);
export type Payouts = z.infer<typeof Payouts>;

export const AcquireResults = z.object({
  bonuses: z.partialRecord(ChainId, Payouts),
  finalCash: Payouts,
  sales: Payouts,
  winners: z.array(PlayerId),
});
export type AcquireResults = z.infer<typeof AcquireResults>;
export const TileStatus = z.enum(TILE_STATUS);
export type TileStatus = z.infer<typeof TileStatus>;
