import { z } from 'zod';

import {
  CHAINS,
  GAME_MODES,
  TIERS,
  TILE_COUNT,
  TILE_STATUS,
} from '../constants';

export const AcquireGameMode = z.enum(
  GAME_MODES,
  'mode: Invalid Game Mode',
);
export type AcquireGameMode = z.infer<typeof AcquireGameMode>;

export const Tier = z.enum(TIERS, 'tier: Invalid Tier');
export type Tier = z.infer<typeof Tier>;

/**
 * A human-readable tile label such as `5C`. Only for showing tiles
 * to people and agents; everything internal uses `TileIdx`.
 */
export const TileAddress = z
  .string()
  .regex(/^(?:[1-9]|1[0-2])[A-I]$/, 'Invalid Tile Address');
export type TileAddress = z.infer<typeof TileAddress>;

/** Raster-scan tile number, 0 (1A) to 107 (12I). */
export const TileIdx = z
  .int('tile: Invalid Tile')
  .min(0, 'tile: Invalid Tile')
  .max(TILE_COUNT - 1, 'tile: Invalid Tile');
export type TileIdx = z.infer<typeof TileIdx>;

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
