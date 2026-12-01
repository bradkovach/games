import type { ChainId, Tier, TileIdx } from './schemas';

export const CHAINS = [
  'sackson',
  'tower',
  'american',
  'festival',
  'worldwide',
  'continental',
  'imperial',
] as const;

export const TIERS = ['cheap', 'mid', 'expensive'] as const;

export const CHAIN_TIER: Record<ChainId, Tier> = {
  american: 'mid',
  continental: 'expensive',
  festival: 'mid',
  imperial: 'expensive',
  sackson: 'cheap',
  tower: 'cheap',
  worldwide: 'mid',
};

export const CHAIN_NAMES: Record<ChainId, string> = {
  american: 'American',
  continental: 'Continental',
  festival: 'Festival',
  imperial: 'Imperial',
  sackson: 'Sackson',
  tower: 'Tower',
  worldwide: 'Worldwide',
};

export const CHAIN_ABBRS: Record<ChainId, string> = {
  american: 'Am',
  continental: 'Co',
  festival: 'Fe',
  imperial: 'Im',
  sackson: 'Sa',
  tower: 'To',
  worldwide: 'Wo',
};

export const SHARES_PER_CHAIN = 25;
export const STARTING_CASH = 6000;
export const SAFE_SIZE = 11;
export const END_SIZE = 41;
export const HAND_SIZE = 6;
export const MAX_PURCHASE = 3;

export const GAME_MODES = ['classic', 'tycoon'] as const;

export const ADDRESS_ROWS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
] as const;

export const ADDRESS_COLS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
] as const;

export const COLUMNS = ADDRESS_COLS.length;
export const ROW_COUNT = ADDRESS_ROWS.length;
/**
 * Tiles are numbered in raster-scan order (left to right, top to
 * bottom): `idx = row * COLUMNS + col`, so 1A is 0 and 12I is 107.
 */
export const TILE_COUNT = COLUMNS * ROW_COUNT;
export const TILE_STATUS = [
  'dead',
  'playable',
  'unplayable',
] as const;

export const ALL_TILES: readonly TileIdx[] = Array.from(
  { length: TILE_COUNT },
  (_, idx) => idx,
);
