import { ADDRESS_ROWS, COLUMNS, TILE_COUNT } from './constants';
import { TileAddress, TileIdx } from './schemas';

/**
 * Orders tiles by distance from 1A for the turn-order draw: the
 * row letter ranks before the number, so 9A precedes 1B. That is
 * exactly raster-scan order.
 */
export function compareTiles(a: TileIdx, b: TileIdx): number {
  return a - b;
}

export function isTileIdx(tile: unknown): tile is TileIdx {
  return TileIdx.safeParse(tile).success;
}

/** Orthogonal neighbors on the board, never wrapping at an edge. */
export function neighbors(tile: TileIdx): TileIdx[] {
  const col = tileIdxToCol(tile);
  const result: TileIdx[] = [];
  if (tile >= COLUMNS) {
    result.push(tile - COLUMNS);
  }
  if (tile < TILE_COUNT - COLUMNS) {
    result.push(tile + COLUMNS);
  }
  if (col > 0) {
    result.push(tile - 1);
  }
  if (col < COLUMNS - 1) {
    result.push(tile + 1);
  }
  return result;
}

/** Like `tileAddressToIdx`, but `undefined` for bad input. */
export function parseTileAddress(
  address: unknown,
): TileIdx | undefined {
  const parsed = TileAddress.safeParse(address);
  if (!parsed.success) {
    return undefined;
  }
  const label = parsed.data;
  const col = Number(label.slice(0, -1)) - 1;
  const row = ADDRESS_ROWS.indexOf(
    label.slice(-1) as (typeof ADDRESS_ROWS)[number],
  );
  return row * COLUMNS + col;
}

/** `5C` to its tile index. Throws on an invalid address. */
export function tileAddressToIdx(address: string): TileIdx {
  const idx = parseTileAddress(address);
  if (idx === undefined) {
    throw new Error(`Invalid tile address: ${address}`);
  }
  return idx;
}

/** The tile at a zero-based column and row. */
export function tileIdx(col: number, row: number): TileIdx {
  return TileIdx.parse(row * COLUMNS + col);
}

/** The label to show people and agents, e.g. `5C`. */
export function tileIdxToAddress(tile: TileIdx): TileAddress {
  TileIdx.parse(tile);
  return `${tileIdxToCol(tile) + 1}${ADDRESS_ROWS[tileIdxToRow(tile)]}`;
}

/** Zero-based column (0 is column 1). */
export function tileIdxToCol(tile: TileIdx): number {
  return tile % COLUMNS;
}

/** Zero-based row (0 is row A). */
export function tileIdxToRow(tile: TileIdx): number {
  return Math.floor(tile / COLUMNS);
}
