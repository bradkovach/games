import { ChainId, TileIdx } from '../lib/schemas';
import { tileAddressToIdx } from '../lib/tiles';

/** Tile index for a label, so specs can say `t('5C')`. */
export const t = (address: string): TileIdx =>
  tileAddressToIdx(address);

/** A run of `chain` tiles along one row, columns `from`..`to`. */
export function line(
  chain: ChainId,
  row: string,
  from: number,
  to: number,
): Record<TileIdx, ChainId> {
  const board: Record<TileIdx, ChainId> = {};
  for (let col = from; col <= to; col++) {
    board[t(`${col}${row}`)] = chain;
  }
  return board;
}
