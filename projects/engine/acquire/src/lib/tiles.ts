import { COLUMNS, ROWS } from './constants';
import { TileAddress } from './schemas';

export interface TileCoord {
  col: number;
  row: number;
}

export function addressToCoord(
  tile: TileAddress,
): TileCoord | undefined {
  const match = /^(\d{1,2})([A-I])$/.exec(tile);
  if (!match) {
    return undefined;
  }
  const col = Number(match[1]) - 1;
  const row = ROWS.indexOf(match[2]);
  if (col < 0 || col >= COLUMNS || row < 0) {
    return undefined;
  }
  return { col, row };
}

/**
 * Orders tiles by distance from 1A for the turn-order draw:
 * the row letter ranks before the number, so 9A precedes 1B.
 */
export function compareTiles(
  a: TileAddress,
  b: TileAddress,
): number {
  const ca = addressToCoord(a);
  const cb = addressToCoord(b);
  if (!ca || !cb) {
    return 0;
  }
  return ca.row - cb.row || ca.col - cb.col;
}

export function isTileAddress(
  tile: unknown,
): tile is TileAddress {
  return TileAddress.safeParse(tile).success;
}

export function neighbors(tile: TileAddress): TileAddress[] {
  const coord = addressToCoord(tile);
  if (!coord) {
    return [];
  }
  const { col, row } = coord;
  const result: TileAddress[] = [];
  if (row > 0) {
    result.push(tileAddress(col, row - 1));
  }
  if (row < ROWS.length - 1) {
    result.push(tileAddress(col, row + 1));
  }
  if (col > 0) {
    result.push(tileAddress(col - 1, row));
  }
  if (col < COLUMNS - 1) {
    result.push(tileAddress(col + 1, row));
  }
  return result;
}

export function tileAddress(
  col: number,
  row: number,
): TileAddress {
  return TileAddress.parse(`${col + 1}${ROWS[row]}`);
}
